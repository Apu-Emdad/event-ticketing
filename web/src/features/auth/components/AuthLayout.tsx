import { Paper, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { Logo } from '@/shared/components/ui/Logo';

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export const AuthLayout = ({ title, subtitle, children }: Props) => {
  return (
    <Stack
      component="main"
      align="center"
      justify="center"
      gap="lg"
      mih="100dvh"
      px="md"
      py="xl"
    >
      <Logo />
      <Paper
        withBorder
        radius="lg"
        p={{ base: 'lg', xs: 'xl' }}
        w="100%"
        maw={420}
      >
        <Title order={1} fz={24}>
          {title}
        </Title>
        <Text c="dimmed" mb="lg">
          {subtitle}
        </Text>
        {children}
      </Paper>
    </Stack>
  );
};
