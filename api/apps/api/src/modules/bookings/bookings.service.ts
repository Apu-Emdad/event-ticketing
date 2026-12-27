import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import { BOOKING_SELECT } from '@app/common/constants/prisma-select.js';
import { ROLE } from '@app/common/constants/roles.js';
import type { Result } from '@app/common/interfaces/result.interface.js';
import type { Prisma } from '@app/infra/generated/prisma/client.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { percentHalfUp, refundPercentBps } from '../pricing/pricing.engine.js';
import { BookingsQueryDto, CancelSeatsDto } from './bookings.dto.js';

// what a cancel gives back now, so the customer sees it before cancelling
const withRefundBps = (
  booking: Prisma.BookingGetPayload<{ select: typeof BOOKING_SELECT }>,
) => ({
  ...booking,
  refundBps: refundPercentBps(booking.eventInfo),
});

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seatUpdates: SeatUpdatesService,
  ) {}

  async getMyBookings(
    query: BookingsQueryDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const page = query.page ? query.page - 1 : 0;
    const pageSize = query.pageSize ?? 10;
    const filter: Prisma.BookingWhereInput = { userId: authUser.id };

    const [total, bookings] = await Promise.all([
      this.prisma.booking.count({ where: filter }),
      this.prisma.booking.findMany({
        skip: page * pageSize,
        take: pageSize,
        where: filter,
        orderBy: { id: 'desc' },
        select: BOOKING_SELECT,
      }),
    ]);

    return {
      status: HttpStatus.OK,
      message: 'Bookings fetched successfully',
      data: { total, bookings: bookings.map(withRefundBps) },
    };
  }

  async getBooking(uid: string, authUser: AuthUser): Promise<Result> {
    const booking = await this.prisma.booking.findFirst({
      where: {
        uid,
        ...(authUser.role === ROLE.ORGANIZER
          ? { eventInfo: { organizerId: authUser.id } }
          : { userId: authUser.id }),
      },
      select: BOOKING_SELECT,
    });

    // same answer for a missing booking and someone else's booking
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    // the organizer can see why a payment was not accepted
    const webhookEvents =
      authUser.role === ROLE.ORGANIZER
        ? await this.prisma.webhookEvent.findMany({
            where: {
              paymentRef: {
                in: booking.payments.map((payment) => payment.paymentRef),
              },
            },
            orderBy: { id: 'desc' },
            select: {
              paymentRef: true,
              type: true,
              outcome: true,
              rawBody: true,
              receivedAt: true,
            },
          })
        : undefined;

    return {
      status: HttpStatus.OK,
      message: 'Booking fetched successfully',
      data: { ...withRefundBps(booking), webhookEvents },
    };
  }

  async cancelSeats(
    uid: string,
    dto: CancelSeatsDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const cancelled = await this.prisma.$transaction(async (tx) => {
      // a second cancel waits here, so no seat is refunded twice
      await tx.$queryRaw`SELECT id FROM bookings WHERE uid = ${uid} FOR UPDATE`;

      const booking = await tx.booking.findFirst({
        where: { uid, userId: authUser.id },
        include: {
          seats: { where: { cancelledAt: null } },
          eventInfo: {
            include: { refundTiers: { orderBy: { minHoursBefore: 'desc' } } },
          },
        },
      });

      if (!booking) {
        throw new NotFoundException('Booking not found');
      }

      if (booking.status !== 'PAID') {
        throw new ConflictException('Only a paid booking can be cancelled');
      }

      const seats = booking.seats.filter((seat) =>
        dto.seatUids.includes(seat.uid),
      );
      if (seats.length !== dto.seatUids.length) {
        throw new ConflictException(
          'Some seats are already cancelled or not in this booking',
        );
      }

      const now = dayjs();
      const refundBps = refundPercentBps(booking.eventInfo, now);

      // without its claim a seat is on sale again
      return tx.booking.update({
        where: { id: booking.id },
        data: {
          status: seats.length === booking.seats.length ? 'CANCELLED' : 'PAID',
          seats: {
            update: seats.map((seat) => ({
              where: { id: seat.id },
              data: {
                cancelledAt: now.toDate(),
                refund: percentHalfUp(seat.net, refundBps),
              },
            })),
          },
          seatClaims: {
            deleteMany: { seatId: { in: seats.map((seat) => seat.seatId) } },
          },
        },
        select: BOOKING_SELECT,
      });
    });

    this.seatUpdates.publish(
      cancelled.eventInfo.uid,
      cancelled.seats
        .filter((seat) => dto.seatUids.includes(seat.uid))
        .map((seat) => seat.seatInfo.uid),
      'FREE',
    );

    return {
      status: HttpStatus.OK,
      message: 'Seats cancelled successfully',
      data: withRefundBps(cancelled),
    };
  }
}
