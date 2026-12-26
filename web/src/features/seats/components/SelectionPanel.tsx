import {
  Alert,
  Box,
  Button,
  Divider,
  Group,
  Paper,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { formatBdt } from '@/shared/utils/format';

export interface PickedSeat {
  uid: string;
  label: string;
  price: number;
}

interface Props {
  seats: PickedSeat[];
  maxSeats: number;
  couponCode: string;
  onCouponChange: (couponCode: string) => void;
  messages: string[];
  isHolding: boolean;
  onHold: () => void;
}

export const SelectionPanel = ({
  seats,
  maxSeats,
  couponCode,
  onCouponChange,
  messages,
  isHolding,
  onHold,
}: Props) => {
  const total = seats.reduce((sum, seat) => sum + seat.price, 0);

  return (
    <Paper
      component="aside"
      withBorder
      bdrs={{ base: '14px 14px 0 0', md: 'lg' }}
      pos={{ base: 'fixed', md: 'sticky' }}
      top={{ base: 'auto', md: 16 }}
      bottom={{ base: 0, md: 'auto' }}
      left={{ base: 0, md: 'auto' }}
      right={{ base: 0, md: 'auto' }}
      style={{ zIndex: 5, fontVariantNumeric: 'tabular-nums' }}
      aria-label="Your seats"
    >
      <Group justify="space-between" px="md" py={{ base: 10, md: 'md' }}>
        <Title order={2} size="md">
          Your seats
        </Title>
        <Text c="dimmed" aria-live="polite">
          {seats.length} of {maxSeats}
        </Text>
      </Group>
      <Divider visibleFrom="md" />
      <Box px="md" pb="md" pt={{ base: 0, md: 'xs' }}>
        <Box visibleFrom="md" mb="sm">
          {seats.length === 0 ? (
            <Text c="dimmed" py="xs">
              No seats picked yet
            </Text>
          ) : (
            <Table fz="md" horizontalSpacing={0} verticalSpacing="xs">
              <Table.Tbody>
                {seats.map((seat) => (
                  <Table.Tr key={seat.uid}>
                    <Table.Td>{seat.label}</Table.Td>
                    <Table.Td c="dimmed" ta="right">
                      {formatBdt(seat.price)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
          <Divider />
        </Box>
        <Group justify="space-between" mb="sm">
          <Text c="dimmed">Before discounts</Text>
          <Text fz={20} fw={600}>
            {formatBdt(total)}
          </Text>
        </Group>
        <TextInput
          aria-label="Coupon code"
          placeholder="Coupon code (optional)"
          maxLength={50}
          disabled={isHolding}
          value={couponCode}
          onChange={(event) => onCouponChange(event.currentTarget.value)}
          mb="sm"
        />
        <Box role="alert">
          {messages.map((message) => (
            <Alert
              key={message}
              role="none"
              color="red"
              icon={<IconAlertCircle />}
              p="xs"
              mb="sm"
            >
              {message}
            </Alert>
          ))}
        </Box>
        <Button
          size="md"
          fullWidth
          disabled={seats.length === 0}
          loading={isHolding}
          onClick={onHold}
        >
          Hold seats
        </Button>
      </Box>
    </Paper>
  );
};
