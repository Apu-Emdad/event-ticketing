import { Alert, Box, Button, Checkbox, Grid, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconCheck } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useState } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '@/shared/constants/routes';
import { formatBdt, formatEventTime } from '@/shared/utils/format';
import { sum } from '@/shared/utils/sum';
import { useCancelSeats } from '../hooks/useBookings';
import type { Booking, BookingSeat } from '../types';
import { seatLabel } from '../utils';
import { CancelModal } from './CancelModal';
import { Receipt } from './Receipt';
import { SeatsTable } from './SeatsTable';

export const BookingDetails = ({ booking }: { booking: Booking }) => {
  const { eventInfo, seats, refundBps } = booking;
  const [selected, setSelected] = useState<string[]>([]);
  const [isModalOpen, modal] = useDisclosure();
  const cancel = useCancelSeats();

  const isPaid = booking.status === 'PAID';
  const getRefund = (seat: BookingSeat) =>
    seat.refund ?? Math.round((seat.net * refundBps) / 10_000);
  const picked = seats.filter((seat) => selected.includes(seat.uid));
  const refund = sum(picked, getRefund);
  const cancelled =
    cancel.data?.seats.filter((seat) =>
      cancel.variables.seatUids.includes(seat.uid),
    ) ?? [];
  const refundLabel = isPaid ? `Refund now (${refundBps / 100}%)` : 'Refund';
  const isLate = isPaid && dayjs(booking.paidAt).isAfter(booking.expiresAt);

  const handleConfirm = () =>
    cancel.mutate(
      { bookingUid: booking.uid, seatUids: selected },
      {
        onSuccess: () => {
          setSelected([]);
          modal.close();
        },
      },
    );

  return (
    <Box style={{ fontVariantNumeric: 'tabular-nums' }}>
      <Text c="dimmed" mb="sm">
        {eventInfo.name}, {formatEventTime(eventInfo.startsAt)} (Dhaka)
      </Text>
      {isLate && (
        <Alert color="green" icon={<IconCheck />} mb="sm">
          Your payment arrived after the hold ended, but your seats were still
          free. Your booking is confirmed.
        </Alert>
      )}
      {booking.status === 'HELD' && (
        <Button
          component={Link}
          to={generatePath(ROUTES.checkout, { bookingUid: booking.uid })}
          mb="sm"
        >
          Go to checkout
        </Button>
      )}
      {booking.status === 'REFUND_DUE' && (
        <Text mb="sm">
          Your payment came after the hold ended, and someone else bought the
          seats. Your {formatBdt(booking.payable)} is marked for refund.
        </Text>
      )}

      <Checkbox.Group
        value={selected}
        onChange={(uids) => {
          cancel.reset();
          setSelected(uids);
        }}
      >
        <SeatsTable
          booking={booking}
          refundLabel={refundLabel}
          getRefund={getRefund}
          canSelect={isPaid}
        />
      </Checkbox.Group>

      <Grid gap="lg" mt="md">
        <Grid.Col span={{ base: 12, sm: 6 }}>
          <Box role="status">
            {cancel.isSuccess && (
              <Alert color="green" icon={<IconCheck />} mb="sm">
                {cancelled.map(seatLabel).join(', ')} cancelled. You get back{' '}
                {formatBdt(sum(cancelled, getRefund))}.
              </Alert>
            )}
          </Box>
          {isPaid && (
            <>
              <Text size="sm" c="dimmed" mb="xs">
                Select the seats you want to cancel. The service fee and VAT are
                not refunded.
              </Text>
              <Button
                variant="default"
                disabled={picked.length === 0}
                onClick={modal.open}
              >
                {picked.length === 0
                  ? 'Cancel selected seats'
                  : `Cancel ${picked.length} ${picked.length === 1 ? 'seat' : 'seats'}, get ${formatBdt(refund)}`}
              </Button>
            </>
          )}
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6 }}>
          <Receipt booking={booking} />
        </Grid.Col>
      </Grid>

      <CancelModal
        opened={isModalOpen}
        labels={picked.map(seatLabel)}
        refund={refund}
        isPending={cancel.isPending}
        error={cancel.error}
        onClose={modal.close}
        onConfirm={handleConfirm}
      />
    </Box>
  );
};
