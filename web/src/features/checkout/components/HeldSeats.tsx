import { Divider, Group, Paper, Table, Text, Title } from '@mantine/core';
import type { BookingSeat } from '@/features/bookings/types';
import { formatBdt } from '@/shared/utils/format';

export const HeldSeats = ({ seats }: { seats: BookingSeat[] }) => {
  return (
    <Paper withBorder radius="lg">
      <Group justify="space-between" px="lg" py="md">
        <Title order={2} size="md">
          Your seats
        </Title>
        <Text c="dimmed">
          {seats.length} {seats.length === 1 ? 'seat' : 'seats'}
        </Text>
      </Group>
      <Divider />
      <Table
        fz="md"
        horizontalSpacing="lg"
        verticalSpacing="xs"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <Table.Tbody>
          {seats.map(({ uid, price, seatInfo }) => (
            <Table.Tr key={uid}>
              <Table.Td fw={500}>
                {seatInfo.row}-{seatInfo.number}
              </Table.Td>
              <Table.Td c="dimmed">{seatInfo.sectionInfo.name}</Table.Td>
              <Table.Td ta="right">{formatBdt(price)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Paper>
  );
};
