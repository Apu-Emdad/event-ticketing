import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import type { Result } from '@app/common/interfaces/result.interface.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { StartPaymentDto } from './payments.dto.js';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async startPayment(
    dto: StartPaymentDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const payment = await this.prisma.$transaction(async (tx) => {
      // a double click waits here, then gets the same payment
      await tx.$queryRaw`
        SELECT id FROM bookings WHERE uid = ${dto.bookingUid} FOR UPDATE`;

      const booking = await tx.booking.findFirst({
        where: { uid: dto.bookingUid, userId: authUser.id },
        include: { payments: { where: { status: 'PENDING' } } },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      if (booking.status !== 'HELD' || !dayjs().isBefore(booking.expiresAt)) {
        throw new ConflictException('This hold has ended');
      }

      if (booking.payments.length) return booking.payments[0];

      return tx.payment.create({
        data: {
          bookingId: booking.id,
          paymentRef: `PAY-${randomBytes(8).toString('hex')}`,
          amount: booking.payable,
        },
      });
    });

    return {
      status: HttpStatus.CREATED,
      message: 'Payment started',
      data: {
        paymentRef: payment.paymentRef,
        status: payment.status,
        amount: payment.amount,
      },
    };
  }
}
