import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';

@Injectable()
export class HoldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seatUpdates: SeatUpdatesService,
  ) {}

  async expireHold(bookingUid: string): Promise<void> {
    const claims = await this.prisma.$transaction(async (tx) => {
      // a payment that came first keeps the booking; this changes nothing then
      await tx.booking.updateMany({
        where: {
          uid: bookingUid,
          status: 'HELD',
          expiresAt: { lte: dayjs().toDate() },
        },
        data: { status: 'EXPIRED' },
      });

      // a new hold may have ended this booking already and taken some of its seats
      const expired = {
        bookingInfo: { uid: bookingUid, status: 'EXPIRED' },
      } as const;
      const left = await tx.seatClaim.findMany({
        where: expired,
        select: {
          eventInfo: { select: { uid: true } },
          seatInfo: { select: { uid: true } },
        },
      });
      await tx.seatClaim.deleteMany({ where: expired });
      return left;
    });

    if (claims.length) {
      this.seatUpdates.publish(
        claims[0].eventInfo.uid,
        claims.map((claim) => claim.seatInfo.uid),
        'FREE',
      );
    }
  }
}
