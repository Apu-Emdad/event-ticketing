import dayjs from 'dayjs';
import { FakeRedis } from '../../../test/fakes/fake-redis.js';
import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import { RateLimitService } from '../../infra/redis/rate-limit.service.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { HoldsService } from './holds.service.js';

const customer = { uid: 'customer-a', userName: 'a', role: 'CUSTOMER' };

const event = {
  id: 1n,
  uid: 'event-a',
  venueId: 1n,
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
  coupons: [
    {
      code: 'STAGE15',
      percentBps: 1500,
      cap: 60_000,
      minSubtotal: 500_000,
      endsAt: dayjs('2027-01-10T00:00:00+06:00').toDate(),
    },
  ],
};

const GOLD = { code: 'GOLD', price: 225_000, earlyBird: true };
const SILVER = { code: 'SILVER', price: 127_500, earlyBird: true };

const seat = (id: number, label: string, sectionInfo: typeof GOLD) => {
  const [row, number] = label.split('-');
  return {
    id: BigInt(id),
    uid: label,
    row,
    number: Number(number),
    sectionInfo,
  };
};

const X = [
  seat(1, 'C-1', GOLD),
  seat(2, 'C-2', GOLD),
  seat(3, 'G-1', SILVER),
  seat(4, 'G-2', SILVER),
  seat(5, 'G-3', SILVER),
];

describe('HoldsService', () => {
  const tx = {
    $queryRaw: vi.fn(),
    booking: { findFirst: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    seatClaim: { findMany: vi.fn(), deleteMany: vi.fn() },
  };
  const prisma = {
    event: { findUnique: vi.fn() },
    seat: { findMany: vi.fn() },
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
  };
  let holdsService: HoldsService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-31T23:59:59+06:00');

    prisma.event.findUnique.mockResolvedValue(event);
    prisma.seat.findMany.mockResolvedValue(X);
    tx.booking.findFirst.mockResolvedValue(null);
    tx.booking.create.mockResolvedValue({ uid: 'booking-a' });
    tx.seatClaim.findMany.mockResolvedValue([]);

    holdsService = new HoldsService(
      prisma as unknown as PrismaService,
      new RateLimitService(new FakeRedis() as unknown as RedisService),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const hold = (couponCode?: string) =>
    holdsService.createHold(
      { eventUid: event.uid, seatUids: X.map((s) => s.uid), couponCode },
      'key-1',
      customer,
    );

  it('saves the TC-08 price, the 8 minute limit and one claim per seat', async () => {
    const result = await hold('STAGE15');

    expect(result).toMatchObject({ status: 201, data: { uid: 'booking-a' } });
    const { data } = tx.booking.create.mock.calls[0][0];
    expect(data).toMatchObject({
      gross: 832_500,
      earlyBird: 99_900,
      discount: 60_000,
      appliedDiscount: 'COUPON',
      serviceFee: 15_000,
      vat: 34_380,
      payable: 722_000,
      heldAt: dayjs('2026-12-31T23:59:59+06:00').toDate(),
      expiresAt: dayjs('2027-01-01T00:07:59+06:00').toDate(),
    });
    expect(data.seats.createMany.data).toMatchObject([
      { seatId: 1n, price: 225_000, earlyBird: 27_000, net: 181_783 },
      { seatId: 2n, price: 225_000, earlyBird: 27_000, net: 181_784 },
      { seatId: 3n, price: 127_500, earlyBird: 15_300, net: 103_011 },
      { seatId: 4n, price: 127_500, earlyBird: 15_300, net: 103_011 },
      { seatId: 5n, price: 127_500, earlyBird: 15_300, net: 103_011 },
    ]);
    expect(data.seatClaims.createMany.data).toHaveLength(5);
  });

  it('answers 409 with the taken seats and saves nothing', async () => {
    tx.seatClaim.findMany.mockResolvedValue([{ seatInfo: X[0] }]);

    await expect(hold()).rejects.toMatchObject({
      status: 409,
      response: {
        data: [{ rule: 'SEAT_TAKEN', seats: [{ uid: 'C-1', label: 'C-1' }] }],
      },
    });
    expect(tx.booking.create).not.toHaveBeenCalled();
    expect(tx.seatClaim.deleteMany).not.toHaveBeenCalled();
  });

  it('the same Idempotency-Key gets the first hold back', async () => {
    tx.booking.findFirst.mockResolvedValue({ uid: 'first-hold' });

    expect((await hold()).data).toEqual({ uid: 'first-hold' });
    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  it('TC-01: blocks more seats than the event allows', async () => {
    prisma.event.findUnique.mockResolvedValue({
      ...event,
      maxSeatsPerBooking: 4,
    });

    await expect(hold()).rejects.toMatchObject({
      status: 400,
      response: { data: [{ rule: 'MAX_SEATS', seats: { length: 5 } }] },
    });
  });

  it('rejects seats of another venue', async () => {
    prisma.seat.findMany.mockResolvedValue(X.slice(1));
    await expect(hold()).rejects.toMatchObject({ status: 400 });
  });

  it('limits holds per account', async () => {
    for (let i = 0; i < 10; i++) await hold();
    await expect(hold()).rejects.toMatchObject({ status: 429 });
  });
});
