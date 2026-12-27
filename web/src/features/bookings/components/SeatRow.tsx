import {
  Box,
  Checkbox,
  Group,
  Table,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react';
import { formatBdt, formatMinus } from '@/shared/utils/format';
import type { BookingSeat } from '../types';
import { seatLabel } from '../utils';
import { PriceLines } from './PriceLines';

interface Props {
  seat: BookingSeat;
  refund: number | null;
  priceLabel: string;
  isPaid: boolean;
  canSelect: boolean;
}

export const SeatRow = ({
  seat,
  refund,
  priceLabel,
  isPaid,
  canSelect,
}: Props) => {
  const [isOpen, { toggle }] = useDisclosure();
  const label = seatLabel(seat);
  const isCancelled = !!seat.cancelledAt;
  const noTicket = isPaid ? 'Being prepared' : 'None';
  const ticket = isCancelled ? 'Cancelled' : (seat.ticketInfo?.uid ?? noTicket);
  const Chevron = isOpen ? IconChevronDown : IconChevronRight;

  return (
    <>
      <Table.Tr onClick={toggle} style={{ cursor: 'pointer' }}>
        <Table.Td>
          <Group gap="xs" wrap="nowrap">
            {canSelect && (
              <Box onClick={(event) => event.stopPropagation()}>
                <Checkbox
                  aria-label={`Select ${label} to cancel`}
                  value={seat.uid}
                  disabled={isCancelled}
                />
              </Box>
            )}
            <UnstyledButton aria-expanded={isOpen} fz="sm" fw={500}>
              <Group gap={4} wrap="nowrap">
                <Chevron size={16} aria-hidden />
                {label}
              </Group>
            </UnstyledButton>
          </Group>
        </Table.Td>
        <Table.Td visibleFrom="sm" c="dimmed">
          {ticket}
        </Table.Td>
        <Table.Td ta="right">{formatBdt(seat.net)}</Table.Td>
        {refund !== null && (
          <Table.Td ta="right">
            {isCancelled && (
              <Text span size="xs" c="dimmed" display="block">
                Refunded
              </Text>
            )}
            {formatBdt(refund)}
          </Table.Td>
        )}
      </Table.Tr>
      {isOpen && (
        <Table.Tr bg="var(--app-soft)">
          <Table.Td colSpan={4}>
            <Box maw={420}>
              <PriceLines
                lines={[
                  { label: 'Section', value: seat.seatInfo.sectionInfo.name },
                  {
                    label: 'Ticket',
                    value: ticket,
                  },
                  { label: 'Price', value: formatBdt(seat.price) },
                  { label: 'Early bird', value: formatMinus(seat.earlyBird) },
                  {
                    label: 'Discount share',
                    value: formatMinus(seat.price - seat.earlyBird - seat.net),
                  },
                  {
                    label: priceLabel,
                    value: formatBdt(seat.net),
                    isTotal: true,
                  },
                ]}
              />
            </Box>
          </Table.Td>
        </Table.Tr>
      )}
    </>
  );
};
