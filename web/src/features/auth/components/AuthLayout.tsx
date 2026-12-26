import { Paper, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { Logo } from '@/shared/components/ui/Logo';
import classes from './AuthLayout.module.css';

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export const AuthLayout = ({ title, subtitle, children }: Props) => {
  return (
    <main className={classes.root}>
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
    </main>
  );
};
