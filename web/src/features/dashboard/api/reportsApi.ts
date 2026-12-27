import { axios } from '@/shared/api/interceptor';
import type { Result } from '@/shared/api/types';
import type {
  ReportBookingList,
  ReportBookingsParams,
  ReportEvent,
  Sales,
  SalesParams,
} from '../types';

export const reportsApi = {
  getEvents: async () =>
    (await axios.get<Result<ReportEvent[]>>('/events')).data.data,

  getSales: async ({ eventUid, ...params }: SalesParams) =>
    (
      await axios.get<Result<Sales>>(`/reports/events/${eventUid}/sales`, {
        params,
      })
    ).data.data,

  getBookings: async ({ eventUid, ...params }: ReportBookingsParams) =>
    (
      await axios.get<Result<ReportBookingList>>(
        `/reports/events/${eventUid}/bookings`,
        { params },
      )
    ).data.data,
};
