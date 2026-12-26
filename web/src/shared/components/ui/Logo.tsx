import { Group, Text } from '@mantine/core';
import { IconTicket } from '@tabler/icons-react';

export const Logo = () => {
  return (
    <Group gap={8} wrap="nowrap">
      <IconTicket size={22} color="var(--app-accent)" aria-hidden />
      <Text fw={700} fz={16}>
        Tickets
      </Text>
    </Group>
  );
};
