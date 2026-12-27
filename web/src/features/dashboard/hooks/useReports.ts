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

export const useReportBookings = (filters: DashboardFilters) => {
  const [email] = useDebouncedValue(filters.email, 300);
  const params = { ...filters, email };
  return useQuery({
    queryKey: ['report-bookings', params],
    queryFn: () => reportsApi.getBookings(params, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });
};
