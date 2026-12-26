import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import dayjs from 'dayjs';
import { AppModule } from '../src/app.module.js';
import { ROLE } from '../src/common/constants/roles.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { HoldsService } from '../src/modules/holds/holds.service.js';
import { FakeRedis } from './fakes/fake-redis.js';

const CUSTOMERS = 50;

describe('Seat holds on real PostgreSQL', () => {
  const run = randomUUID();
  const seatUids: Record<string, string> = {};
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let holdsService: HoldsService;
  let venueId: bigint;
  let eventId: bigint;
  let eventUid: string;
  let customers: { uid: string; userName: string; role: string }[];

  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RedisService)
      .useFactory({ factory: () => new FakeRedis() })
      .compile();
    prisma = moduleFixture.get(PrismaService);
    holdsService = moduleFixture.get(HoldsService);

    const role = await prisma.role.upsert({
      where: { name: ROLE.CUSTOMER },
      update: {},
      create: { name: ROLE.CUSTOMER },
    });
    const users = await prisma.user.createManyAndReturn({
      data: Array.from({ length: CUSTOMERS }, (_, i) => ({
        userName: `${run}-${i}`,
        email: `${run}-${i}@example.com`,
        passwordHash: 'not-used',
        roleId: role.id,
      })),
    });
    customers = users.map(({ uid, userName }) => ({
      uid,
      userName,
      role: ROLE.CUSTOMER,
    }));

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
              create: Array.from({ length: 12 }, (_, i) => ({
                row: 'C',
                number: i + 1,
              })),
            },
          },
        },
      },
      include: { sections: { include: { seats: true } } },
    });
    venueId = venue.id;
    for (const seat of venue.sections[0].seats) {
      seatUids[`${seat.row}-${seat.number}`] = seat.uid;
    }

    const event = await prisma.event.create({
      data: {
        venueId,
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
      },
    });
    eventId = event.id;
    eventUid = event.uid;
  });

  // every test starts with an empty hall
  afterEach(async () => {
    vi.useRealTimers();
    moduleFixture.get<FakeRedis>(RedisService).store.clear();
    await prisma.booking.deleteMany({ where: { eventId } });
  });

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { id: eventId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { userName: { startsWith: run } } });
    await moduleFixture.close();
  });

  const hold = (
    customer: number,
    labels: string[],
    key: string = randomUUID(),
  ) =>
    holdsService.createHold(
      { eventUid, seatUids: labels.map((label) => seatUids[label]) },
      key,
      customers[customer],
    );

  // anything except a 409 fails the test, also a deadlock
  const takenSeats = (results: PromiseSettledResult<unknown>[]) =>
    results
      .filter((result) => result.status === 'rejected')
      .map(({ reason }) => {
        if (!(reason instanceof HttpException)) throw reason;
        expect(reason.getStatus()).toBe(409);
        const { data } = reason.getResponse() as {
          data: { seats: { label: string }[] }[];
        };
        return data[0].seats.map((seat) => seat.label);
      });

  it('TC-05: 50 parallel customers, exactly one hold', async () => {
    const results = await Promise.allSettled(
      customers.map((_, i) => hold(i, ['C-1', 'C-2'])),
    );

    const failed = takenSeats(results);
    expect(failed).toHaveLength(49);
    for (const seats of failed) expect(seats).toEqual(['C-1', 'C-2']);
    expect(await prisma.booking.count({ where: { eventId } })).toBe(1);
    expect(await prisma.seatClaim.count({ where: { eventId } })).toBe(2);
  });

  it('TC-07: the same seats in opposite order never deadlock', async () => {
    for (let round = 0; round < 20; round++) {
      const results = await Promise.allSettled([
        hold(round * 2, ['C-1', 'C-2', 'C-3']),
        hold(round * 2 + 1, ['C-3', 'C-2', 'C-1']),
      ]);

      expect(takenSeats(results)).toHaveLength(1);
      await prisma.booking.deleteMany({ where: { eventId } });
    }
  });

  it('TC-14: an expired hold is free at once, without a worker', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-30T12:00:00+06:00');
    const first = await hold(0, ['C-1', 'C-2']);

    vi.setSystemTime('2026-12-30T12:07:59+06:00');
    await expect(hold(1, ['C-1', 'C-2'])).rejects.toMatchObject({
      status: 409,
    });

    vi.setSystemTime('2026-12-30T12:08:00+06:00');
    await expect(hold(1, ['C-1', 'C-2'])).resolves.toMatchObject({
      status: 201,
    });

    const old = await prisma.booking.findUnique({
      where: { uid: first.data.uid },
    });
    expect(old?.status).toBe('EXPIRED');
  });

  it('TC-15: a double click makes one hold with the same answer', async () => {
    const [first, second] = await Promise.all([
      hold(0, ['C-1', 'C-2'], 'same-key'),
      hold(0, ['C-1', 'C-2'], 'same-key'),
    ]);

    expect(second).toEqual(first);
    expect(await prisma.booking.count({ where: { eventId } })).toBe(1);
  });
});
