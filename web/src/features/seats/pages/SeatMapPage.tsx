import { Alert, Box, Grid, Paper, Skeleton } from '@mantine/core';
import { nanoid } from '@reduxjs/toolkit';
import { IconPlugConnectedX } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { ROUTES } from '@/shared/constants/routes';
import { seatsApi } from '../api/seatsApi';
import { EventHero } from '../components/EventHero';
import { SeatGrid } from '../components/SeatGrid';
import { SelectionPanel } from '../components/SelectionPanel';
import { useSeatMap } from '../hooks/useSeatMap';
import { HoldError, type Seat, type SeatMap } from '../types';

export const SeatMapPage = () => {
  const { data, isPending, isError, refetch, online } = useSeatMap();

  if (isPending) {
    return (
      <Box role="status" aria-label="Loading seats">
        <Skeleton h={150} radius="lg" mb="md" />
        <Skeleton h={420} radius="lg" />
      </Box>
    );
  }
  if (isError && !data) {
    return (
      <Paper withBorder radius="lg">
        <ErrorState
          message="We could not load the seats."
          onRetry={() => void refetch()}
        />
      </Paper>
    );
  }

  const hasSeats = data.sections.some((s) => s.rows.some((r) => r.seats[0]));

  return (
    <>
      <EventHero event={data.event} />
      {!online && (
        <Alert
          role="status"
          color="var(--app-held)"
          bg="var(--app-held-bg)"
          pos="sticky"
          top={8}
          mb="md"
          style={{ zIndex: 4 }}
          icon={<IconPlugConnectedX />}
        >
          Connection lost. Reconnecting… Seats may be out of date.
        </Alert>
      )}
      {hasSeats ? (
        <SeatPicker seatMap={data} />
      ) : (
        <Paper withBorder radius="lg">
          <EmptyState title="No seats are on sale for this event" />
        </Paper>
      )}
    </>
  );
};

const SeatPicker = ({ seatMap }: { seatMap: SeatMap }) => {
  const navigate = useNavigate();
  const { event, sections } = seatMap;
  // the key changes with the seats, so a retry of the same seats is one hold
  const [selection, setSelection] = useState({
    seatUids: [] as string[],
    idempotencyKey: nanoid(),
  });
  const [isOverLimit, setIsOverLimit] = useState(false);

  const hold = useMutation({
    mutationFn: seatsApi.hold,
    onSuccess: () => navigate(ROUTES.checkout),
  });

  const picked = sections.flatMap((section) =>
    section.rows.flatMap((row) =>
      row.seats
        .filter((seat) => selection.seatUids.includes(seat.uid))
        .map((seat) => ({
          uid: seat.uid,
          label: `${row.name}-${seat.number}`,
          price: section.price,
          status: seat.status,
        })),
    ),
  );
  const seats = picked.filter((seat) => seat.status === 'FREE');
  const seatUids = seats.map((seat) => seat.uid);
  // during a hold, these seats become held by this customer
  const isOwnHold = hold.isPending || hold.isSuccess;
  const taken = picked.filter((seat) => seat.status !== 'FREE' && !isOwnHold);

  const handleToggle = (seat: Seat) => {
    if (seat.status !== 'FREE' || isOwnHold) return;
    const isSelected = seatUids.includes(seat.uid);
    if (!isSelected && seatUids.length >= event.maxSeatsPerBooking) {
      setIsOverLimit(true);
      return;
    }
    setIsOverLimit(false);
    hold.reset();
    setSelection({
      seatUids: isSelected
        ? seatUids.filter((uid) => uid !== seat.uid)
        : [...seatUids, seat.uid],
      idempotencyKey: nanoid(),
    });
  };

  return (
    <Grid gap="lg" pb={{ base: 240, md: 0 }}>
      <Grid.Col span={{ base: 12, md: 8 }}>
        <SeatGrid
          sections={sections}
          selected={isOwnHold ? selection.seatUids : seatUids}
          onToggle={handleToggle}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 4 }}>
        <SelectionPanel
          seats={isOwnHold ? picked : seats}
          maxSeats={event.maxSeatsPerBooking}
          messages={[
            ...(taken.length > 0
              ? [
                  `${taken.map((seat) => seat.label).join(', ')} was just taken by someone else.${seats.length > 0 ? ' Your other seats are still selected.' : ''}`,
                ]
              : []),
            ...(isOverLimit
              ? [`You can pick at most ${event.maxSeatsPerBooking} seats.`]
              : []),
            ...getHoldMessages(hold.error),
          ]}
          isHolding={isOwnHold}
          onHold={() =>
            hold.mutate({
              eventUid: event.uid,
              seatUids,
              idempotencyKey: selection.idempotencyKey,
            })
          }
        />
      </Grid.Col>
    </Grid>
  );
};

const getHoldMessages = (error: Error | null): string[] => {
  if (!error) return [];
  if (error instanceof HoldError) {
    return error.violations.map((violation) => violation.message);
  }
  return ['We could not hold your seats. Please try again.'];
};
