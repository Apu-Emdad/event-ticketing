// open /dashboard?sample=loading, empty or error to see that state
import {
  buildBooking,
  paySampleBooking,
  type SampleSeat,
} from '@/features/bookings/api/sampleBookings';
import type { Booking, BookingSeat } from '@/features/bookings/types';
import { toDhaka } from '@/shared/utils/format';
import { sample, wait } from '@/shared/utils/sample';
import { sum } from '@/shared/utils/sum';
import type {
  DashboardFilters,
  ReportBookingList,
  ReportEvent,
  Sales,
  SalesParams,
} from '../types';

const SECTIONS = [
  { name: 'VIP', price: 350_000, rows: 'AB', seats: 10 },
  { name: 'GOLD', price: 225_000, rows: 'CDEF', seats: 12 },
  { name: 'SILVER', price: 127_500, rows: 'GHJKLM', seats: 15 },
];
const EMAILS = ['rahim', 'karim', 'mina', 'customer', 'nadia.chowdhury.dhaka'];
const DAYS_AGO = [0, 1, 1, 3, 4, 4, 5, 8, 12];

const makeBooking = (seats: SampleSeat[], i: number): Booking => {
  const time = toDhaka()
    .startOf('day')
    .subtract(DAYS_AGO[i % DAYS_AGO.length], 'day')
    .add(i, 'minute')
    .toISOString();
  const held = {
    ...buildBooking(`BK-${1100 + i}`, seats, i % 6 === 0 ? 'STAGE15' : ''),
    userInfo: { email: `${EMAILS[i % EMAILS.length]}@example.com` },
    heldAt: time,
  };
  if (i % 17 === 3) return { ...held, status: 'AMOUNT_MISMATCH' };
  if (i % 17 === 5) return { ...held, status: 'EXPIRED' };
  if (i % 17 === 8) return { ...held, status: 'REFUND_DUE' };

  const paid = { ...held, ...paySampleBooking(held), paidAt: time };
  if (i % 11 !== 4) return paid;
  const isWhole = i % 2 === 0;
  return {
    ...paid,
    status: isWhole ? 'CANCELLED' : 'PAID',
    seats: paid.seats.map((seat, index) =>
      isWhole || index === 0
        ? {
            ...seat,
            cancelledAt: time,
            refund: Math.round(seat.net * 0.9),
            ticketInfo: null,
          }
        : seat,
    ),
  };
};

const makeBookings = () => {
  const seats = SECTIONS.flatMap(({ name, price, rows, seats: count }) =>
    [...rows].flatMap((row) =>
      Array.from({ length: count }, (_, i) => ({
        row,
        number: i + 1,
        name,
        price,
      })),
    ),
  ).filter((_, i) => i % 4 !== 3);
  const bookings: Booking[] = [];
  for (let i = 0; seats.length > 0; i += 1) {
    bookings.push(makeBooking(seats.splice(0, (i % 4) + 1), i));
  }
  return bookings.toSorted((a, b) => b.heldAt.localeCompare(a.heldAt));
};

const getInRange = async ({ from, to }: SalesParams) => {
  await wait(300);
  if (sample() === 'error') throw new Error('Could not reach the server');
  if (sample() === 'loading') await wait(600_000);
  if (sample() === 'empty') return [];
  return makeBookings().filter(({ heldAt }) => {
    const date = toDhaka(heldAt).format('YYYY-MM-DD');
    return date >= from && date <= to;
  });
};

export const getSampleEvents = async (): Promise<ReportEvent[]> => {
  await wait(200);
  return [
    {
      uid: 'event1',
      name: 'Dhaka Winter Concert',
    },
  ];
};

export const getSampleSales = async (params: SalesParams): Promise<Sales> => {
  const paid = (await getInRange(params)).filter(({ paidAt }) => paidAt);
  const seats = paid.flatMap((booking) => booking.seats);
  const isSold = (seat: BookingSeat) => !seat.cancelledAt;

  const days = [];
  let day = toDhaka(`${params.from}T00:00:00+06:00`);
  while (day.format('YYYY-MM-DD') <= params.to) {
    const date = day.format('YYYY-MM-DD');
    const sales = paid.filter(
      ({ heldAt }) => toDhaka(heldAt).format('YYYY-MM-DD') === date,
    );
    days.push({
      date,
      bookings: sales.length,
      revenue: sum(sales, ({ payable }) => payable),
    });
    day = day.add(1, 'day');
  }

  return {
    days,
    sections: SECTIONS.map(({ name, rows, seats: count }) => ({
      name,
      sold: seats.filter(
        (seat) => isSold(seat) && seat.seatInfo.sectionInfo.name === name,
      ).length,
      seats: rows.length * count,
    })),
    refunds: sum(seats, (seat) => seat.refund ?? 0),
  };
};

export const getSampleReportBookings = async (
  filters: DashboardFilters,
  pageSize: number,
): Promise<ReportBookingList> => {
  const found = (await getInRange(filters)).filter((booking) => {
    return (
      booking.userInfo.email.includes(filters.email.trim().toLowerCase()) &&
      (filters.status === '' || filters.status === booking.status)
    );
  });
  return {
    total: found.length,
    bookings: found.slice(
      (filters.page - 1) * pageSize,
      filters.page * pageSize,
    ),
  };
};
