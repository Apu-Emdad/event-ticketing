// temporary sample data, delete this file when the seat API is ready
// open /?sample=loading, empty, error, reconnecting or taken to see that state
import { holdSampleBooking } from '@/features/bookings/api/sampleBookings';
import type { Booking } from '@/features/bookings/types';
import { sample, wait } from '@/shared/utils/sample';
import {
  HoldError,
  type HoldParams,
  type SeatListener,
  type SeatMap,
  type SeatRow,
  type SeatStatus,
  type Violation,
} from '../types';

const SECTIONS = [
  { name: 'VIP', price: 350_000, rows: 'AB', seats: 10 },
  { name: 'GOLD', price: 225_000, rows: 'CDEF', seats: 12 },
  { name: 'SILVER', price: 127_500, rows: 'GHJKLM', seats: 15 },
];
const SOLD = 'A-4 A-5 D-6 D-7 H-8 H-9 H-10 K-1 K-2'.split(' ');
const HELD = 'B-3 B-4 E-9 E-10'.split(' ');

const statusOf = (uid: string): SeatStatus => {
  if (SOLD.includes(uid)) return 'SOLD';
  return HELD.includes(uid) ? 'HELD' : 'FREE';
};

const seatMap: SeatMap = {
  event: {
    uid: 'event1',
    name: 'Dhaka Winter Concert',
    venueName: 'Dhaka Concert Hall',
    startsAt: '2027-01-15T19:00:00+06:00',
    maxSeatsPerBooking: 6,
  },
  sections: SECTIONS.map(({ name, price, rows, seats }) => ({
    uid: name,
    name,
    price,
    rows: [...rows].map((row) => ({
      name: row,
      seats: Array.from({ length: seats }, (_, i) => ({
        uid: `${row}-${i + 1}`,
        number: i + 1,
        status: statusOf(`${row}-${i + 1}`),
      })),
    })),
  })),
};

export const getSampleSeatMap = async (): Promise<SeatMap> => {
  await wait(400);
  if (sample() === 'loading') await wait(600_000);
  if (sample() === 'error') throw new Error('Could not reach the server');
  if (sample() === 'empty') return { ...seatMap, sections: [] };
  return seatMap;
};

const lonelySeats = (row: SeatRow, picked: string[]): string[] => {
  const isLonely = (index: number, taken: string[]) =>
    [index - 1, index, index + 1].every((i) => {
      const seat = row.seats[i];
      const free =
        !!seat && seat.status === 'FREE' && !taken.includes(seat.uid);
      return i === index ? free : !free;
    });
  return row.seats
    .filter((_, i) => isLonely(i, picked) && !isLonely(i, []))
    .map((seat) => seat.uid);
};

export const holdSampleSeats = async ({
  seatUids,
  couponCode,
}: HoldParams): Promise<Booking> => {
  await wait(500);
  const violations = seatMap.sections
    .flatMap((section) => section.rows)
    .map((row) => lonelySeats(row, seatUids))
    .filter((uids) => uids.length > 0)
    .map((uids): Violation => ({
      rule: 'LONELY_SEAT',
      seatUids: uids,
      message: `This leaves ${uids.join(' and ')} alone. Pick ${uids.length > 1 ? 'them' : 'it'} too, or move your seats.`,
    }));
  if (violations.length > 0) throw new HoldError(violations);
  return holdSampleBooking(
    seatMap.sections.flatMap(({ name, price, rows }) =>
      rows.flatMap((row) =>
        row.seats
          .filter((seat) => seatUids.includes(seat.uid))
          .map((seat) => ({ row: row.name, number: seat.number, name, price })),
      ),
    ),
    couponCode,
  );
};

export const listenToSampleSeats = (listener: SeatListener) => {
  const timer = setTimeout(() => {
    if (sample() === 'reconnecting') listener.onConnection(false);
    if (sample() === 'taken') {
      listener.onChange([{ seatUid: 'C-2', status: 'HELD' }]);
    }
  }, 6000);
  return () => clearTimeout(timer);
};
