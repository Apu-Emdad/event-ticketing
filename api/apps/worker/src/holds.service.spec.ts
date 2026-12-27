import dayjs from 'dayjs';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import { HoldsService } from './holds.service.js';

describe('HoldsService expireHold', () => {
  const tx = {
    booking: { updateMany: vi.fn() },
    seatClaim: { findMany: vi.fn(), deleteMany: vi.fn() },
  };
  const seatUpdates = { publish: vi.fn() };
  const holdsService = new HoldsService(
    {
      $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    } as unknown as PrismaService,
    seatUpdates as unknown as SeatUpdatesService,
  );
  const expired = { bookingInfo: { uid: 'booking-a', status: 'EXPIRED' } };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2027-01-01T00:08:00+06:00');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends an unpaid hold, frees its seats and tells open seat maps', async () => {
    tx.seatClaim.findMany.mockResolvedValue([
      { eventInfo: { uid: 'event-a' }, seatInfo: { uid: 'C-1' } },
      { eventInfo: { uid: 'event-a' }, seatInfo: { uid: 'C-2' } },
    ]);

    await holdsService.expireHold('booking-a');

    expect(tx.booking.updateMany).toHaveBeenCalledWith({
      where: {
        uid: 'booking-a',
        status: 'HELD',
        expiresAt: { lte: dayjs('2027-01-01T00:08:00+06:00').toDate() },
      },
      data: { status: 'EXPIRED' },
    });
    expect(tx.seatClaim.findMany.mock.calls[0][0].where).toEqual(expired);
    expect(tx.seatClaim.deleteMany).toHaveBeenCalledWith({ where: expired });
    expect(seatUpdates.publish).toHaveBeenCalledWith(
      'event-a',
      ['C-1', 'C-2'],
      'FREE',
    );
  });

  it('frees the seats a new hold left, after that hold ended the booking', async () => {
    tx.seatClaim.findMany.mockResolvedValue([
      { eventInfo: { uid: 'event-a' }, seatInfo: { uid: 'C-2' } },
    ]);

    await holdsService.expireHold('booking-a');

    expect(seatUpdates.publish).toHaveBeenCalledWith(
      'event-a',
      ['C-2'],
      'FREE',
    );
  });

  it('leaves a paid booking alone', async () => {
    tx.seatClaim.findMany.mockResolvedValue([]);

    await holdsService.expireHold('booking-a');

    expect(seatUpdates.publish).not.toHaveBeenCalled();
  });
});
