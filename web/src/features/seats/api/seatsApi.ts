import type { Booking } from '@/features/bookings/types';
import { axios } from '@/shared/api/interceptor';
import type { Result } from '@/shared/api/types';
import type {
  EventInfo,
  HoldParams,
  Seat,
  SeatMap,
  SeatMapResponse,
  SeatRow,
} from '../types';

const toRows = (seats: Seat[]): SeatRow[] =>
  [...new Set(seats.map((seat) => seat.row))].map((name) => ({
    name,
    seats: seats.filter((seat) => seat.row === name),
  }));

export const seatsApi = {
  getEvents: async () =>
    (await axios.get<Result<EventInfo[]>>('/events')).data.data,

  getSeatMap: async (eventUid: string): Promise<SeatMap> => {
    const { data } = (
      await axios.get<Result<SeatMapResponse>>(`/events/${eventUid}/seat-map`)
    ).data;
    return {
      ...data,
      sections: data.sections.map(({ seats, ...section }) => ({
        ...section,
        rows: toRows(seats),
      })),
    };
  },

  hold: async ({ idempotencyKey, ...body }: HoldParams) =>
    (
      await axios.post<Result<Booking>>('/holds', body, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    ).data.data,
};
