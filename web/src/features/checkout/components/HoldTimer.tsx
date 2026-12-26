import { Group, Paper, Progress, Text } from '@mantine/core';

interface Props {
  secondsLeft: number;
  totalSeconds: number;
}

export const HoldTimer = ({ secondsLeft, totalSeconds }: Props) => {
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const isLow = secondsLeft <= 60;

  return (
    <Paper withBorder radius="lg" p="lg">
      <Group align="baseline" gap="xs" mb="sm">
        <Text
          role="timer"
          fz={32}
          fw={600}
          lh={1.2}
          c={isLow ? 'red.9' : 'var(--mantine-color-text)'}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {minutes}:{seconds}
        </Text>
        <Text c="dimmed" aria-live="polite">
          {isLow ? 'less than 1 minute left to pay' : 'left to pay'}
        </Text>
      </Group>
      <Progress
        value={(secondsLeft / totalSeconds) * 100}
        color={isLow ? 'red.9' : 'brand'}
        aria-hidden
      />
    </Paper>
  );
};
