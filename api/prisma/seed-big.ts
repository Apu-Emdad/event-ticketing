import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import dayjs from 'dayjs';
import { ROLE } from '../libs/common/constants/roles.js';
import { PrismaClient } from '../libs/infra/generated/prisma/client.js';

config({ path: ['.env', '../.env'], quiet: true });

// 4 sections of 500 rows of 110 seats; one seat per booking, every 20th cancelled
const VENUE_NAME = 'Big Test Arena';
const BOOKINGS = 200_000;
const CUSTOMERS = 20_000;
const SALE_DAYS = 120;
const EVENT_STARTS_AT = dayjs('2027-06-01T19:00:00+06:00');

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL ?? ''),
  });

  try {
    if (await prisma.venue.findUnique({ where: { name: VENUE_NAME } })) {
      console.log(`${VENUE_NAME} already exists, nothing to do`);
      return;
    }

    const organizer = await prisma.user.findUniqueOrThrow({
      where: { userName: 'organizer' },
    });

    await prisma.$transaction(
      async (tx) => {
        // 1. customers
        await tx.$executeRaw`
          INSERT INTO users (uid, user_name, email, password_hash, role_id, updated_at)
          SELECT left(md5(random()::text), 12), 'big-customer-' || n,
            'big-customer-' || n || '@example.com', 'not-used',
            (SELECT id FROM roles WHERE name = ${ROLE.CUSTOMER}), now()
          FROM generate_series(1, ${CUSTOMERS}) n`;

        // 2. the venue and its seats
        const venue = await tx.venue.create({
          data: {
            name: VENUE_NAME,
            sections: {
              create: [
                { code: 'NORTH', price: 350_000 },
                { code: 'EAST', price: 225_000 },
                { code: 'SOUTH', price: 225_000 },
                { code: 'WEST', price: 127_500 },
              ].map((section, sortOrder) => ({
                ...section,
                name: section.code,
                sortOrder,
              })),
            },
          },
        });
        await tx.$executeRaw`
          INSERT INTO seats (uid, section_id, "row", number, updated_at)
          SELECT left(md5(random()::text), 12), s.id, 'R' || r, n, now()
          FROM sections s, generate_series(1, 500) r, generate_series(1, 110) n
          WHERE s.venue_id = ${venue.id}`;

        const event = await tx.event.create({
          data: {
            venueId: venue.id,
            organizerId: organizer.id,
            name: 'Big Test Event',
            startsAt: EVENT_STARTS_AT.toDate(),
            maxSeatsPerBooking: 6,
            holdMinutes: 8,
            earlyBirdBps: 0,
            earlyBirdEndsAt: EVENT_STARTS_AT.toDate(),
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

        // 3. one paid booking per seat, spread over the sale days
        await tx.$executeRaw`
          WITH seat AS (
            SELECT s.id AS seat_id, sec.price,
              row_number() OVER (ORDER BY s.id) AS n,
              least(15000, greatest(4000, sec.price * 250 / 10000)) AS fee
            FROM seats s JOIN sections sec ON sec.id = s.section_id
            WHERE sec.venue_id = ${venue.id}
            ORDER BY s.id
            LIMIT ${BOOKINGS}
          ), priced AS (
            SELECT seat.*,
              round((price + fee) * 0.05) AS vat,
              ${EVENT_STARTS_AT.subtract(SALE_DAYS, 'day').toDate()}::timestamp
                + (n % ${SALE_DAYS}) * interval '1 day'
                + (n % 1440) * interval '1 minute' AS paid_at
            FROM seat
          )
          INSERT INTO bookings (uid, event_id, user_id, status, idempotency_key,
            held_at, expires_at, paid_at, gross, early_bird, discount,
            service_fee, vat, payable, updated_at)
          SELECT left(md5(random()::text), 12), ${event.id}, u.id,
            (CASE WHEN p.n % 20 = 0 THEN 'CANCELLED' ELSE 'PAID' END)::"BookingStatus",
            'big-' || p.seat_id,
            p.paid_at - interval '2 minutes', p.paid_at + interval '6 minutes',
            p.paid_at, p.price, 0, 0, p.fee, p.vat, p.price + p.fee + p.vat, now()
          FROM priced p
          JOIN users u ON u.user_name = 'big-customer-' || (p.n % ${CUSTOMERS} + 1)`;

        // 4. the booked seats; a cancelled one gets 90% back a day later
        await tx.$executeRaw`
          INSERT INTO booking_seats (uid, booking_id, seat_id, price, early_bird,
            net, cancelled_at, refund, updated_at)
          SELECT left(md5(random()::text), 12), b.id,
            substring(b.idempotency_key from 5)::bigint, b.gross, 0, b.gross,
            CASE WHEN b.status = 'CANCELLED' THEN b.paid_at + interval '1 day' END,
            CASE WHEN b.status = 'CANCELLED' THEN round(b.gross * 0.9) END,
            now()
          FROM bookings b
          WHERE b.event_id = ${event.id}`;

        await tx.$executeRaw`
          INSERT INTO seat_claims (event_id, seat_id, booking_id)
          SELECT ${event.id}, bs.seat_id, bs.booking_id
          FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
          WHERE b.event_id = ${event.id} AND b.status = 'PAID'`;

        // a paid seat already has its ticket
        await tx.$executeRaw`
          INSERT INTO tickets (uid, booking_seat_id, updated_at)
          SELECT left(md5(random()::text), 12), bs.id, now()
          FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
          WHERE b.event_id = ${event.id} AND b.status = 'PAID'`;
      },
      { timeout: 600_000 },
    );

    // fresh statistics, so the planner knows the tables are big now
    await prisma.$executeRaw`ANALYZE`;
    console.log(`Created ${BOOKINGS} bookings in ${VENUE_NAME}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
