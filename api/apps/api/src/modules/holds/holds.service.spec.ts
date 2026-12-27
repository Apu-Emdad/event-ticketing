import type { Queue } from 'bullmq';
import dayjs from 'dayjs';
import { FakeRedis } from '../../../../../test/fakes/fake-redis.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { RateLimitService } from '@app/infra/redis/rate-limit.service.js';
import type { RedisService } from '@app/infra/redis/redis.service.js';
import type { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import { HoldsService } from './holds.service.js';

const customer = { id: 1n, uid: 'customer-a', userName: 'a', role: 'CUSTOMER' };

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

const rowOf = (
  row: string,
  length: number,
  firstId: number,
  sectionId: bigint,
  sectionInfo: typeof GOLD,
) =>
  Array.from({ length }, (_, i) => ({
    id: BigInt(firstId + i),
    uid: `${row}-${i + 1}`,
    row,
    number: i + 1,
    sectionId,
    sectionInfo,
  }));

const HALL = [
  ...rowOf('C', 12, 1, 1n, GOLD),
  ...rowOf('D', 12, 13, 1n, GOLD),
  ...rowOf('G', 15, 25, 2n, SILVER),
];

const X = ['C-1', 'C-2', 'G-1', 'G-2', 'G-3'];

describe('HoldsService', () => {
  const tx = {
    $queryRaw: vi.fn(),
    booking: { findFirst: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    seat: { findMany: vi.fn(), count: vi.fn() },
    seatClaim: { deleteMany: vi.fn() },
  };
  const prisma = {
    event: { findUnique: vi.fn() },
    seat: { findMany: vi.fn() },
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
  };
  const seatUpdates = { publish: vi.fn() };
  const holdsQueue = { add: vi.fn() };
  let holdsService: HoldsService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-31T23:59:59+06:00');

    prisma.event.findUnique.mockResolvedValue(event);
    prisma.seat.findMany.mockImplementation(({ where }) =>
      HALL.filter((seat) => where.uid.in.includes(seat.uid)),
    );
    tx.$queryRaw.mockResolvedValue([]);
    tx.seat.count.mockResolvedValue(30);
    sell();
    tx.booking.findFirst.mockResolvedValue(null);
    tx.booking.create.mockResolvedValue({
      uid: 'booking-a',
      status: 'HELD',
      expiresAt: dayjs('2027-01-01T00:07:59+06:00').toDate(),
      eventInfo: { uid: 'event-a' },
      seats: [{ seatInfo: { uid: 'C-1' } }, { seatInfo: { uid: 'C-2' } }],
    });
    holdsQueue.add.mockResolvedValue(null);

    holdsService = new HoldsService(
      prisma as unknown as PrismaService,
      new RateLimitService(new FakeRedis() as unknown as RedisService),
      seatUpdates as unknown as SeatUpdatesService,
      holdsQueue as unknown as Queue,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sell = (...sold: string[]) =>
    tx.seat.findMany.mockResolvedValue(
      HALL.map((seat) => ({
        ...seat,
        claims: sold.includes(seat.uid) ? [{ seatId: seat.id }] : [],
      })),
    );

  const hold = (seatUids = X, couponCode?: string) =>
    holdsService.createHold(
      { eventUid: event.uid, seatUids, couponCode },
      'key-1',
      customer,
    );

  const violation = (rule: string, ...labels: string[]) => ({
    rule,
    seats: labels.map((label) => ({ uid: label, label })),
  });

  it('saves the TC-08 price, the 8 minute limit and one claim per seat', async () => {
    const result = await hold(X, 'STAGE15');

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
      { seatId: 25n, price: 127_500, earlyBird: 15_300, net: 103_011 },
      { seatId: 26n, price: 127_500, earlyBird: 15_300, net: 103_011 },
      { seatId: 27n, price: 127_500, earlyBird: 15_300, net: 103_011 },
    ]);
    expect(data.seatClaims.createMany.data).toHaveLength(5);
  });

  it('tells open seat maps and frees the seats when the hold ends', async () => {
    await hold();

    expect(seatUpdates.publish).toHaveBeenCalledWith(
      'event-a',
      ['C-1', 'C-2'],
      'HELD',
    );
    expect(holdsQueue.add).toHaveBeenCalledWith(
      'expire',
      { bookingUid: 'booking-a' },
      { jobId: 'booking-a', delay: 8 * 60 * 1000 },
    );
  });

  it('answers 409 with the taken seats and saves nothing', async () => {
    sell('C-1');

    await expect(hold()).rejects.toMatchObject({
      status: 409,
      response: { data: [violation('SEAT_TAKEN', 'C-1')] },
    });
    expect(tx.booking.create).not.toHaveBeenCalled();
    expect(tx.seatClaim.deleteMany).not.toHaveBeenCalled();
  });

  it('the same Idempotency-Key gets the first hold back', async () => {
    tx.booking.findFirst.mockResolvedValue({ uid: 'first-hold' });

    expect((await hold()).data).toEqual({ uid: 'first-hold' });
    expect(tx.booking.create).not.toHaveBeenCalled();
    expect(seatUpdates.publish).not.toHaveBeenCalled();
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

  it('TC-02: blocks leaving C-5 alone, allows C-5 and C-6', async () => {
    sell('C-1', 'C-2', 'C-3', 'C-4');

    await expect(hold(['C-6', 'C-7'])).rejects.toMatchObject({
      status: 400,
      response: { data: [violation('LONELY_SEAT', 'C-5')] },
    });
    await expect(hold(['C-5', 'C-6'])).resolves.toMatchObject({ status: 201 });
  });

  it('TC-03: lists both lonely seats', async () => {
    await expect(hold(['D-2', 'D-3', 'D-5'])).rejects.toMatchObject({
      status: 400,
      response: { data: [violation('LONELY_SEAT', 'D-1', 'D-4')] },
    });
  });

  it('TC-04: a seat that was already alone can be booked', async () => {
    sell('D-1', 'D-3');
    await expect(hold(['D-2'])).resolves.toMatchObject({ status: 201 });
  });

  it('returns all violations at once', async () => {
    sell('D-5');

    const picked = ['D-2', 'D-3', 'D-5', 'D-6', 'D-7', 'D-8', 'D-9'];
    await expect(hold(picked)).rejects.toMatchObject({
      status: 409,
      response: {
        data: [
          violation('SEAT_TAKEN', 'D-5'),
          violation('MAX_SEATS', ...picked),
          violation('LONELY_SEAT', 'D-1', 'D-4'),
        ],
      },
    });
  });

  it('D2: allows one seat only if two free seats are left in the event', async () => {
    tx.seat.count.mockResolvedValue(3);
    await expect(hold(['D-2'])).rejects.toMatchObject({ status: 400 });

    tx.seat.count.mockResolvedValue(2);
    await expect(hold(['D-2'])).resolves.toMatchObject({ status: 201 });
  });

  it('rejects a coupon code the event does not have', async () => {
    await expect(hold(X, 'STAGE51')).rejects.toMatchObject({
      status: 400,
      message: 'Coupon not found',
    });
    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  it('accepts the coupon code in any case', async () => {
    await hold(X, 'stage15');
    expect(tx.booking.create.mock.calls[0][0].data.appliedDiscount).toBe(
      'COUPON',
    );
  });

  it('rejects seats of another venue', async () => {
    await expect(hold(['C-1', 'Z-1'])).rejects.toMatchObject({ status: 400 });
  });

  it('limits holds per account', async () => {
    for (let i = 0; i < 10; i++) await hold();
    await expect(hold()).rejects.toMatchObject({ status: 429 });
  });
});
