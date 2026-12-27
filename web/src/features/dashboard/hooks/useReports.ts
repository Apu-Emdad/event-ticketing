import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { reportsApi } from '../api/reportsApi';
import type { DashboardFilters } from '../types';

export const PAGE_SIZE = 10;

export const useReportEvents = () =>
  useQuery({ queryKey: ['report-events'], queryFn: reportsApi.getEvents });

export const useSales = ({ eventUid, from, to }: DashboardFilters) =>
  useQuery({
    queryKey: ['sales', eventUid, from, to],
    queryFn: () => reportsApi.getSales({ eventUid, from, to }),
    placeholderData: keepPreviousData,
  });

export const useReportBookings = ({
  cursors,
  ...filters
}: DashboardFilters) => {
  const [email] = useDebouncedValue(filters.email, 300);
  const params = {
    ...filters,
    email,
    cursor: cursors[cursors.length - 1],
    pageSize: PAGE_SIZE,
  };
  return useQuery({
    queryKey: ['report-bookings', params],
    queryFn: () => reportsApi.getBookings(params),
    placeholderData: keepPreviousData,
  });
};
