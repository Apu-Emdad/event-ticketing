import { Alert, Button, Group, Modal, Text } from '@mantine/core';
import { getErrorMessage } from '@/shared/api/interceptor';
import { formatBdt } from '@/shared/utils/format';

interface Props {
  opened: boolean;
  labels: string[];
  refund: number;
  isPending: boolean;
  error: Error | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const CancelModal = ({
  opened,
  labels,
  refund,
  isPending,
  error,
  onClose,
  onConfirm,
}: Props) => {
  const word = labels.length > 1 ? 'seats' : 'seat';

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={`Cancel ${labels.join(', ')}?`}
      centered
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ 'aria-label': 'Close' }}
    >
      <Text>
        You get back{' '}
        <Text span inherit fw={600}>
          {formatBdt(refund)}
        </Text>
        . The service fee and VAT are not refunded.
      </Text>
      <Text mt="xs">
        Your {word} will go back on sale. You can not undo this.
      </Text>
      {error && (
        <Alert color="red" mt="md">
          {getErrorMessage(error)}
        </Alert>
      )}
      <Group justify="flex-end" mt="lg">
        <Button variant="default" disabled={isPending} onClick={onClose}>
          Keep {word}
        </Button>
        <Button color="red.9" loading={isPending} onClick={onConfirm}>
          Cancel {word}
        </Button>
      </Group>
    </Modal>
  );
};
