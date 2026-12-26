import { HttpStatus, Injectable } from '@nestjs/common';
import type { Result } from '../../common/interfaces/result.interface.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth.types.js';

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
      where: { organizerInfo: { uid: authUser.uid } },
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
