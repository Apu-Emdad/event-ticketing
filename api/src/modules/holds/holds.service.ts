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
import { BookingStatus } from '../../generated/prisma/enums.js';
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

    const seatIds = seats.map((seat) => seat.id);

    const booking = await this.prisma.$transaction(
      async (tx) => {
        // 4. a double click waits here, then gets the first hold back
        await tx.$queryRaw`
          SELECT id FROM users WHERE uid = ${authUser.uid} FOR UPDATE`;

        const existing = await tx.booking.findFirst({
          where: { idempotencyKey, userInfo: { uid: authUser.uid } },
          select: BOOKING_SELECT,
        });

        if (existing) return existing;

        // 5. locking the whole rows, always in id order, so there is no deadlock
        const lockedSeats = await tx.$queryRaw<{ id: bigint }[]>`
          SELECT id FROM seats
          WHERE (section_id, "row") IN (
            SELECT section_id, "row" FROM seats
            WHERE id = ANY(${seatIds}::bigint[])
          )
          ORDER BY id
          FOR UPDATE`;

        // the time is read after the wait for the locks
        const now = dayjs();

        // 6. loading the rows; a claim is active if it is sold or still held
        const activeClaim = {
          eventId: event.id,
          bookingInfo: {
            OR: [
              { status: BookingStatus.PAID },
              { status: BookingStatus.HELD, expiresAt: { gt: now.toDate() } },
            ],
          },
        };
        const rowSeats = await tx.seat.findMany({
          where: { id: { in: lockedSeats.map((seat) => seat.id) } },
          include: { claims: { where: activeClaim } },
          orderBy: [{ row: 'asc' }, { number: 'asc' }],
        });

        // 7. checking all rules together
        const taken = rowSeats.filter(
          (seat) => seatIds.includes(seat.id) && seat.claims.length,
        );

        // free seats that are alone only because of this selection
        let lonely = rowSeats.filter((seat) => {
          if (seatIds.includes(seat.id) || seat.claims.length) return false;

          const neighbours = rowSeats.filter(
            (other) =>
              other.sectionId === seat.sectionId &&
              other.row === seat.row &&
              Math.abs(other.number - seat.number) === 1,
          );
          const wasAlone = neighbours.every((other) => other.claims.length);
          const isAlone = neighbours.every(
            (other) => other.claims.length || seatIds.includes(other.id),
          );
          return isAlone && !wasAlone;
        });

        // one of the last two free seats of the event can be booked alone
        if (lonely.length) {
          const freeSeats = await tx.seat.count({
            where: {
              sectionInfo: { venueId: event.venueId },
              claims: { none: activeClaim },
            },
          });
          if (freeSeats === 2) lonely = [];
        }

        const violations = [
          {
            rule: 'SEAT_TAKEN',
            seats: taken,
            message: 'Some seats are already taken',
          },
          {
            rule: 'MAX_SEATS',
            seats: seats.length > event.maxSeatsPerBooking ? seats : [],
            message: `You can hold at most ${event.maxSeatsPerBooking} seats`,
          },
          {
            rule: 'LONELY_SEAT',
            seats: lonely,
            message: 'Your selection leaves a single free seat alone',
          },
        ]
          .filter((violation) => violation.seats.length)
          .map((violation) => ({
            ...violation,
            seats: violation.seats.map((seat) => ({
              uid: seat.uid,
              label: `${seat.row}-${seat.number}`,
            })),
          }));

        if (violations.length) {
          const body = {
            message: 'These seats can not be held',
            data: violations,
          };
          throw taken.length
            ? new ConflictException(body)
            : new BadRequestException(body);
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
