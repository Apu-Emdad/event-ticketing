import { randomUUID } from 'node:crypto';
import dayjs from 'dayjs';
import { ROLE } from '@app/common/constants/roles.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';

export type Hall = Awaited<ReturnType<typeof createHall>>;

// one GOLD section with rows C to F of 12 seats, used by the real database tests
export const createHall = async (
  prisma: PrismaService,
  customerCount: number,
) => {
  const run = randomUUID();

  const role = await prisma.role.upsert({
    where: { name: ROLE.CUSTOMER },
    update: {},
    create: { name: ROLE.CUSTOMER },
  });
  const users = await prisma.user.createManyAndReturn({
    data: Array.from({ length: customerCount }, (_, i) => ({
      userName: `${run}-${i}`,
      email: `${run}-${i}@example.com`,
      passwordHash: 'not-used',
      roleId: role.id,
    })),
  });

  const venue = await prisma.venue.create({
    data: {
      name: run,
      sections: {
        create: {
          code: 'GOLD',
          name: 'GOLD',
          price: 225_000,
          earlyBird: true,
          sortOrder: 0,
          seats: {
            create: ['C', 'D', 'E', 'F'].flatMap((row) =>
              Array.from({ length: 12 }, (_, i) => ({ row, number: i + 1 })),
            ),
          },
        },
      },
    },
    include: { sections: { include: { seats: true } } },
  });
  const seats = venue.sections[0].seats;

  const event = await prisma.event.create({
    data: {
      venueId: venue.id,
      organizerId: users[0].id,
      name: run,
      startsAt: dayjs('2027-01-15T19:00:00+06:00').toDate(),
      maxSeatsPerBooking: 6,
      holdMinutes: 8,
      earlyBirdBps: 1200,
      earlyBirdEndsAt: dayjs('2027-01-01T00:00:00+06:00').toDate(),
      groupBps: 800,
      groupMinSeats: 4,
      serviceFeeBps: 250,
      serviceFeeMin: 4_000,
      serviceFeeMax: 15_000,
      vatBps: 500,
      refundTiers: {
        create: [
          { minHoursBefore: 72, percentBps: 9000 },
          { minHoursBefore: 24, percentBps: 5000 },
        ],
      },
    },
  });

  return {
    eventId: event.id,
    eventUid: event.uid,
    seatUids: Object.fromEntries(
      seats.map((seat) => [`${seat.row}-${seat.number}`, seat.uid]),
    ),
    customers: users.map(({ id, uid, userName }) => ({
      id,
      uid,
      userName,
      role: ROLE.CUSTOMER,
    })),

    async sell(labels: string[]) {
      await prisma.booking.create({
        data: {
          eventInfo: { connect: { id: event.id } },
          userInfo: { connect: { id: users[0].id } },
          status: 'PAID',
          idempotencyKey: randomUUID(),
          heldAt: dayjs().toDate(),
          expiresAt: dayjs().toDate(),
          gross: 0,
          earlyBird: 0,
          discount: 0,
          serviceFee: 0,
          vat: 0,
          payable: 0,
          seatClaims: {
            createMany: {
              data: seats
                .filter((seat) => labels.includes(`${seat.row}-${seat.number}`))
                .map((seat) => ({ eventId: event.id, seatId: seat.id })),
            },
          },
        },
      });
    },

    async clear() {
      const payments = await prisma.payment.findMany({
        where: { bookingInfo: { eventId: event.id } },
      });
      const refs = payments.map((payment) => payment.paymentRef);
      await prisma.webhookEvent.deleteMany({
        where: { paymentRef: { in: refs } },
      });
      await prisma.payment.deleteMany({ where: { paymentRef: { in: refs } } });
      await prisma.booking.deleteMany({ where: { eventId: event.id } });
    },

    async remove() {
      await prisma.event.deleteMany({ where: { id: event.id } });
      await prisma.venue.deleteMany({ where: { id: venue.id } });
      await prisma.user.deleteMany({
        where: { userName: { startsWith: run } },
      });
    },
  };
};
