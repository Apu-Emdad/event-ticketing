import dayjs from 'dayjs';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { TicketsService } from './tickets.service.js';

describe('TicketsService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-30T12:00:00+06:00');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates one ticket for each recently paid seat without a ticket', async () => {
    const findMany = vi.fn(async () => [{ id: 1n }, { id: 2n }]);
    const createMany = vi.fn();
    const ticketsService = new TicketsService({
      bookingSeat: { findMany },
      ticket: { createMany },
    } as unknown as PrismaService);

    await ticketsService.createTickets();

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ticketInfo: null,
          cancelledAt: null,
          bookingInfo: {
            status: 'PAID',
            paidAt: { gte: dayjs('2026-12-23T12:00:00+06:00').toDate() },
          },
        },
      }),
    );
    expect(createMany).toHaveBeenCalledWith({
      data: [{ bookingSeatId: 1n }, { bookingSeatId: 2n }],
      skipDuplicates: true,
    });
  });
});
