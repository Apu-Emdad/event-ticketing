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
    // only the webhook ends a payment, so ask the server until it does
    refetchInterval: ({ state }) =>
      state.data?.booking?.payments[0]?.status === 'PENDING' && POLL_MS,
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
