import { HttpStatus, Injectable } from '@nestjs/common';
import type { Result } from '@app/common/interfaces/result.interface.js';
import type { Prisma } from '@app/infra/generated/prisma/client.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';

const EVENT_SELECT = {
  uid: true,
  name: true,
  startsAt: true,
  venueInfo: { select: { uid: true, name: true } },
} satisfies Prisma.EventSelect;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyEvents(authUser: AuthUser): Promise<Result> {
    const events = await this.prisma.event.findMany({
      where: { organizerId: authUser.id },
      orderBy: { startsAt: 'desc' },
      select: EVENT_SELECT,
    });

    return {
      status: HttpStatus.OK,
      message: 'Events fetched successfully',
      data: events,
    };
  }
}
