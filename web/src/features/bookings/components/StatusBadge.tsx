import { Badge } from '@mantine/core';
import {
  IconCheck,
  IconClock,
  IconReceiptRefund,
  IconX,
  type TablerIcon,
} from '@tabler/icons-react';
import type { BookingStatus } from '../types';

const STATUSES: Record<
  BookingStatus,
  { label: string; Icon: TablerIcon; c: string; bg: string }
> = {
  PAID: {
    label: 'Paid',
    Icon: IconCheck,
    c: 'green.9',
    bg: 'green.0',
  },
  HELD: {
    label: 'On hold',
    Icon: IconClock,
    c: 'var(--app-held)',
    bg: 'var(--app-held-bg)',
  },
  REFUND_DUE: {
    label: 'Refund due',
    Icon: IconReceiptRefund,
    c: 'var(--app-held)',
    bg: 'var(--app-held-bg)',
  },
  EXPIRED: { label: 'Expired', Icon: IconX, c: 'dimmed', bg: 'var(--app-off)' },
  CANCELLED: {
    label: 'Cancelled',
    Icon: IconX,
    c: 'dimmed',
    bg: 'var(--app-off)',
  },
};

export const StatusBadge = ({ status }: { status: BookingStatus }) => {
  const { label, Icon, c, bg } = STATUSES[status];

  return (
    <Badge size="lg" c={c} bg={bg} fw={500} leftSection={<Icon size={14} />}>
      {label}
    </Badge>
  );
};
