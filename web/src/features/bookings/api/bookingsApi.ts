import { type AxiosResponse, isAxiosError } from 'axios';
import dayjs from 'dayjs';
import { axios } from '@/shared/api/interceptor';
import type { Result } from '@/shared/api/types';
import type {
  Booking,
  BookingList,
  BookingResult,
  CancelParams,
} from '../types';

// how far the server clock is ahead of this browser, in ms
const getClockOffset = ({ headers }: AxiosResponse) =>
  dayjs(headers.date).diff(dayjs());

export const bookingsApi = {
  getBooking: async (uid: string): Promise<BookingResult> => {
    try {
      const res = await axios.get<Result<Booking>>(`/bookings/${uid}`);
      return { booking: res.data.data, clockOffset: getClockOffset(res) };
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        return { booking: null, clockOffset: 0 };
      }
      throw error;
    }
  },

  getBookings: async (page: number, pageSize: number): Promise<BookingList> => {
    const res = await axios.get<Result<Omit<BookingList, 'clockOffset'>>>(
      '/bookings',
      { params: { page, pageSize } },
    );
    return { ...res.data.data, clockOffset: getClockOffset(res) };
  },

  cancelSeats: async ({ bookingUid, seatUids }: CancelParams) =>
    (
      await axios.post<Result<Booking>>(`/bookings/${bookingUid}/cancel`, {
        seatUids,
      })
    ).data.data,
};
