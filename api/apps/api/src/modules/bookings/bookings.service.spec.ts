import dayjs from 'dayjs';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import { BookingsService } from './bookings.service.js';

const customer = { id: 1n, uid: 'customer-a', userName: 'a', role: 'CUSTOMER' };

const eventInfo = {
  startsAt: dayjs('2027-01-15T19:00:00+06:00').toDate(),
  refundTiers: [
    { minHoursBefore: 72, percentBps: 9000 },
    { minHoursBefore: 24, percentBps: 5000 },
  ],
};

// C-1 and G-3 of the TC-08 booking
const seats = [
  { id: 1n, uid: 'C-1', seatId: 11n, net: 181_783 },
  { id: 5n, uid: 'G-3', seatId: 15n, net: 103_011 },
];

describe('BookingsService cancelSeats', () => {
  const tx = {
    $queryRaw: vi.fn(),
    booking: { findFirst: vi.fn(), update: vi.fn() },
  };
  const seatUpdates = { publish: vi.fn() };
  const bookingsService = new BookingsService(
    {
      $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    } as unknown as PrismaService,
    seatUpdates as unknown as SeatUpdatesService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2027-01-12T19:00:00+06:00');
    tx.booking.findFirst.mockResolvedValue({
      id: 1n,
      status: 'PAID',
      seats,
      eventInfo,
    });
    tx.booking.update.mockResolvedValue({
      uid: 'booking-a',
      eventInfo: { ...eventInfo, uid: 'event-a' },
      seats: [
        { uid: 'C-1', seatInfo: { uid: 'hall-C-1' } },
        { uid: 'G-3', seatInfo: { uid: 'hall-G-3' } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const cancel = (...seatUids: string[]) =>
    bookingsService.cancelSeats('booking-a', { seatUids }, customer);

  it.each([
    ['2027-01-12T19:00:00+06:00', 9000, [163_605, 92_710]],
    ['2027-01-12T19:00:01+06:00', 5000, [90_892, 51_506]],
    ['2027-01-14T19:00:01+06:00', 0, [0, 0]],
  ])('TC-13: at %s the refund is %i bps', async (at, refundBps, refunds) => {
    vi.setSystemTime(at);

    const result = await cancel('C-1', 'G-3');

    expect(result).toMatchObject({ status: 200, data: { refundBps } });
    const { data } = tx.booking.update.mock.calls[0][0];
    expect(data.status).toBe('CANCELLED');
    expect(data.seats.update).toEqual([
      {
        where: { id: 1n },
        data: { cancelledAt: dayjs(at).toDate(), refund: refunds[0] },
      },
      {
        where: { id: 5n },
        data: { cancelledAt: dayjs(at).toDate(), refund: refunds[1] },
      },
    ]);
  });

  it('cancelling some seats keeps the booking paid and frees only them', async () => {
    await cancel('G-3');

    const { data } = tx.booking.update.mock.calls[0][0];
    expect(data.status).toBe('PAID');
    expect(data.seats.update).toHaveLength(1);
    expect(data.seatClaims.deleteMany.seatId.in).toEqual([15n]);
    expect(seatUpdates.publish).toHaveBeenCalledWith(
      'event-a',
      ['hall-G-3'],
      'FREE',
    );
  });

  it('rejects a seat that is already cancelled or not in the booking', async () => {
    await expect(cancel('C-1', 'C-2')).rejects.toMatchObject({ status: 409 });
    expect(tx.booking.update).not.toHaveBeenCalled();
  });

  it.each(['HELD', 'EXPIRED', 'CANCELLED', 'REFUND_DUE'])(
    'rejects a %s booking',
    async (status) => {
      tx.booking.findFirst.mockResolvedValue({ status, seats, eventInfo });
      await expect(cancel('C-1')).rejects.toMatchObject({ status: 409 });
    },
  );
});
