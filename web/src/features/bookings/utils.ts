import type { BookingSeat } from './types';

export const seatLabel = ({ seatInfo }: BookingSeat) =>
  `${seatInfo.row}-${seatInfo.number}`;

export const STATUS_LABELS = {
  PAID: 'Paid',
  HELD: 'On hold',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  REFUND_DUE: 'Refund due',
  AMOUNT_MISMATCH: 'Wrong amount',
};
