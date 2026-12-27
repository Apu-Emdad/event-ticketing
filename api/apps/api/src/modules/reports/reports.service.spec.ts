import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { ReportsService } from './reports.service.js';

const organizer = {
  id: 3n,
  uid: 'organizer-a',
  userName: 'o',
  role: 'ORGANIZER',
};
const range = { from: '2027-01-01', to: '2027-01-03' };

describe('ReportsService', () => {
  const prisma = {
    event: { findFirst: vi.fn() },
    booking: { count: vi.fn(), findMany: vi.fn() },
    bookingSeat: { aggregate: vi.fn() },
    $queryRaw: vi.fn(),
  };
  const reportsService = new ReportsService(prisma as unknown as PrismaService);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.event.findFirst.mockResolvedValue({ id: 10n, venueId: 20n });
    prisma.booking.count.mockResolvedValue(25);
  });

  it('the sales report gives revenue as a number and the refunds', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { date: '2027-01-01', bookings: 2, revenue: 60_000_000_000n },
        { date: '2027-01-02', bookings: 0, revenue: 0n },
      ])
      .mockResolvedValueOnce([{ name: 'GOLD', seats: 48, sold: 3 }]);
    prisma.bookingSeat.aggregate.mockResolvedValue({
      _sum: { refund: 178_200 },
    });

    const { data } = await reportsService.getSales('event-a', range, organizer);

    expect(data).toEqual({
      days: [
        { date: '2027-01-01', bookings: 2, revenue: 60_000_000_000 },
        { date: '2027-01-02', bookings: 0, revenue: 0 },
      ],
      sections: [{ name: 'GOLD', seats: 48, sold: 3 }],
      refunds: 178_200,
    });
    expect(prisma.bookingSeat.aggregate.mock.calls[0][0].where).toEqual({
      bookingInfo: { eventId: 10n },
      cancelledAt: {
        gte: new Date('2026-12-31T18:00:00Z'),
        lte: new Date('2027-01-03T17:59:59.999Z'),
      },
    });
  });

  it('an organizer opens only their own events', async () => {
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(
      reportsService.getSales('event-b', range, organizer),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.event.findFirst.mock.calls[0][0].where).toEqual({
      uid: 'event-b',
      organizerId: 3n,
    });
  });

  it('the booking list filters by email and status, and gives the next cursor', async () => {
    prisma.booking.findMany.mockResolvedValue([
      { uid: 'b3' },
      { uid: 'b2' },
      { uid: 'b1' },
    ]);

    const { data } = await reportsService.getBookings(
      'event-a',
      { ...range, email: ' Rahim ', status: 'PAID', pageSize: 2, cursor: 'b4' },
      organizer,
    );

    expect(data).toEqual({
      total: 25,
      bookings: [{ uid: 'b3' }, { uid: 'b2' }],
      nextCursor: 'b1',
    });
    const args = prisma.booking.findMany.mock.calls[0][0];
    expect(args).toMatchObject({
      cursor: { uid: 'b4' },
      take: 3,
      where: {
        eventId: 10n,
        status: 'PAID',
        userInfo: { email: { contains: 'Rahim', mode: 'insensitive' } },
      },
    });
    expect(prisma.booking.count.mock.calls[0][0].where).toEqual(args.where);
  });

  it('the last page has no next cursor, and empty filters are left out', async () => {
    prisma.booking.findMany.mockResolvedValue([{ uid: 'b1' }]);

    const { data } = await reportsService.getBookings(
      'event-a',
      { ...range, email: '', status: '' },
      organizer,
    );

    expect(data.nextCursor).toBeNull();
    const { where, cursor } = prisma.booking.findMany.mock.calls[0][0];
    expect(where.status).toBeUndefined();
    expect(where.userInfo).toBeUndefined();
    expect(cursor).toBeUndefined();
  });

  it.each([
    { from: '2027-01-03', to: '2027-01-01' },
    { from: '2026-01-01', to: '2027-01-02' },
  ])('rejects the range $from to $to', async (badRange) => {
    await expect(
      reportsService.getSales('event-a', badRange, organizer),
    ).rejects.toMatchObject({ status: 400 });
  });
});
