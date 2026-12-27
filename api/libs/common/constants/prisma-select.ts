import type { Prisma } from '@app/infra/generated/prisma/client.js';

export const BOOKING_SELECT = {
  uid: true,
  status: true,
  heldAt: true,
  expiresAt: true,
  paidAt: true,
  couponCode: true,
  appliedDiscount: true,
  gross: true,
  earlyBird: true,
  discount: true,
  serviceFee: true,
  vat: true,
  payable: true,
  eventInfo: {
    select: {
      uid: true,
      name: true,
      startsAt: true,
      refundTiers: {
        orderBy: { minHoursBefore: 'desc' },
        select: { minHoursBefore: true, percentBps: true },
      },
    },
  },
  userInfo: { select: { uid: true, userName: true, email: true } },
  payments: {
    orderBy: { id: 'desc' },
    select: { paymentRef: true, status: true },
  },
  seats: {
    orderBy: { id: 'asc' },
    select: {
      uid: true,
      price: true,
      earlyBird: true,
      net: true,
      cancelledAt: true,
      refund: true,
      seatInfo: {
        select: {
          uid: true,
          row: true,
          number: true,
          sectionInfo: { select: { code: true, name: true } },
        },
      },
      ticketInfo: { select: { uid: true } },
    },
  },
} satisfies Prisma.BookingSelect;
