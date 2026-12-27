import {
  Box,
  Grid,
  Paper,
  Progress,
  SimpleGrid,
  Skeleton,
  Text,
} from '@mantine/core';
import dayjs from 'dayjs';
import { getErrorMessage } from '@/shared/api/interceptor';
import {
  CustomTable,
  type TableHeader,
} from '@/shared/components/ui/CustomTable';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { formatBdt } from '@/shared/utils/format';
import { sum } from '@/shared/utils/sum';
import { useSales } from '../hooks/useReports';
import type { DashboardFilters, DaySales, SectionSales } from '../types';
import { ReportCard } from './ReportCard';

export const SalesReport = ({ filters }: { filters: DashboardFilters }) => {
  const { data, isPending, error, refetch } = useSales(filters);

  if (isPending) {
    return (
      <Box role="status" aria-label="Loading the report">
        <Skeleton h={100} radius="lg" mb="md" />
        <Skeleton h={320} radius="lg" />
      </Box>
    );
  }
  if (!data) {
    return (
      <Paper withBorder radius="lg">
        <ErrorState
          message={getErrorMessage(error)}
          onRetry={() => refetch()}
        />
      </Paper>
    );
  }

  const { days, sections, refunds } = data;
  const sold = sum(sections, (section) => section.sold);
  const seats = sum(sections, (section) => section.seats);
  const bestDay = Math.max(...days.map((day) => day.revenue));
  const stats = [
    { label: 'Revenue', value: formatBdt(sum(days, (day) => day.revenue)) },
    { label: 'Bookings', value: sum(days, (day) => day.bookings) },
    { label: 'Seats sold', value: `${sold} of ${seats}` },
    { label: 'Refunds paid', value: formatBdt(refunds) },
  ];

  return (
    <Box style={{ fontVariantNumeric: 'tabular-nums' }}>
      <Paper withBorder radius="lg" p="lg" mb="md">
        <SimpleGrid cols={{ base: 2, md: 4 }}>
          {stats.map(({ label, value }) => (
            <Box key={label}>
              <Text size="sm" c="dimmed">
                {label}
              </Text>
              <Text fz={{ base: 18, sm: 24 }} fw={600}>
                {value}
              </Text>
            </Box>
          ))}
        </SimpleGrid>
      </Paper>
      <Grid gap="md">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <ReportCard
            title="Sales per day"
            rightSection={
              <Text size="sm" c="dimmed">
                Dhaka time
              </Text>
            }
          >
            <CustomTable
              headers={getDayHeaders(bestDay)}
              rows={days}
              maxTableHeight={380}
            />
          </ReportCard>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <ReportCard
            title="Occupancy per section"
            rightSection={
              <Text size="sm" c="dimmed">
                Seats sold
              </Text>
            }
          >
            <CustomTable
              headers={SECTION_HEADERS}
              rows={sections}
              emptyTitle="This event has no sections"
            />
          </ReportCard>
        </Grid.Col>
      </Grid>
    </Box>
  );
};

const getDayHeaders = (bestDay: number): TableHeader<DaySales>[] => [
  { label: 'Day', render: ({ date }) => dayjs(date).format('D MMM') },
  { label: 'Bookings', align: 'right', render: ({ bookings }) => bookings },
  {
    label: 'Revenue',
    align: 'right',
    render: ({ revenue }) => formatBdt(revenue),
  },
  {
    label: 'Share of best day',
    visibleFrom: 'sm',
    render: ({ revenue }) => (
      <Progress value={(100 * revenue) / (bestDay || 1)} aria-hidden />
    ),
  },
];

const SECTION_HEADERS: TableHeader<SectionSales>[] = [
  { label: 'Section', render: ({ name }) => name },
  {
    label: 'Sold',
    align: 'right',
    render: ({ sold, seats }) => `${sold} of ${seats}`,
  },
  {
    label: 'Occupancy',
    align: 'right',
    render: ({ sold, seats }) => `${((100 * sold) / seats).toFixed(2)}%`,
  },
  {
    label: 'Share of seats',
    visibleFrom: 'sm',
    render: ({ sold, seats }) => (
      <Progress value={(100 * sold) / seats} aria-hidden />
    ),
  },
];
