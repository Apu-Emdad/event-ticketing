import { Group, Stack, Text } from '@mantine/core';

export interface PriceLine {
  label: string;
  value: string;
  isTotal?: boolean;
}

export const PriceLines = ({ lines }: { lines: PriceLine[] }) => {
  return (
    <Stack gap={6}>
      {lines.map(({ label, value, isTotal }) => (
        <Group key={label} justify="space-between" fw={isTotal ? 600 : 400}>
          <Text
            inherit
            size="sm"
            c={isTotal ? 'var(--mantine-color-text)' : 'dimmed'}
          >
            {label}
          </Text>
          <Text inherit size="sm">
            {value}
          </Text>
        </Group>
      ))}
    </Stack>
  );
};
