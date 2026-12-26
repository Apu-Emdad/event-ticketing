import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { BOOKING_SELECT } from '../../common/constants/prisma-select.js';
import { ROLE } from '../../common/constants/roles.js';
import type { Result } from '../../common/interfaces/result.interface.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { BookingsQueryDto } from './bookings.dto.js';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyBookings(
    query: BookingsQueryDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const page = query.page ? query.page - 1 : 0;
    const pageSize = query.pageSize ?? 10;
    const filter: Prisma.BookingWhereInput = {
      userInfo: { uid: authUser.uid },
    };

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
      data: { total, bookings },
    };
  }

  async getBooking(uid: string, authUser: AuthUser): Promise<Result> {
    const booking = await this.prisma.booking.findFirst({
      where: {
        uid,
        ...(authUser.role === ROLE.ORGANIZER
          ? { eventInfo: { organizerInfo: { uid: authUser.uid } } }
          : { userInfo: { uid: authUser.uid } }),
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
      data: { ...booking, webhookEvents },
    };
  }
}
