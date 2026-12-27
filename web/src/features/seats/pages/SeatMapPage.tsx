import { Alert, Box, Grid, Paper, Skeleton } from '@mantine/core';
import { nanoid } from '@reduxjs/toolkit';
import { IconPlugConnectedX } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { generatePath, useNavigate } from 'react-router';
import { getErrorMessage } from '@/shared/api/interceptor';
import type { Result } from '@/shared/api/types';
import { ConfirmModal } from '@/shared/components/ui/ConfirmModal';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { ROUTES } from '@/shared/constants/routes';
import { seatsApi } from '../api/seatsApi';
import { EventHero } from '../components/EventHero';
import { SeatGrid } from '../components/SeatGrid';
import { SelectionPanel } from '../components/SelectionPanel';
import { useEvents, useSeatMap } from '../hooks/useSeatMap';
import type { Seat, SeatMap, Violation } from '../types';

export const SeatMapPage = () => {
  const { data: events, isPending, refetch } = useEvents();

  if (isPending) return <SeatsLoader />;
  // the API sends the next event first
  if (events?.length) return <EventSeats eventUid={events[0].uid} />;
  return (
    <Paper withBorder radius="lg">
      {events ? (
        <EmptyState title="No events are on sale" />
      ) : (
        <ErrorState
          message="We could not load the event."
          onRetry={() => refetch()}
        />
      )}
    </Paper>
  );
};

const SeatsLoader = () => {
  return (
    <Box role="status" aria-label="Loading seats">
      <Skeleton h={150} radius="lg" mb="md" />
      <Skeleton h={420} radius="lg" />
    </Box>
  );
};

const EventSeats = ({ eventUid }: { eventUid: string }) => {
  const { data, isPending, refetch, online } = useSeatMap(eventUid);

  if (isPending) return <SeatsLoader />;
  if (!data) {
    return (
      <Paper withBorder radius="lg">
        <ErrorState
          message="We could not load the seats."
          onRetry={() => refetch()}
        />
      </Paper>
    );
  }

  const hasSeats = data.sections.some((s) => s.rows.some((r) => r.seats[0]));

  return (
    <>
      <EventHero event={data.eventInfo} />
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
  const { eventInfo, sections } = seatMap;
  // the key changes with the selection, so a retry of the same one is one hold
  const [selection, setSelection] = useState({
    seatUids: [] as string[],
    couponCode: '',
    idempotencyKey: nanoid(),
  });
  const [isOverLimit, setIsOverLimit] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const hold = useMutation({
    mutationFn: seatsApi.hold,
    onSuccess: ({ uid }) =>
      navigate(generatePath(ROUTES.checkout, { bookingUid: uid })),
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
    if (!isSelected && seatUids.length >= eventInfo.maxSeatsPerBooking) {
      setIsOverLimit(true);
      return;
    }
    setIsOverLimit(false);
    hold.reset();
    setSelection({
      ...selection,
      seatUids: isSelected
        ? seatUids.filter((uid) => uid !== seat.uid)
        : [...seatUids, seat.uid],
      idempotencyKey: nanoid(),
    });
  };

  return (
    <>
      <Grid gap="lg" pb={{ base: 300, md: 0 }}>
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
            couponCode={selection.couponCode}
            onCouponChange={(couponCode) => {
              hold.reset();
              setSelection({
                ...selection,
                couponCode,
                idempotencyKey: nanoid(),
              });
            }}
            maxSeats={eventInfo.maxSeatsPerBooking}
            messages={[
              ...(taken.length > 0
                ? [
                    `${taken.map((seat) => seat.label).join(', ')} was just taken by someone else.${seats.length > 0 ? ' Your other seats are still selected.' : ''}`,
                  ]
                : []),
              ...(isOverLimit
                ? [
                    `You can pick at most ${eventInfo.maxSeatsPerBooking} seats.`,
                  ]
                : []),
              ...getHoldMessages(hold.error),
            ]}
            isHolding={isOwnHold}
            onHold={() => setIsConfirming(true)}
          />
        </Grid.Col>
      </Grid>
      <ConfirmModal
        opened={isConfirming}
        title={`Hold ${seats.map((seat) => seat.label).join(', ')}?`}
        message="These seats are kept for you while you pay. Nobody else can take them until your time ends."
        confirmLabel="Hold seats"
        onClose={() => setIsConfirming(false)}
        onConfirm={() =>
          hold.mutate({
            eventUid: eventInfo.uid,
            seatUids,
            couponCode: selection.couponCode.trim(),
            idempotencyKey: selection.idempotencyKey,
          })
        }
      />
    </>
  );
};

const getHoldMessages = (error: Error | null): string[] => {
  if (!error) return [];
  const violations =
    isAxiosError<Result<Violation[] | undefined>>(error) &&
    error.response?.data.data;
  if (!violations) return [getErrorMessage(error)];
  return violations.map(
    ({ message, seats }) =>
      `${message}: ${seats.map((seat) => seat.label).join(', ')}`,
  );
};
