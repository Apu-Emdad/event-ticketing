import { Alert, Box, Group, Modal, Text } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { Receipt } from '@/features/bookings/components/Receipt';
import { SeatsTable } from '@/features/bookings/components/SeatsTable';
import { StatusBadge } from '@/features/bookings/components/StatusBadge';
import type { Booking } from '@/features/bookings/types';
import { formatEventTime } from '@/shared/utils/format';

interface Props {
  booking: Booking;
  onClose: () => void;
}

export const BookingModal = ({ booking, onClose }: Props) => {
  const { uid, status, userInfo, heldAt } = booking;

  return (
    <Modal
      opened
      onClose={onClose}
      size="lg"
      centered
      title={
        <Group gap="sm">
          <Text fw={600}>Booking {uid}</Text>
          <StatusBadge status={status} />
        </Group>
      }
      closeButtonProps={{ 'aria-label': 'Close' }}
    >
      <Box style={{ fontVariantNumeric: 'tabular-nums' }}>
        <Text c="dimmed" mb="sm" style={{ overflowWrap: 'anywhere' }}>
          {userInfo.email}, {formatEventTime(heldAt)} (Dhaka)
        </Text>
        {status === 'AMOUNT_MISMATCH' && (
          <Alert color="red" icon={<IconAlertTriangle />} mb="sm">
            The paid amount was not the same as the price, so the booking was
            not confirmed.
          </Alert>
        )}
        <SeatsTable
          booking={booking}
          refundLabel="Refunded"
          getRefund={(seat) => seat.refund ?? 0}
        />
        <Box maw={320} ml="auto" mt="md">
          <Receipt booking={booking} />
        </Box>
      </Box>
    </Modal>
  );
};
