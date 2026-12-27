import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import type { TokenService } from '@app/infra/token/token.service.js';
import { EventsService } from './events.service.js';

const customer = { id: 1n, uid: 'customer-a', userName: 'a', role: 'CUSTOMER' };
const organizer = {
  id: 3n,
  uid: 'organizer-a',
  userName: 'o',
  role: 'ORGANIZER',
};

const claim = (status: string) => [{ bookingInfo: { status } }];

describe('EventsService', () => {
  const prisma = {
    event: { findFirst: vi.fn() },
    section: { findMany: vi.fn() },
  };
  const seatUpdates = { version: vi.fn() };
  const tokenService = { authUser: vi.fn() };
  const eventsService = new EventsService(
    prisma as unknown as PrismaService,
    seatUpdates as unknown as SeatUpdatesService,
    tokenService as unknown as TokenService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    seatUpdates.version.mockResolvedValue(7);
    prisma.event.findFirst.mockResolvedValue({
      id: 10n,
      venueId: 20n,
      uid: 'event-a',
      name: 'Concert',
    });
  });

  it('the seat map shows each seat as free, held or sold, with its version', async () => {
    prisma.section.findMany.mockResolvedValue([
      {
        uid: 'gold',
        seats: [
          { uid: 'C-1', claims: [] },
          { uid: 'C-2', claims: claim('HELD') },
          { uid: 'C-3', claims: claim('PAID') },
        ],
      },
    ]);

    const { data } = await eventsService.getSeatMap('event-a', customer);

    expect(data).toEqual({
      version: 7,
      eventInfo: { uid: 'event-a', name: 'Concert' },
      sections: [
        {
          uid: 'gold',
          seats: [
            { uid: 'C-1', status: 'FREE' },
            { uid: 'C-2', status: 'HELD' },
            { uid: 'C-3', status: 'SOLD' },
          ],
        },
      ],
    });
    expect(prisma.section.findMany.mock.calls[0][0].where).toEqual({
      venueId: 20n,
    });
  });

  it('an organizer opens only their own events', async () => {
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(
      eventsService.getSeatMap('event-b', organizer),
    ).rejects.toMatchObject({ status: 404 });
    expect(prisma.event.findFirst.mock.calls[0][0].where).toEqual({
      uid: 'event-b',
      organizerId: 3n,
    });
  });

  it('the WebSocket handshake checks the token and the event', async () => {
    tokenService.authUser.mockResolvedValue(customer);

    expect(
      await eventsService.seatMapRoom({ token: 't', eventUid: 'event-a' }),
    ).toBe('event-a');
    expect(tokenService.authUser).toHaveBeenCalledWith('t');

    prisma.event.findFirst.mockResolvedValue(null);
    await expect(
      eventsService.seatMapRoom({ token: 't', eventUid: 'missing' }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
