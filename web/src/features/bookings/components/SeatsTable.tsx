import { Table } from '@mantine/core';
import { formatBdt } from '@/shared/utils/format';
import { sum } from '@/shared/utils/sum';
import type { Booking, BookingSeat } from '../types';
import { SeatRow } from './SeatRow';

interface Props {
  booking: Booking;
  refundLabel: string;
  getRefund: (seat: BookingSeat) => number;
  canSelect?: boolean;
}

export const SeatsTable = ({
  booking,
  refundLabel,
  getRefund,
  canSelect = false,
}: Props) => {
  const { seats, status } = booking;
  const isPaid = status === 'PAID';
  const hasRefund = isPaid || status === 'CANCELLED';
  const priceLabel = booking.paidAt ? 'Price paid' : 'Price to pay';

  return (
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
            {hasRefund && <Table.Th ta="right">{refundLabel}</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody style={{ whiteSpace: 'nowrap' }}>
          {seats.map((seat) => (
            <SeatRow
              key={seat.uid}
              seat={seat}
              refund={hasRefund ? getRefund(seat) : null}
              priceLabel={priceLabel}
              isPaid={isPaid}
              canSelect={canSelect}
            />
          ))}
        </Table.Tbody>
        <Table.Tfoot style={{ whiteSpace: 'nowrap' }}>
          <Table.Tr>
            <Table.Th>Total</Table.Th>
            <Table.Th visibleFrom="sm" />
            <Table.Th ta="right">
              {formatBdt(sum(seats, (seat) => seat.net))}
            </Table.Th>
            {hasRefund && (
              <Table.Th ta="right">{formatBdt(sum(seats, getRefund))}</Table.Th>
            )}
          </Table.Tr>
        </Table.Tfoot>
      </Table>
    </Table.ScrollContainer>
  );
};
