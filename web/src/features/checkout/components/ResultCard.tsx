import { Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { type ReactNode, useEffect, useRef } from 'react';

interface Props {
  icon: ReactNode;
  color: string;
  title: string;
  description: string;
  action: ReactNode;
}

export const ResultCard = ({
  icon,
  color,
  title,
  description,
  action,
}: Props) => {
  const ref = useRef<HTMLHeadingElement>(null);
  // screen readers read the result right away
  useEffect(() => ref.current?.focus(), []);

  return (
    <Paper withBorder radius="lg" px="lg" py={48}>
      <Stack align="center" gap="sm" ta="center">
        <ThemeIcon variant="light" color={color} size={56} radius="xl">
          {icon}
        </ThemeIcon>
        <Title
          ref={ref}
          order={2}
          fz={22}
          tabIndex={-1}
          style={{ outline: 'none' }}
        >
          {title}
        </Title>
        <Text c="dimmed" maw={460} mb="xs">
          {description}
        </Text>
        {action}
      </Stack>
    </Paper>
  );
};
