import { Divider, Group, Stack, Text } from '@mantine/core';
import type { Booking } from '@/features/bookings/types';
import { formatBdt } from '@/shared/utils/format';

const minus = (amount: number) =>
  amount > 0 ? `−${formatBdt(amount)}` : formatBdt(0);

export const PriceBreakdown = ({ booking }: { booking: Booking }) => {
  const { couponCode, appliedDiscount } = booking;
  const discountLabel = {
    NONE: 'Discount',
    GROUP: 'Group discount',
    COUPON: `Coupon ${couponCode}`,
  }[appliedDiscount];

  const lines = [
    { label: 'Gross', value: formatBdt(booking.gross) },
    { label: 'Early bird', value: minus(booking.earlyBird) },
    { label: discountLabel, value: minus(booking.discount) },
    { label: 'Service fee', value: formatBdt(booking.serviceFee) },
    { label: 'VAT', value: formatBdt(booking.vat) },
  ];

  return (
    <Stack gap="xs" style={{ fontVariantNumeric: 'tabular-nums' }}>
      {lines.map(({ label, value }) => (
        <Group key={label} justify="space-between">
          <Text c="dimmed">{label}</Text>
          <Text>{value}</Text>
        </Group>
      ))}
      {couponCode && appliedDiscount !== 'COUPON' && (
        <Text size="sm" c="dimmed">
          {appliedDiscount === 'GROUP'
            ? `Coupon ${couponCode} was not used. The group discount applies instead.`
            : `Coupon ${couponCode} does not work for this booking.`}
        </Text>
      )}
      <Divider />
      <Group justify="space-between" align="baseline">
        <Text fw={600}>Payable</Text>
        <Text fz={22} fw={600}>
          {formatBdt(booking.payable)}
        </Text>
      </Group>
      <Text size="sm" c="dimmed">
        Rounded to a whole BDT. The price was fixed when you held the seats.
      </Text>
    </Stack>
  );
};
