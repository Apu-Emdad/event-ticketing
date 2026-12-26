import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import dayjs from 'dayjs';
import { ROLE } from '../src/common/constants/roles.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

config({ path: ['.env', '../.env'], quiet: true });

const SUPER_ADMIN_USER_NAME = 'admin';
const SUPER_ADMIN_EMAIL = 'admin@example.com';
const SUPER_ADMIN_PASSWORD = '12345678';
const ORGANIZER_USER_NAME = 'organizer';
const ORGANIZER_EMAIL = 'organizer@example.com';
const ORGANIZER_PASSWORD = '12345678';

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

    await seedEvent(prisma);

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ userName: SUPER_ADMIN_USER_NAME }, { email: SUPER_ADMIN_EMAIL }],
      },
      select: { uid: true },
    });

    if (existing) {
      console.log(
        `Super admin seed skipped: "${SUPER_ADMIN_USER_NAME}" or "${SUPER_ADMIN_EMAIL}" exists`,
      );
      return;
    }

    await prisma.user.create({
      data: {
        userName: SUPER_ADMIN_USER_NAME,
        email: SUPER_ADMIN_EMAIL,
        passwordHash: await argon2.hash(SUPER_ADMIN_PASSWORD),
        emailVerifiedAt: dayjs().toDate(),
        roleInfo: { connect: { name: ROLE.SUPER_ADMIN } },
      },
    });

    console.log(`Super admin "${SUPER_ADMIN_USER_NAME}" created`);
  } finally {
    await prisma.$disconnect();
  }
}

async function seedEvent(prisma: PrismaClient) {
  const organizer = await prisma.user.upsert({
    where: { userName: ORGANIZER_USER_NAME },
    update: {},
    create: {
      userName: ORGANIZER_USER_NAME,
      email: ORGANIZER_EMAIL,
      passwordHash: await argon2.hash(ORGANIZER_PASSWORD),
      emailVerifiedAt: dayjs().toDate(),
      roleInfo: { connect: { name: ROLE.ORGANIZER } },
    },
  });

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
        pricePoisha: section.price,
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
      organizerId: organizer.id,
      name: EVENT_NAME,
      startsAt: EVENT_STARTS_AT,
      maxSeatsPerBooking: 6,
      holdMinutes: 8,
      earlyBirdBps: 1200,
      earlyBirdEndsAt: dayjs('2027-01-01T00:00:00+06:00').toDate(),
      groupBps: 800,
      groupMinSeats: 4,
      serviceFeeBps: 250,
      serviceFeeMinPoisha: 4_000,
      serviceFeeMaxPoisha: 15_000,
      vatBps: 500,
      coupons: {
        create: {
          code: 'STAGE15',
          percentBps: 1500,
          capPoisha: 60_000,
          minSubtotalPoisha: 500_000,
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
