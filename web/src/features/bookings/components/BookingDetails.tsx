import { Alert, Box, Button, Checkbox, Grid, Table, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconCheck } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useState } from 'react';
import { generatePath, Link } from 'react-router';
import { ROUTES } from '@/shared/constants/routes';
import { formatBdt, formatEventTime } from '@/shared/utils/format';
import { useCancelSeats } from '../hooks/useBookings';
import type { Booking, BookingSeat } from '../types';
import { seatLabel } from '../utils';
import { CancelModal } from './CancelModal';
import { PriceLines } from './PriceLines';
import { SeatRow } from './SeatRow';

const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

export const BookingDetails = ({ booking }: { booking: Booking }) => {
  const { eventInfo, seats, refundBps } = booking;
  const [selected, setSelected] = useState<string[]>([]);
  const [isModalOpen, modal] = useDisclosure();
  const cancel = useCancelSeats();

  const isPaid = booking.status === 'PAID';
  const hasRefund = isPaid || booking.status === 'CANCELLED';
  const getRefund = (seat: BookingSeat) =>
    seat.refund ?? Math.round((seat.net * refundBps) / 10_000);
  const picked = seats.filter((seat) => selected.includes(seat.uid));
  const refund = sum(picked.map(getRefund));
  const paid = sum(seats.map((seat) => seat.net));
  const rounding = booking.payable - paid - booking.serviceFee - booking.vat;
  const cancelled =
    cancel.data?.seats.filter((seat) =>
      cancel.variables.seatUids.includes(seat.uid),
    ) ?? [];
  const priceLabel = booking.paidAt ? 'Price paid' : 'Your price';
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
        <Table.ScrollContainer
          minWidth={0}
          maxHeight="65vh"
          scrollAreaProps={{ offsetScrollbars: false }}
        >
          <Table
            stickyHeader
            verticalSpacing="sm"
            horizontalSpacing={6}
            highlightOnHover
          >
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Seat</Table.Th>
                <Table.Th visibleFrom="sm">Ticket</Table.Th>
                <Table.Th ta="right">{priceLabel}</Table.Th>
                {hasRefund && (
                  <Table.Th ta="right">
                    {isPaid ? `Refund now (${refundBps / 100}%)` : 'Refund'}
                  </Table.Th>
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody style={{ whiteSpace: 'nowrap' }}>
              {seats.map((seat) => (
                <SeatRow
                  key={seat.uid}
                  seat={seat}
                  refund={getRefund(seat)}
                  priceLabel={priceLabel}
                  isPaid={isPaid}
                  hasRefund={hasRefund}
                />
              ))}
            </Table.Tbody>
            <Table.Tfoot style={{ whiteSpace: 'nowrap' }}>
              <Table.Tr>
                <Table.Th>Total</Table.Th>
                <Table.Th visibleFrom="sm" />
                <Table.Th ta="right">{formatBdt(paid)}</Table.Th>
                {hasRefund && (
                  <Table.Th ta="right">
                    {formatBdt(sum(seats.map(getRefund)))}
                  </Table.Th>
                )}
              </Table.Tr>
            </Table.Tfoot>
          </Table>
        </Table.ScrollContainer>
      </Checkbox.Group>

      <Grid gap="lg" mt="md">
        <Grid.Col span={{ base: 12, sm: 6 }}>
          <Box role="status">
            {cancel.isSuccess && (
              <Alert color="green" icon={<IconCheck />} mb="sm">
                {cancelled.map(seatLabel).join(', ')} cancelled. You get back{' '}
                {formatBdt(sum(cancelled.map(getRefund)))}.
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
          <PriceLines
            lines={[
              { label: 'Seats', value: formatBdt(paid) },
              { label: 'Service fee', value: formatBdt(booking.serviceFee) },
              { label: 'VAT', value: formatBdt(booking.vat) },
              { label: 'Rounding', value: formatBdt(rounding) },
              {
                label: 'Payable',
                value: formatBdt(booking.payable),
                isTotal: true,
              },
            ]}
          />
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
