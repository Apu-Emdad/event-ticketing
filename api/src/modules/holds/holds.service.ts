import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import { BOOKING_SELECT } from '../../common/constants/prisma-select.js';
import type { Result } from '../../common/interfaces/result.interface.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { RateLimitService } from '../../infra/redis/rate-limit.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { priceBooking } from '../pricing/pricing.engine.js';
import { CreateHoldDto } from './holds.dto.js';

const HOLDS_PER_MINUTE = 10;

@Injectable()
export class HoldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async createHold(
    dto: CreateHoldDto,
    idempotencyKey: string | undefined,
    authUser: AuthUser,
  ): Promise<Result> {
    // 1. checking the key
    if (!idempotencyKey || idempotencyKey.length > 100) {
      throw new BadRequestException(
        'Idempotency-Key header is required, at most 100 characters',
      );
    }

    // 2. limiting holds per account
    await this.rateLimit.hit({
      action: 'hold',
      keys: [authUser.uid],
      limit: HOLDS_PER_MINUTE,
      windowSeconds: 60,
      message: 'Too many holds. Please wait a minute and try again',
    });

    // 3. finding the event and the seats
    const event = await this.prisma.event.findUnique({
      where: { uid: dto.eventUid },
      include: { coupons: true },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const seats = await this.prisma.seat.findMany({
      where: {
        uid: { in: dto.seatUids },
        sectionInfo: { venueId: event.venueId },
      },
      include: { sectionInfo: true },
      orderBy: [{ row: 'asc' }, { number: 'asc' }],
    });

    if (seats.length !== dto.seatUids.length) {
      throw new BadRequestException('Some seats do not belong to this event');
    }

    // 4. checking the seat limit
    if (seats.length > event.maxSeatsPerBooking) {
      const message = `You can hold at most ${event.maxSeatsPerBooking} seats`;
      throw new BadRequestException({
        message,
        data: [
          {
            rule: 'MAX_SEATS',
            seats: seats.map((seat) => ({
              uid: seat.uid,
              label: `${seat.row}-${seat.number}`,
            })),
            message,
          },
        ],
      });
    }

    const seatIds = seats.map((seat) => seat.id);

    const booking = await this.prisma.$transaction(
      async (tx) => {
        // 5. a double click waits here, then gets the first hold back
        await tx.$queryRaw`
          SELECT id FROM users WHERE uid = ${authUser.uid} FOR UPDATE`;

        const existing = await tx.booking.findFirst({
          where: { idempotencyKey, userInfo: { uid: authUser.uid } },
          select: BOOKING_SELECT,
        });

        if (existing) return existing;

        // 6. locking the whole rows, always in id order, so there is no deadlock
        await tx.$queryRaw`
          SELECT id FROM seats
          WHERE (section_id, "row") IN (
            SELECT section_id, "row" FROM seats
            WHERE id = ANY(${seatIds}::bigint[])
          )
          ORDER BY id
          FOR UPDATE`;

        // the time is read after the wait for the locks
        const now = dayjs();

        // 7. finding seats that are sold or in an active hold
        const taken = await tx.seatClaim.findMany({
          where: {
            eventId: event.id,
            seatId: { in: seatIds },
            bookingInfo: {
              OR: [
                { status: 'PAID' },
                { status: 'HELD', expiresAt: { gt: now.toDate() } },
              ],
            },
          },
          select: {
            seatInfo: { select: { uid: true, row: true, number: true } },
          },
          orderBy: { seatId: 'asc' },
        });

        if (taken.length) {
          const message = 'Some seats are already taken';
          throw new ConflictException({
            message,
            data: [
              {
                rule: 'SEAT_TAKEN',
                seats: taken.map(({ seatInfo }) => ({
                  uid: seatInfo.uid,
                  label: `${seatInfo.row}-${seatInfo.number}`,
                })),
                message,
              },
            ],
          });
        }

        // 8. removing what expired holds left on these seats
        await tx.booking.updateMany({
          where: {
            status: 'HELD',
            seatClaims: {
              some: { eventId: event.id, seatId: { in: seatIds } },
            },
          },
          data: { status: 'EXPIRED' },
        });
        await tx.seatClaim.deleteMany({
          where: { eventId: event.id, seatId: { in: seatIds } },
        });

        // 9. fixing the price at this moment
        const { seats: seatPrices, ...totals } = priceBooking(
          seats,
          event,
          dto.couponCode,
        );

        // 10. saving the hold; the claims fail if a seat is already claimed
        return tx.booking.create({
          data: {
            eventInfo: { connect: { id: event.id } },
            userInfo: { connect: { uid: authUser.uid } },
            idempotencyKey,
            heldAt: now.toDate(),
            expiresAt: now.add(event.holdMinutes, 'minute').toDate(),
            couponCode: dto.couponCode,
            ...totals,
            seats: { createMany: { data: seatPrices } },
            seatClaims: {
              createMany: {
                data: seatIds.map((seatId) => ({ eventId: event.id, seatId })),
              },
            },
          },
          select: BOOKING_SELECT,
        });
      },
      { maxWait: 10_000, timeout: 10_000 },
    );

    return {
      status: HttpStatus.CREATED,
      message: 'Seats held successfully',
      data: booking,
    };
  }
}
