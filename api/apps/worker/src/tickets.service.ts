import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';

const BATCH_SIZE = 1000;

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  // finds seats paid in the last 7 days without a ticket, so a lost job is not a lost ticket
  async createTickets(): Promise<void> {
    let found = 0;
    // a full batch means more may be waiting, so a backlog never blocks new tickets
    do {
      found = await this.createBatch();
    } while (found === BATCH_SIZE);
  }

  async createBatch(): Promise<number> {
    const seats = await this.prisma.bookingSeat.findMany({
      where: {
        ticketInfo: null,
        cancelledAt: null,
        bookingInfo: {
          status: 'PAID',
          paidAt: { gte: dayjs().subtract(7, 'day').toDate() },
        },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });

    // one ticket per seat is a unique rule, so a second run adds nothing
    await this.prisma.ticket.createMany({
      data: seats.map((seat) => ({ bookingSeatId: seat.id })),
      skipDuplicates: true,
    });
    return seats.length;
  }
}
