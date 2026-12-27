import { Paper, Stack } from '@mantine/core';
import { useState } from 'react';
import { PageTop } from '@/shared/components/layout/PageTop';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { PageLoader } from '@/shared/components/ui/PageLoader';
import { toDhaka } from '@/shared/utils/format';
import { BookingList } from '../components/BookingList';
import { ReportFilters } from '../components/ReportFilters';
import { SalesReport } from '../components/SalesReport';
import { useReportEvents } from '../hooks/useReports';
import type { DashboardFilters, ReportEvent } from '../types';

export const DashboardPage = () => {
  const { data: events, isPending, refetch } = useReportEvents();

  if (isPending) return <PageLoader />;
  if (events?.length) return <Dashboard events={events} />;
  return (
    <>
      <PageTop title="Organizer dashboard" />
      <Paper withBorder radius="lg">
        {events ? (
          <EmptyState title="You have no events yet" />
        ) : (
          <ErrorState
            message="We could not load your events."
            onRetry={() => refetch()}
          />
        )}
      </Paper>
    </>
  );
};

const Dashboard = ({ events }: { events: ReportEvent[] }) => {
  const [filters, setFilters] = useState<DashboardFilters>(() => ({
    eventUid: events[0].uid,
    from: toDhaka().subtract(6, 'day').format('YYYY-MM-DD'),
    to: toDhaka().format('YYYY-MM-DD'),
    email: '',
    status: '',
    cursors: [''],
  }));

  return (
    <>
      <PageTop
        title="Organizer dashboard"
        rightSection={
          <ReportFilters
            events={events}
            filters={filters}
            setFilters={setFilters}
          />
        }
      />
      <Stack gap="md">
        <SalesReport filters={filters} />
        <BookingList filters={filters} setFilters={setFilters} />
      </Stack>
    </>
  );
};
