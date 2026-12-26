import { Box, Group, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  rightSection?: ReactNode;
}

export const PageTop = ({ title, description, rightSection }: Props) => {
  return (
    <Group justify="space-between" align="flex-end" mb="lg">
      <Box>
        <Title order={1} fz={28} lh={1.2}>
          {title}
        </Title>
        {description && <Text c="dimmed">{description}</Text>}
      </Box>
      {rightSection}
    </Group>
  );
};
