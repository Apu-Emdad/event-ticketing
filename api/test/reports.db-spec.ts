import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import dayjs from 'dayjs';
import { config } from 'dotenv';
import { ROLE } from '@app/common/constants/roles.js';
import { PrismaClient } from '@app/infra/generated/prisma/client.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { ReportsService } from '../apps/api/src/modules/reports/reports.service.js';
import { createHall, type Hall } from './fixtures/hall.js';

config({ path: ['.env', '../.env'], quiet: true });

describe('Reports on real PostgreSQL', () => {
  let prisma: PrismaClient<'query'>;
  let reportsService: ReportsService;
  let hall: Hall;
  let queries = 0;

  beforeAll(async () => {
    // a client that counts every SQL query it sends
    prisma = new PrismaClient({
      adapter: new PrismaPg(process.env.DATABASE_URL ?? ''),
      log: [{ emit: 'event', level: 'query' }],
    });
    prisma.$on('query', () => (queries += 1));
    reportsService = new ReportsService(prisma as unknown as PrismaService);
    hall = await createHall(prisma as unknown as PrismaService, 1);
  });

  afterEach(async () => {
    await hall.clear();
  });

  afterAll(async () => {
    await hall.remove();
    await prisma.$disconnect();
  });

  const organizer = () => ({ ...hall.customers[0], role: ROLE.ORGANIZER });

  // paid bookings of one seat each; the first ones cancelled
  const pay = async (paidAt: string[], cancelled = 0) => {
    const labels = Object.keys(hall.seatUids);
    for (const [i, at] of paidAt.entries()) {
      await prisma.booking.create({
        data: {
          eventId: hall.eventId,
          userId: hall.customers[0].id,
          status: i < cancelled ? 'CANCELLED' : 'PAID',
          idempotencyKey: randomUUID(),
          heldAt: dayjs(at).toDate(),
          expiresAt: dayjs(at).toDate(),
          paidAt: dayjs(at).toDate(),
          gross: 225_000,
          earlyBird: 0,
          discount: 0,
          serviceFee: 5_625,
          vat: 11_531,
          payable: 242_156,
          seats: {
            create: {
              seatInfo: {
                connect: { uid: hall.seatUids[labels[i % labels.length]] },
              },
              price: 225_000,
              earlyBird: 0,
              net: 225_000,
              cancelledAt:
                i < cancelled ? dayjs(at).add(1, 'hour').toDate() : null,
              refund: i < cancelled ? 202_500 : null,
            },
          },
        },
      });
    }
  };

  const range = { from: '2027-01-01', to: '2027-01-03' };

  // one booking a minute from the start of 2 Jan in Dhaka
  const times = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      dayjs('2027-01-02T00:00:00+06:00').add(i, 'minute').toISOString(),
    );

  it('Q2: groups by the Dhaka day, with empty days, sold seats and refunds', async () => {
    await pay(
      [
        '2027-01-01T17:59:59Z', // 1 Jan 23:59:59 in Dhaka
        '2027-01-01T18:00:00Z', // 2 Jan 00:00:00 in Dhaka
        '2027-01-01T20:00:00Z',
      ],
      1,
    );

    const { data } = await reportsService.getSales(
      hall.eventUid,
      range,
      organizer(),
    );

    expect(data.days).toEqual([
      { date: '2027-01-01', bookings: 1, revenue: 242_156 },
      { date: '2027-01-02', bookings: 2, revenue: 484_312 },
      { date: '2027-01-03', bookings: 0, revenue: 0 },
    ]);
    expect(data.sections).toEqual([{ name: 'GOLD', seats: 48, sold: 2 }]);
    expect(data.refunds).toBe(202_500);
  });

  it('TC-22: the same number of SQL queries for 10 rows and 100 rows', async () => {
    const count = async (pageSize: number) => {
      queries = 0;
      const sales = await reportsService.getSales(
        hall.eventUid,
        range,
        organizer(),
      );
      const list = await reportsService.getBookings(
        hall.eventUid,
        { ...range, pageSize },
        organizer(),
      );
      expect(list.data.bookings).toHaveLength(pageSize);
      expect(sales.data.days).toHaveLength(3);
      return queries;
    };

    await pay(times(10));
    const forTen = await count(10);
    await hall.clear();
    await pay(times(100));

    expect(await count(100)).toBe(forTen);
  });

  it('the cursor walks through every booking once, newest first', async () => {
    await pay(times(25));

    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const { data } = await reportsService.getBookings(
        hall.eventUid,
        { ...range, pageSize: 10, cursor },
        organizer(),
      );
      expect(data.total).toBe(25);
      seen.push(
        ...data.bookings.map((booking: { uid: string }) => booking.uid),
      );
      cursor = data.nextCursor ?? undefined;
    } while (cursor);

    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25);
  });
});
