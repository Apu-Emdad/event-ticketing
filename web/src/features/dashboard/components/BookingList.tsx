import { ActionIcon, Box, Text, Tooltip } from '@mantine/core';
import { IconEye } from '@tabler/icons-react';
import { useState } from 'react';
import { StatusBadge } from '@/features/bookings/components/StatusBadge';
import type { Booking } from '@/features/bookings/types';
import { seatLabel } from '@/features/bookings/utils';
import {
  CustomTable,
  type TableHeader,
} from '@/shared/components/ui/CustomTable';
import { formatBdt } from '@/shared/utils/format';
import { PAGE_SIZE, useReportBookings } from '../hooks/useReports';
import type { FilterProps } from '../types';
import { BookingFilters } from './BookingFilters';
import { BookingModal } from './BookingModal';
import { ReportCard } from './ReportCard';

export const BookingList = ({ filters, setFilters }: FilterProps) => {
  const { data, isPending, isError, isPlaceholderData, refetch } =
    useReportBookings(filters);
  const { cursors } = filters;
  const nextCursor = data?.nextCursor;
  const [selected, setSelected] = useState<Booking | null>(null);

  return (
    <ReportCard
      title="Bookings"
      rightSection={
        <BookingFilters filters={filters} setFilters={setFilters} />
      }
    >
      <CustomTable
        headers={getTableHeaders({ onView: setSelected })}
        rows={data?.bookings ?? []}
        isPending={isPending}
        errorMessage={isError ? 'We could not load the bookings.' : ''}
        onRetry={() => refetch()}
        emptyTitle="No bookings found"
        emptyDescription="Try other dates, another email or another status."
        pagination={{
          page: cursors.length,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          hasNext: !!nextCursor && !isPlaceholderData,
          onPrevious: () =>
            setFilters((prev) => ({ ...prev, cursors: cursors.slice(0, -1) })),
          onNext: () =>
            nextCursor &&
            setFilters((prev) => ({
              ...prev,
              cursors: [...cursors, nextCursor],
            })),
        }}
      />
      {selected && (
        <BookingModal booking={selected} onClose={() => setSelected(null)} />
      )}
    </ReportCard>
  );
};

interface HeaderDeps {
  onView: (booking: Booking) => void;
}

const getTableHeaders = ({ onView }: HeaderDeps): TableHeader<Booking>[] => [
  {
    label: 'Booking',
    render: (booking) => (
      <Box style={{ overflowWrap: 'anywhere' }}>
        <Text size="sm" fw={500}>
          {booking.uid}
        </Text>
        <Text size="sm" c="dimmed">
          {booking.userInfo.email}
        </Text>
        <Box hiddenFrom="sm" mt={4}>
          <StatusBadge status={booking.status} />
        </Box>
      </Box>
    ),
  },
  {
    label: 'Seats',
    visibleFrom: 'sm',
    render: ({ seats }) => seats.map(seatLabel).join(', '),
  },
  {
    label: 'Status',
    visibleFrom: 'sm',
    render: ({ status }) => <StatusBadge status={status} />,
  },
  {
    label: 'Payable',
    align: 'right',
    render: ({ payable }) => formatBdt(payable),
  },
  {
    label: 'Details',
    align: 'right',
    render: (booking) => (
      <Tooltip label="View details">
        <ActionIcon
          variant="default"
          aria-label={`View details of ${booking.uid}`}
          onClick={() => onView(booking)}
        >
          <IconEye size={18} />
        </ActionIcon>
      </Tooltip>
    ),
  },
];
