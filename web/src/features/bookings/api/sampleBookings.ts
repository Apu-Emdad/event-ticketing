// open /checkout/BK-1005?sample=loading, empty, error, expired or refund to see that state
// open /bookings?sample=loading, empty or error to see that state
import dayjs from 'dayjs';
import { sample, wait } from '@/shared/utils/sample';
import type {
  Booking,
  BookingList,
  BookingResult,
  CancelParams,
} from '../types';

export interface SampleSeat {
  row: string;
  number: number;
  name: string;
  price: number;
}

const STORAGE_KEY = 'sample-bookings';
const CURRENT = 'BK-1005';
const STARTS_AT = '2027-01-15T19:00:00+06:00';

const percent = (amount: number, bps: number) =>
  Math.round((amount * bps) / 10_000);

const gold = (row: string, number: number): SampleSeat => ({
  row,
  number,
  name: 'GOLD',
  price: 225_000,
});
const silver = (row: string, number: number): SampleSeat => ({
  row,
  number,
  name: 'SILVER',
  price: 127_500,
});

const splitDiscount = (discount: number, prices: number[], total: number) => {
  const shares = prices.map((price) => Math.floor((discount * price) / total));
  const leftover = discount - shares.reduce((sum, share) => sum + share, 0);
  prices
    .map((price, index) => ({ index, rest: (discount * price) % total }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, leftover)
    .forEach(({ index }) => (shares[index] += 1));
  return shares;
};

const refundBps = () => {
  const hoursLeft = dayjs(STARTS_AT).diff(dayjs(), 'hour', true);
  if (hoursLeft >= 72) return 9000;
  return hoursLeft >= 24 ? 5000 : 0;
};

export const buildBooking = (
  uid: string,
  seats: SampleSeat[],
  couponCode: string,
): Booking => {
  const earlyBirds = seats.map(({ name, price }) =>
    name === 'VIP' ? 0 : percent(price, 1200),
  );
  const gross = seats.reduce((sum, seat) => sum + seat.price, 0);
  const earlyBird = earlyBirds.reduce((sum, amount) => sum + amount, 0);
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
  const prices = seats.map((seat, i) => seat.price - earlyBirds[i]);
  const shares = splitDiscount(discount, prices, subtotal);

  return {
    uid,
    status: 'HELD',
    heldAt: dayjs().toISOString(),
    expiresAt: dayjs().add(8, 'minute').toISOString(),
    paidAt: null,
    couponCode,
    appliedDiscount: coupon > group ? 'COUPON' : group > 0 ? 'GROUP' : 'NONE',
    gross,
    earlyBird,
    discount,
    serviceFee,
    vat,
    payable: Math.round((net + serviceFee + vat) / 100) * 100,
    refundBps: refundBps(),
    userInfo: { email: 'customer@example.com' },
    eventInfo: {
      uid: 'event1',
      name: 'Dhaka Winter Concert',
      startsAt: STARTS_AT,
    },
    seats: seats.map(({ row, number, name, price }, i) => ({
      uid: `${uid}-${row}-${number}`,
      price,
      earlyBird: earlyBirds[i],
      net: prices[i] - shares[i],
      cancelledAt: null,
      refund: null,
      seatInfo: {
        uid: `${row}-${number}`,
        row,
        number,
        sectionInfo: { name },
      },
      ticketInfo: null,
    })),
    payments: [],
  };
};

export const paySampleBooking = (booking: Booking): Booking => ({
  ...booking,
  status: 'PAID',
  paidAt: dayjs().toISOString(),
  seats: booking.seats.map((seat) => ({
    ...seat,
    ticketInfo: { uid: `TK-${booking.uid.slice(3)}-${seat.seatInfo.uid}` },
  })),
});

const FIVE_SEATS = [
  gold('C', 1),
  gold('C', 2),
  silver('G', 1),
  silver('G', 2),
  silver('G', 3),
];

const readAll = (): Booking[] => {
  const saved = sessionStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved) as Booking[];
  return [
    paySampleBooking(buildBooking('BK-1004', [gold('D', 6), gold('D', 7)], '')),
    paySampleBooking(buildBooking('BK-1001', FIVE_SEATS, 'STAGE15')),
  ];
};

export const saveSampleBooking = (booking: Booking) => {
  const all = readAll();
  const isNew = all.every(({ uid }) => uid !== booking.uid);
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(
      isNew
        ? [booking, ...all]
        : all.map((old) => (old.uid === booking.uid ? booking : old)),
    ),
  );
};

export const holdSampleBooking = (seats: SampleSeat[], couponCode: string) => {
  const booking = buildBooking(CURRENT, seats, couponCode);
  saveSampleBooking(booking);
  return booking;
};

export const readSampleBooking = (): Booking =>
  readAll().find(({ uid }) => uid === CURRENT) ??
  holdSampleBooking(FIVE_SEATS, 'STAGE15');

export const getSampleBooking = async (uid: string): Promise<BookingResult> => {
  await wait(300);
  if (sample() === 'loading') await wait(600_000);
  if (sample() === 'error') throw new Error('Could not reach the server');
  const booking =
    uid === CURRENT
      ? readSampleBooking()
      : readAll().find((item) => item.uid === uid);
  if (sample() === 'empty' || !booking) {
    return { booking: null, clockOffset: 0 };
  }
  if (sample() === 'expired') booking.status = 'EXPIRED';
  return { booking, clockOffset: 0 };
};

export const getSampleBookings = async (
  page: number,
  pageSize: number,
): Promise<BookingList> => {
  await wait(300);
  if (sample() === 'loading') await wait(600_000);
  if (sample() === 'error') throw new Error('Could not reach the server');
  const all = sample() === 'empty' ? [] : readAll();
  return {
    total: all.length,
    bookings: all.slice((page - 1) * pageSize, page * pageSize),
    clockOffset: 0,
  };
};

export const cancelSampleSeats = async ({
  bookingUid,
  seatUids,
}: CancelParams): Promise<Booking> => {
  await wait(500);
  const booking = readAll().find(({ uid }) => uid === bookingUid);
  if (!booking) throw new Error('Booking not found');
  const seats = booking.seats.map((seat) =>
    seatUids.includes(seat.uid)
      ? {
          ...seat,
          cancelledAt: dayjs().toISOString(),
          refund: percent(seat.net, refundBps()),
          ticketInfo: null,
        }
      : seat,
  );
  const next: Booking = {
    ...booking,
    status: seats.every((seat) => seat.cancelledAt) ? 'CANCELLED' : 'PAID',
    seats,
  };
  saveSampleBooking(next);
  return next;
};
