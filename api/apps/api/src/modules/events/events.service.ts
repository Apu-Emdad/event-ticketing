import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import dayjs from 'dayjs';
import { ROLE } from '@app/common/constants/roles.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import type { Result } from '@app/common/interfaces/result.interface.js';
import { activeClaim } from '@app/common/utils/seat-claims.util.js';
import type { Prisma } from '@app/infra/generated/prisma/client.js';
import type { BookingStatus } from '@app/infra/generated/prisma/enums.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import {
  type SeatStatus,
  SeatUpdatesService,
} from '@app/infra/redis/seat-updates.service.js';
import { TokenService } from '@app/infra/token/token.service.js';

const EVENT_SELECT = {
  uid: true,
  name: true,
  startsAt: true,
  maxSeatsPerBooking: true,
  holdMinutes: true,
  venueInfo: { select: { uid: true, name: true } },
} satisfies Prisma.EventSelect;

// an organizer sees only their own events
const eventAccess = (authUser: AuthUser): Prisma.EventWhereInput =>
  authUser.role === ROLE.ORGANIZER ? { organizerId: authUser.id } : {};

const seatStatus = (bookingStatus?: BookingStatus): SeatStatus => {
  if (!bookingStatus) return 'FREE';
  return bookingStatus === 'PAID' ? 'SOLD' : 'HELD';
};

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seatUpdates: SeatUpdatesService,
    private readonly tokenService: TokenService,
  ) {}

  async getEvents(authUser: AuthUser): Promise<Result> {
    const events = await this.prisma.event.findMany({
      where: eventAccess(authUser),
      orderBy: { startsAt: 'asc' },
      select: EVENT_SELECT,
    });

    return {
      status: HttpStatus.OK,
      message: 'Events fetched successfully',
      data: events,
    };
  }

  async getSeatMap(uid: string, authUser: AuthUser): Promise<Result> {
    // read before the seats, so a change made in between still comes as an update
    const version = await this.seatUpdates.version(uid);

    const event = await this.prisma.event.findFirst({
      where: { uid, ...eventAccess(authUser) },
      select: { id: true, venueId: true, ...EVENT_SELECT },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const { id, venueId, ...eventInfo } = event;
    const sections = await this.prisma.section.findMany({
      where: { venueId },
      orderBy: { sortOrder: 'asc' },
      select: {
        uid: true,
        code: true,
        name: true,
        price: true,
        seats: {
          orderBy: [{ row: 'asc' }, { number: 'asc' }],
          select: {
            uid: true,
            row: true,
            number: true,
            claims: {
              where: activeClaim(id, dayjs()),
              select: { bookingInfo: { select: { status: true } } },
            },
          },
        },
      },
    });

    return {
      status: HttpStatus.OK,
      message: 'Seat map fetched successfully',
      data: {
        version,
        eventInfo,
        sections: sections.map((section) => ({
          ...section,
          seats: section.seats.map(({ claims, ...seat }) => ({
            ...seat,
            status: seatStatus(claims[0]?.bookingInfo.status),
          })),
        })),
      },
    };
  }

  // checked again on every reconnect, because the browser sends a new handshake
  async seatMapRoom(auth: { token?: string; eventUid?: string }) {
    const authUser = await this.tokenService.authUser(auth.token);

    const event = await this.prisma.event.findFirst({
      where: { uid: auth.eventUid ?? '', ...eventAccess(authUser) },
      select: { uid: true },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event.uid;
  }
}
