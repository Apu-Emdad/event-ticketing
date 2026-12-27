import type { BookingSeat } from './types';

export const seatLabel = ({ seatInfo }: BookingSeat) =>
  `${seatInfo.row}-${seatInfo.number}`;
