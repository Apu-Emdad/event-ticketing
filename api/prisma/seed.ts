import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import dayjs from 'dayjs';
import { ROLE, type RoleName } from '../libs/common/constants/roles.js';
import { PrismaClient } from '../libs/infra/generated/prisma/client.js';

config({ path: ['.env', '../.env'], quiet: true });

const CUSTOMER = {
  userName: 'customer',
  email: 'customer@example.com',
  password: '12345678',
};
const ORGANIZER = {
  userName: 'organizer',
  email: 'organizer@example.com',
  password: '12345678',
};

const VENUE_NAME = 'Dhaka Concert Hall';
const EVENT_NAME = 'Dhaka Winter Concert';
const EVENT_STARTS_AT = dayjs('2027-01-15T19:00:00+06:00').toDate();

// prices are in poisha
const SECTIONS = [
  { code: 'VIP', price: 350_000, earlyBird: false, rows: 'AB', seats: 10 },
  { code: 'GOLD', price: 225_000, earlyBird: true, rows: 'CDEF', seats: 12 },
  {
    code: 'SILVER',
    price: 127_500,
    earlyBird: true,
    rows: 'GHJKLM',
    seats: 15,
  },
];

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL ?? ''),
  });

  try {
    for (const name of Object.values(ROLE)) {
      await prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }

    await seedUser(prisma, CUSTOMER, ROLE.CUSTOMER);
    const organizer = await seedUser(prisma, ORGANIZER, ROLE.ORGANIZER);
    await seedEvent(prisma, organizer.id);
  } finally {
    await prisma.$disconnect();
  }
}

async function seedUser(
  prisma: PrismaClient,
  user: typeof CUSTOMER,
  role: RoleName,
) {
  return prisma.user.upsert({
    where: { userName: user.userName },
    update: {},
    create: {
      userName: user.userName,
      email: user.email,
      passwordHash: await argon2.hash(user.password),
      roleInfo: { connect: { name: role } },
    },
  });
}

async function seedEvent(prisma: PrismaClient, organizerId: bigint) {
  const venue = await prisma.venue.upsert({
    where: { name: VENUE_NAME },
    update: {},
    create: { name: VENUE_NAME },
  });

  for (const [sortOrder, section] of SECTIONS.entries()) {
    const { id: sectionId } = await prisma.section.upsert({
      where: { venueId_code: { venueId: venue.id, code: section.code } },
      update: {},
      create: {
        venueId: venue.id,
        code: section.code,
        name: section.code,
        price: section.price,
        earlyBird: section.earlyBird,
        sortOrder,
      },
    });

    await prisma.seat.createMany({
      data: [...section.rows].flatMap((row) =>
        Array.from({ length: section.seats }, (_, i) => ({
          sectionId,
          row,
          number: i + 1,
        })),
      ),
      skipDuplicates: true,
    });
  }

  await prisma.event.upsert({
    where: {
      venueId_startsAt: { venueId: venue.id, startsAt: EVENT_STARTS_AT },
    },
    update: {},
    create: {
      venueId: venue.id,
      organizerId,
      name: EVENT_NAME,
      startsAt: EVENT_STARTS_AT,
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
      coupons: {
        create: {
          code: 'STAGE15',
          percentBps: 1500,
          cap: 60_000,
          minSubtotal: 500_000,
          endsAt: dayjs('2027-01-10T00:00:00+06:00').toDate(),
        },
      },
      refundTiers: {
        create: [
          { minHoursBefore: 72, percentBps: 9000 },
          { minHoursBefore: 24, percentBps: 5000 },
        ],
      },
    },
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
