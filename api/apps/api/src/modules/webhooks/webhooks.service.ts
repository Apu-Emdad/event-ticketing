import { timingSafeEqual } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import dayjs from 'dayjs';
import type { Result } from '@app/common/interfaces/result.interface.js';
import {
  activeClaim,
  clearClaims,
} from '@app/common/utils/seat-claims.util.js';
import { signWebhook } from '@app/common/utils/webhook-signature.util.js';
import type { Env } from '@app/common/config/env.js';
import type { Prisma } from '@app/infra/generated/prisma/client.js';
import type { WebhookOutcome } from '@app/infra/generated/prisma/enums.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { TICKETS_QUEUE } from '@app/infra/queue/queue.module.js';
import { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';

const MAX_WEBHOOK_AGE_SECONDS = 5 * 60;

interface PaymentEvent {
  event_id: string;
  type: 'payment.succeeded' | 'payment.failed';
  payment_ref: string;
  amount: number;
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(TICKETS_QUEUE) private readonly ticketsQueue: Queue,
    private readonly seatUpdates: SeatUpdatesService,
  ) {}

  async handlePayment(
    rawBody: Buffer = Buffer.alloc(0),
    timestamp = '',
    signature = '',
  ): Promise<Result> {
    // 1. checking the signature, then the time
    const secret = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true });
    const expected = Buffer.from(signWebhook(secret, timestamp, rawBody));
    const received = Buffer.from(signature);

    let rejected: WebhookOutcome | undefined;
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      rejected = 'REJECTED_SIGNATURE';
    } else if (
      Math.abs(dayjs().unix() - Number(timestamp)) > MAX_WEBHOOK_AGE_SECONDS
    ) {
      rejected = 'REJECTED_TIMESTAMP';
    }

    if (rejected) {
      await this.prisma.webhookEvent.create({
        data: { rawBody: rawBody.toString(), outcome: rejected },
      });
      throw new UnauthorizedException('Webhook rejected');
    }

    // 2. applying the event and saving it, both or none
    const event = JSON.parse(rawBody.toString()) as PaymentEvent;

    const outcome = await this.prisma.$transaction(async (tx) => {
      const result = await this.applyEvent(tx, event);
      await tx.webhookEvent.create({
        data: {
          gatewayEventId: event.event_id,
          type: event.type,
          paymentRef: event.payment_ref,
          rawBody: rawBody.toString(),
          outcome: result,
        },
      });
      return result;
    });

    // 3. asking the worker for tickets; if redis is down, its next run finds them
    if (outcome === 'APPLIED' && event.type === 'payment.succeeded') {
      this.ticketsQueue.add('paid', {}).catch(() => null);

      // 4. telling open seat maps that the seats are sold
      const { bookingInfo } = await this.prisma.payment.findUniqueOrThrow({
        where: { paymentRef: event.payment_ref },
        select: {
          bookingInfo: {
            select: {
              eventInfo: { select: { uid: true } },
              seats: { select: { seatInfo: { select: { uid: true } } } },
            },
          },
        },
      });
      this.seatUpdates.publish(
        bookingInfo.eventInfo.uid,
        bookingInfo.seats.map((seat) => seat.seatInfo.uid),
        'SOLD',
      );
    }

    return {
      status: HttpStatus.OK,
      message: 'Webhook received',
      data: { outcome },
    };
  }

  private async applyEvent(
    tx: Prisma.TransactionClient,
    event: PaymentEvent,
  ): Promise<WebhookOutcome> {
    // 1. locking the seats in id order, like a hold does; repeats wait here
    await tx.$queryRaw`
      SELECT id FROM seats
      WHERE id IN (
        SELECT bs.seat_id FROM booking_seats bs
        JOIN payments p ON p.booking_id = bs.booking_id
        WHERE p.payment_ref = ${event.payment_ref}
      )
      ORDER BY id
      FOR UPDATE`;

    const payment = await tx.payment.findUnique({
      where: { paymentRef: event.payment_ref },
      include: { bookingInfo: { include: { seats: true } } },
    });

    if (!payment) return 'IGNORED';

    // 2. a failed payment keeps the hold, so the customer can try again
    if (event.type === 'payment.failed') {
      if (payment.status === 'SUCCEEDED') return 'IGNORED';
      if (payment.status === 'FAILED') return 'DUPLICATE';

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      return 'APPLIED';
    }

    // 3. checking a successful payment
    if (event.type !== 'payment.succeeded') return 'IGNORED';
    if (payment.status === 'SUCCEEDED') return 'DUPLICATE';
    if (event.amount * 100 !== payment.amount) return 'AMOUNT_MISMATCH';

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'SUCCEEDED' },
    });

    // 4. the booking was already paid by another payment
    const booking = payment.bookingInfo;
    if (booking.status !== 'HELD' && booking.status !== 'EXPIRED') {
      return 'REFUND_DUE';
    }

    // 5. a late payment loses if someone else has one of the seats
    const now = dayjs();
    const seatIds = booking.seats.map((seat) => seat.seatId);
    const lostSeats = await tx.seatClaim.count({
      where: {
        ...activeClaim(booking.eventId, now),
        seatId: { in: seatIds },
        bookingId: { not: booking.id },
      },
    });

    if (lostSeats) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'REFUND_DUE', seatClaims: { deleteMany: {} } },
      });
      return 'REFUND_DUE';
    }

    // 6. confirming the booking, the claims are made again in case they expired
    await clearClaims(tx, booking.eventId, seatIds);
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'PAID',
        paidAt: now.toDate(),
        seatClaims: {
          createMany: {
            data: seatIds.map((seatId) => ({
              eventId: booking.eventId,
              seatId,
            })),
          },
        },
      },
    });
    return 'APPLIED';
  }
}
