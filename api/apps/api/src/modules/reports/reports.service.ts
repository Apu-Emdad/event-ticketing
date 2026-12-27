import {
  BadRequestException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import dayjs from 'dayjs';
import { BOOKING_SELECT } from '@app/common/constants/prisma-select.js';
import type { Result } from '@app/common/interfaces/result.interface.js';
import type { Prisma } from '@app/infra/generated/prisma/client.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { ReportBookingsQueryDto, ReportRangeDto } from './reports.dto.js';

const EVENT_SELECT = {
  uid: true,
  name: true,
  startsAt: true,
  venueInfo: { select: { uid: true, name: true } },
} satisfies Prisma.EventSelect;

const MAX_DAYS = 366;

type DaySales = { date: string; bookings: number; revenue: bigint };
type SectionSales = { name: string; seats: number; sold: number };

const isDateRangeValid = ({ from, to }: ReportRangeDto) => {
  const start = dayjs(from).startOf('day');
  const end = dayjs(to).endOf('day');
  const days = end.diff(start, 'day') + 1;

  if (days < 1 || days > MAX_DAYS) {
    throw new BadRequestException(
      `The date range must be 1 to ${MAX_DAYS} days`,
    );
  }

  return { gte: start.toDate(), lte: end.toDate() };
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyEvents(authUser: AuthUser): Promise<Result> {
    const events = await this.prisma.event.findMany({
      where: { organizerId: authUser.id },
      orderBy: { startsAt: 'desc' },
      select: EVENT_SELECT,
    });

    return {
      status: HttpStatus.OK,
      message: 'Events fetched successfully',
      data: events,
    };
  }

  async getSales(
    uid: string,
    query: ReportRangeDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const range = isDateRangeValid(query);
    const event = await this.findMyEvent(uid, authUser);

    // a sale is a paid booking, on the Dhaka day of its payment
    const [days, sections, refunds] = await Promise.all([
      this.prisma.$queryRaw<DaySales[]>`
        SELECT to_char(d, 'YYYY-MM-DD') AS date,
          coalesce(s.bookings, 0)::int AS bookings,
          coalesce(s.revenue, 0)::int8 AS revenue
        FROM generate_series(${query.from}::timestamp, ${query.to}::timestamp, interval '1 day') d
        LEFT JOIN (
          SELECT date_trunc('day', paid_at + interval '6 hours') AS day,
            count(*) AS bookings,
            sum(payable) AS revenue
          FROM bookings
          WHERE event_id = ${event.id}
            AND paid_at >= ${query.from}::timestamp - interval '6 hours'
            AND paid_at < ${query.to}::timestamp + interval '18 hours'
          GROUP BY 1
        ) s ON s.day = d
        ORDER BY d`,

      this.prisma.$queryRaw<SectionSales[]>`
        SELECT sec.name, count(s.id)::int AS seats, count(sold.seat_id)::int AS sold
        FROM sections sec
        JOIN seats s ON s.section_id = sec.id
        LEFT JOIN (
          SELECT bs.seat_id
          FROM booking_seats bs
          JOIN bookings b ON b.id = bs.booking_id
          WHERE b.event_id = ${event.id}
            AND b.paid_at >= ${query.from}::timestamp - interval '6 hours'
            AND b.paid_at < ${query.to}::timestamp + interval '18 hours'
            AND bs.cancelled_at IS NULL
        ) sold ON sold.seat_id = s.id
        WHERE sec.venue_id = ${event.venueId}
        GROUP BY sec.id
        ORDER BY sec.sort_order`,
      this.prisma.bookingSeat.aggregate({
        where: { bookingInfo: { eventId: event.id }, cancelledAt: range },
        _sum: { refund: true },
      }),
    ]);

    return {
      status: HttpStatus.OK,
      message: 'Sales fetched successfully',
      data: {
        days: days.map((day) => ({ ...day, revenue: Number(day.revenue) })),
        sections,
        refunds: refunds._sum.refund ?? 0,
      },
    };
  }

  async getBookings(
    uid: string,
    query: ReportBookingsQueryDto,
    authUser: AuthUser,
  ): Promise<Result> {
    const range = isDateRangeValid(query);
    const event = await this.findMyEvent(uid, authUser);
    const pageSize = query.pageSize ?? 10;

    const where: Prisma.BookingWhereInput = {
      eventId: event.id,
      heldAt: range,
      status: query.status || undefined,
      userInfo: query.email
        ? { email: { contains: query.email.trim(), mode: 'insensitive' } }
        : undefined,
    };

    // a cursor instead of a page number, so a far page is as fast as the first
    const [total, rows] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        // the cursor is the first booking of the page, so it is never skipped
        cursor: query.cursor ? { uid: query.cursor } : undefined,
        take: pageSize + 1,
        orderBy: [{ heldAt: 'desc' }, { id: 'desc' }],
        select: BOOKING_SELECT,
      }),
    ]);

    return {
      status: HttpStatus.OK,
      message: 'Bookings fetched successfully',
      data: {
        total,
        bookings: rows.slice(0, pageSize),
        nextCursor: rows[pageSize]?.uid ?? null,
      },
    };
  }

  // same answer for a missing event and someone else's event
  private async findMyEvent(uid: string, authUser: AuthUser) {
    const event = await this.prisma.event.findFirst({
      where: { uid, organizerId: authUser.id },
      select: { id: true, venueId: true },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }
}
