import { Alert, Button } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import { formatBdt } from '@/shared/utils/format';
import classes from './SelectionPanel.module.css';

export interface PickedSeat {
  uid: string;
  label: string;
  price: number;
}

interface Props {
  seats: PickedSeat[];
  maxSeats: number;
  messages: string[];
  isHolding: boolean;
  onHold: () => void;
}

export const SelectionPanel = ({
  seats,
  maxSeats,
  messages,
  isHolding,
  onHold,
}: Props) => {
  const total = seats.reduce((sum, seat) => sum + seat.price, 0);

  return (
    <aside className={classes.panel} aria-label="Your seats">
      <div className={classes.head}>
        <h2>Your seats</h2>
        <span aria-live="polite">
          {seats.length} of {maxSeats}
        </span>
      </div>
      <div className={classes.body}>
        <ul className={classes.list}>
          {seats.map((seat) => (
            <li key={seat.uid}>
              {seat.label}
              <span>{formatBdt(seat.price)}</span>
            </li>
          ))}
          {seats.length === 0 && (
            <li>
              <span>No seats picked yet</span>
            </li>
          )}
        </ul>
        <div className={classes.total}>
          <span>Before discounts</span>
          <strong>{formatBdt(total)}</strong>
        </div>
        <div role="alert">
          {messages.map((message) => (
            <Alert
              key={message}
              role="none"
              color="red"
              icon={<IconAlertCircle />}
              p="xs"
              mb="sm"
            >
              {message}
            </Alert>
          ))}
        </div>
        <Button
          size="md"
          fullWidth
          disabled={seats.length === 0}
          loading={isHolding}
          onClick={onHold}
        >
          Hold seats
        </Button>
      </div>
    </aside>
  );
};
