import type { Dayjs } from 'dayjs';
import type { Prisma } from '@app/infra/generated/prisma/client.js';

export const activeClaim = (eventId: bigint, now: Dayjs) =>
  ({
    eventId,
    bookingInfo: {
      OR: [
        { status: 'PAID' },
        { status: 'HELD', expiresAt: { gt: now.toDate() } },
      ],
    },
  }) satisfies Prisma.SeatClaimWhereInput;

export const clearClaims = async (
  tx: Prisma.TransactionClient,
  eventId: bigint,
  seatIds: bigint[],
) => {
  const claims = { eventId, seatId: { in: seatIds } };
  await tx.booking.updateMany({
    where: { status: 'HELD', seatClaims: { some: claims } },
    data: { status: 'EXPIRED' },
  });
  await tx.seatClaim.deleteMany({ where: claims });
};
