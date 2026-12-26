// temporary sample data, delete this file when the booking API is ready
// open /checkout/BK-1005?sample=loading, empty, error, expired or refund to see that state
import dayjs from 'dayjs';
import { sample, wait } from '@/shared/utils/sample';
import type { Booking, BookingResult, BookingSeat } from '../types';

const STORAGE_KEY = 'sample-booking';

const percent = (amount: number, bps: number) =>
  Math.round((amount * bps) / 10_000);

const toSeat = (
  row: string,
  number: number,
  name: string,
  price: number,
): BookingSeat => ({
  uid: `booking-${row}-${number}`,
  price,
  seatInfo: {
    uid: `${row}-${number}`,
    row,
    number,
    sectionInfo: { name },
  },
});

const DEFAULT_SEATS = [
  toSeat('C', 1, 'GOLD', 225_000),
  toSeat('C', 2, 'GOLD', 225_000),
  toSeat('G', 1, 'SILVER', 127_500),
  toSeat('G', 2, 'SILVER', 127_500),
  toSeat('G', 3, 'SILVER', 127_500),
];

export const saveSampleBooking = (booking: Booking) =>
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(booking));

export const createSampleBooking = (
  seats: BookingSeat[],
  couponCode: string,
): Booking => {
  const gross = seats.reduce((sum, seat) => sum + seat.price, 0);
  const earlyBird = seats
    .filter((seat) => seat.seatInfo.sectionInfo.name !== 'VIP')
    .reduce((sum, seat) => sum + percent(seat.price, 1200), 0);
  const subtotal = gross - earlyBird;
  const group = seats.length >= 4 ? percent(subtotal, 800) : 0;
  const coupon =
    couponCode.toUpperCase() === 'STAGE15' && subtotal >= 500_000
      ? Math.min(percent(subtotal, 1500), 60_000)
      : 0;
  const discount = Math.max(group, coupon);
  const net = subtotal - discount;
  const serviceFee = Math.min(Math.max(percent(net, 250), 4_000), 15_000);
  const vat = percent(net + serviceFee, 500);

  const booking: Booking = {
    uid: 'BK-1005',
    status: 'HELD',
    heldAt: dayjs().toISOString(),
    expiresAt: dayjs().add(8, 'minute').toISOString(),
    couponCode,
    appliedDiscount: coupon > group ? 'COUPON' : group > 0 ? 'GROUP' : 'NONE',
    gross,
    earlyBird,
    discount,
    serviceFee,
    vat,
    payable: Math.round((net + serviceFee + vat) / 100) * 100,
    eventInfo: {
      uid: 'event1',
      name: 'Dhaka Winter Concert',
      startsAt: '2027-01-15T19:00:00+06:00',
    },
    seats,
    payments: [],
  };
  saveSampleBooking(booking);
  return booking;
};

export const holdSampleBooking = (
  seats: { row: string; number: number; name: string; price: number }[],
  couponCode: string,
) =>
  createSampleBooking(
    seats.map((seat) => toSeat(seat.row, seat.number, seat.name, seat.price)),
    couponCode,
  );

export const readSampleBooking = (): Booking => {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  return saved
    ? (JSON.parse(saved) as Booking)
    : createSampleBooking(DEFAULT_SEATS, 'STAGE15');
};

export const getSampleBooking = async (uid: string): Promise<BookingResult> => {
  await wait(300);
  if (sample() === 'loading') await wait(600_000);
  if (sample() === 'error') throw new Error('Could not reach the server');
  const booking = readSampleBooking();
  if (sample() === 'empty' || booking.uid !== uid) {
    return { booking: null, clockOffset: 0 };
  }
  if (sample() === 'expired') booking.status = 'EXPIRED';
  return { booking, clockOffset: 0 };
};
