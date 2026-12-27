import { Button, Paper, Stack, Text, Title } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { ConfirmModal } from '@/shared/components/ui/ConfirmModal';
import type { GatewayAction } from '../types';

interface Props {
  isSending: boolean;
  onChoose: (action: GatewayAction) => void;
}

const ACTIONS: { action: GatewayAction; label: string }[] = [
  { action: 'SUCCEED', label: 'Succeed' },
  { action: 'FAIL', label: 'Fail' },
  { action: 'SUCCEED_TWICE', label: 'Succeed, send the message twice' },
  { action: 'SUCCEED_LATE', label: 'Succeed, send it after 9 minutes' },
];

export const FakeGateway = ({ isSending, onChoose }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<(typeof ACTIONS)[number] | null>(null);
  // the Pay button is gone now, so keyboard users continue from here
  useEffect(() => ref.current?.focus(), []);

  return (
    <Paper
      ref={ref}
      component="section"
      tabIndex={-1}
      aria-label="Fake payment page"
      withBorder
      p="md"
      bg="var(--app-soft)"
    >
      <Title order={3} size="sm">
        Fake payment page
      </Title>
      <Text size="sm" c="dimmed" mb="sm">
        No real money. Choose what the payment company does.
      </Text>
      <Stack gap="xs">
        {ACTIONS.map(({ action, label }) => (
          <Button
            key={action}
            variant="default"
            disabled={isSending}
            onClick={() => setPicked({ action, label })}
          >
            {label}
          </Button>
        ))}
      </Stack>
      <ConfirmModal
        opened={!!picked}
        title={`${picked?.label}?`}
        message="The fake payment company sends this result to the server."
        confirmLabel="Send"
        onClose={() => setPicked(null)}
        onConfirm={() => picked && onChoose(picked.action)}
      />
    </Paper>
  );
};
