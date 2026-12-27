import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsApi } from '@/features/bookings/api/bookingsApi';
import { paymentsApi } from '../api/paymentsApi';

const POLL_MS = 1500;

export const useCheckout = (bookingUid: string) => {
  const queryClient = useQueryClient();
  const queryKey = ['booking', bookingUid];
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const query = useQuery({
    queryKey,
    queryFn: () => bookingsApi.getBooking(bookingUid),
    // a read during the webhook can mix old and new rows, so ask until the booking changes
    refetchInterval: ({ state }) => {
      const booking = state.data?.booking;
      const payment = booking?.payments[0];
      return (
        (booking?.status === 'HELD' || booking?.status === 'EXPIRED') &&
        !!payment &&
        payment.status !== 'FAILED' &&
        POLL_MS
      );
    },
    refetchIntervalInBackground: true,
  });

  const start = useMutation({
    mutationFn: () => paymentsApi.start(bookingUid),
    onSuccess: refresh,
  });
  const choose = useMutation({
    mutationFn: paymentsApi.choose,
    onSuccess: refresh,
  });

  return { query, start, choose };
};
