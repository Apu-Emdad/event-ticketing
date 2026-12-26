import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ROLE } from '../../common/constants/roles.js';
import type { Result } from '../../common/interfaces/result.interface.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';
import { BookingsQueryDto } from './bookings.dto.js';

const BOOKING_SELECT = {
  uid: true,
  status: true,
  heldAt: true,
  expiresAt: true,
  paidAt: true,
  couponCode: true,
  appliedDiscount: true,
  gross: true,
  earlyBird: true,
  discount: true,
  serviceFee: true,
  vat: true,
  payable: true,
  eventInfo: { select: { uid: true, name: true, startsAt: true } },
  userInfo: { select: { uid: true, userName: true, email: true } },
  seats: {
    orderBy: { id: 'asc' },
    select: {
      uid: true,
      price: true,
      earlyBird: true,
      net: true,
      cancelledAt: true,
      refund: true,
      seatInfo: {
        select: {
          uid: true,
          row: true,
          number: true,
          sectionInfo: { select: { code: true, name: true } },
        },
      },
      ticketInfo: { select: { uid: true } },
    },
  },
} satisfies Prisma.BookingSelect;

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

    return {
      status: HttpStatus.OK,
      message: 'Booking fetched successfully',
      data: booking,
    };
  }
}
