import {
  Accordion,
  Box,
  Button,
  Group,
  Pagination,
  Paper,
  Skeleton,
  Text,
} from '@mantine/core';
import dayjs from 'dayjs';
import { useState } from 'react';
import { Link } from 'react-router';
import { PageTop } from '@/shared/components/layout/PageTop';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { ROUTES } from '@/shared/constants/routes';
import { formatBdt } from '@/shared/utils/format';
import { BookingDetails } from '../components/BookingDetails';
import { StatusBadge } from '../components/StatusBadge';
import { PAGE_SIZE, useBookings } from '../hooks/useBookings';
import type { Booking, BookingList } from '../types';
import { seatLabel } from '../utils';

export const BookingsPage = () => {
  const [page, setPage] = useState(1);
  const { data, isPending, refetch } = useBookings(page);

  return (
    <>
      <PageTop title="My booking" />
      {isPending && (
        <Box role="status" aria-label="Loading your bookings">
          <Skeleton h={420} radius="lg" mb="md" />
          <Skeleton h={80} radius="lg" />
        </Box>
      )}
      {!isPending && !data && (
        <Paper withBorder radius="lg">
          <ErrorState
            message="We could not load your bookings."
            onRetry={() => refetch()}
          />
        </Paper>
      )}
      {data?.total === 0 && (
        <Paper withBorder radius="lg">
          <EmptyState
            title="You have no bookings yet"
            action={
              <Button component={Link} to={ROUTES.seats}>
                Pick seats
              </Button>
            }
          />
        </Paper>
      )}
      {data && data.total > 0 && (
        <Bookings key={data.bookings[0].uid} data={data} />
      )}
      {data && data.total > PAGE_SIZE && (
        <Pagination
          value={page}
          total={Math.ceil(data.total / PAGE_SIZE)}
          onChange={setPage}
          mt="md"
        />
      )}
    </>
  );
};

const Bookings = ({ data }: { data: BookingList }) => {
  const now = dayjs().add(data.clockOffset, 'ms');

  return (
    <Accordion
      multiple
      order={2}
      variant="separated"
      radius="lg"
      defaultValue={[data.bookings[0].uid]}
      styles={{
        item: {
          background: 'var(--mantine-color-body)',
          border: '1px solid var(--mantine-color-default-border)',
        },
      }}
    >
      {data.bookings.map((item) => {
        // an ended hold stays HELD on the server until someone takes the seats
        const isEnded = item.status === 'HELD' && now.isAfter(item.expiresAt);
        const booking: Booking = isEnded
          ? { ...item, status: 'EXPIRED' }
          : item;

        return (
          <Accordion.Item key={booking.uid} value={booking.uid}>
            <Accordion.Control>
              <Group justify="space-between" gap="xs" pr="sm">
                <Box>
                  <Text fw={600}>Booking {booking.uid}</Text>
                  <Text size="sm" c="dimmed">
                    {booking.seats.map(seatLabel).join(', ')}
                  </Text>
                </Box>
                <Group gap="md">
                  <StatusBadge status={booking.status} />
                  <Text fw={600}>{formatBdt(booking.payable)}</Text>
                </Group>
              </Group>
            </Accordion.Control>
            <Accordion.Panel>
              <BookingDetails booking={booking} />
            </Accordion.Panel>
          </Accordion.Item>
        );
      })}
    </Accordion>
  );
};
