import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { bookingsApi } from '../api/bookingsApi';

export const PAGE_SIZE = 10;

export const useBookings = (page: number) =>
  useQuery({
    queryKey: ['bookings', page],
    queryFn: () => bookingsApi.getBookings(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

export const useCancelSeats = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bookingsApi.cancelSeats,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookings'] }),
  });
};
