import { Group, Paper, Title } from '@mantine/core';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  rightSection: ReactNode;
  children: ReactNode;
}

export const ReportCard = ({ title, rightSection, children }: Props) => {
  return (
    <Paper withBorder radius="lg" h="100%" style={{ overflow: 'hidden' }}>
      <Group justify="space-between" px="sm" py="md">
        <Title order={2} size="md">
          {title}
        </Title>
        {rightSection}
      </Group>
      {children}
    </Paper>
  );
};
