import type { Dispatch, SetStateAction } from 'react';
import type { Booking } from '@/features/bookings/types';

export interface ReportEvent {
  uid: string;
  name: string;
}

export interface SalesParams {
  eventUid: string;
  from: string;
  to: string;
}

export interface DaySales {
  date: string;
  bookings: number;
  revenue: number;
}

export interface SectionSales {
  name: string;
  sold: number;
  seats: number;
}

export interface Sales {
  days: DaySales[];
  sections: SectionSales[];
  refunds: number;
}

export interface DashboardFilters extends SalesParams {
  email: string;
  status: string;
  // one cursor per opened page, the last one is the current page
  cursors: string[];
}

export interface ReportBookingsParams extends SalesParams {
  email: string;
  status: string;
  cursor: string;
  pageSize: number;
}

export interface FilterProps {
  filters: DashboardFilters;
  setFilters: Dispatch<SetStateAction<DashboardFilters>>;
}

export interface ReportBookingList {
  total: number;
  bookings: Booking[];
  nextCursor: string | null;
}
