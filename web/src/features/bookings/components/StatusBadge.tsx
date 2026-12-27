import { Badge } from '@mantine/core';
import {
  IconCheck,
  IconClock,
  IconReceiptRefund,
  IconX,
  type TablerIcon,
} from '@tabler/icons-react';
import type { BookingStatus } from '../types';
import { STATUS_LABELS } from '../utils';

const STATUSES: Record<
  BookingStatus,
  { Icon: TablerIcon; c: string; bg: string }
> = {
  PAID: {
    Icon: IconCheck,
    c: 'green.9',
    bg: 'green.0',
  },
  HELD: {
    Icon: IconClock,
    c: 'var(--app-held)',
    bg: 'var(--app-held-bg)',
  },
  REFUND_DUE: {
    Icon: IconReceiptRefund,
    c: 'var(--app-held)',
    bg: 'var(--app-held-bg)',
  },
  EXPIRED: { Icon: IconX, c: 'dimmed', bg: 'var(--app-off)' },
  CANCELLED: {
    Icon: IconX,
    c: 'dimmed',
    bg: 'var(--app-off)',
  },
};

interface Props {
  status: BookingStatus;
}

export const StatusBadge = ({ status }: Props) => {
  const { Icon, c, bg } = STATUSES[status];

  return (
    <Badge
      size="lg"
      miw="max-content"
      c={c}
      bg={bg}
      fw={500}
      leftSection={<Icon size={14} />}
    >
      {STATUS_LABELS[status]}
    </Badge>
  );
};
