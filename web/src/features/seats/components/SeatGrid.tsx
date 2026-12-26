import {
  Box,
  Divider,
  Group,
  Paper,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { type KeyboardEvent, useRef, useState } from 'react';
import { formatBdt } from '@/shared/utils/format';
import type { Seat, Section } from '../types';
import classes from './SeatGrid.module.css';
import { type SeatLook, SeatMark } from './SeatMark';

interface Props {
  sections: Section[];
  selected: string[];
  onToggle: (seat: Seat) => void;
}

const LOOKS: { look: SeatLook; label: string }[] = [
  { look: 'FREE', label: 'Free' },
  { look: 'SELECTED', label: 'Yours' },
  { look: 'HELD', label: 'Held' },
  { look: 'SOLD', label: 'Sold' },
];

// row and column steps of each arrow key
const STEPS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export const SeatGrid = ({ sections, selected, onToggle }: Props) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const rows = sections.flatMap((section) => section.rows);
  // only one seat is in the tab order, arrows move between the rest
  const [current, setCurrent] = useState(rows[0].seats[0].uid);

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();

    const rowIndex = rows.findIndex((row) =>
      row.seats.some((seat) => seat.uid === current),
    );
    const seatIndex = rows[rowIndex].seats.findIndex(
      (seat) => seat.uid === current,
    );
    const nextRow = rows[rowIndex + step[0]]?.seats;
    const next =
      nextRow?.[
        step[0] ? Math.min(seatIndex, nextRow.length - 1) : seatIndex + step[1]
      ];
    if (!next) return;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-seat="${next.uid}"]`)
      ?.focus();
  };

  return (
    <Paper component="section" withBorder radius="lg" aria-label="Seat map">
      <Group justify="space-between" px={{ base: 'sm', sm: 'lg' }} py="md">
        <Title order={2} size="md">
          Choose your seats
        </Title>
        <Group gap="md" fz={13}>
          {LOOKS.map(({ look, label }) => (
            <Group key={look} gap="xs">
              <Box
                className={classes.seat}
                w={24}
                h={24}
                data-look={look}
                aria-hidden
              >
                <SeatMark look={look} number={1} />
              </Box>
              {label}
            </Group>
          ))}
        </Group>
      </Group>
      <Divider />

      <Box
        px={{ base: 'sm', sm: 'lg' }}
        py="lg"
        ref={gridRef}
        onKeyDown={handleKeyDown}
      >
        <Text
          className={classes.stage}
          c="dimmed"
          fz={13}
          fw={500}
          ta="center"
          p={7}
          mx="auto"
          mb="xl"
        >
          Stage
        </Text>
        {sections.map((section) => (
          <Box key={section.uid} mb="lg">
            <Title order={3} size="sm" ta="center" mb="xs">
              {section.name}{' '}
              <Text span inherit c="dimmed" fw={400} ml={4}>
                {formatBdt(section.price)}
              </Text>
            </Title>
            <div className={classes.scroll} tabIndex={-1}>
              {section.rows.map((row) => (
                <Group
                  key={row.name}
                  wrap="nowrap"
                  justify="safe center"
                  gap={5}
                  p={3}
                  miw="max-content"
                >
                  <Text
                    className={classes.rowName}
                    c="dimmed"
                    fz={13}
                    fw={500}
                    aria-hidden
                  >
                    {row.name}
                  </Text>
                  {row.seats.map((seat) => {
                    const isSelected = selected.includes(seat.uid);
                    const look = isSelected ? 'SELECTED' : seat.status;
                    return (
                      <UnstyledButton
                        key={seat.uid}
                        className={classes.seat}
                        data-look={look}
                        data-seat={seat.uid}
                        tabIndex={seat.uid === current ? 0 : -1}
                        aria-label={`Seat ${row.name}-${seat.number}, ${section.name}, ${formatBdt(section.price)}, ${look.toLowerCase()}`}
                        aria-pressed={isSelected}
                        aria-disabled={seat.status !== 'FREE'}
                        onFocus={() => setCurrent(seat.uid)}
                        onClick={() => onToggle(seat)}
                      >
                        <SeatMark look={look} number={seat.number} />
                      </UnstyledButton>
                    );
                  })}
                </Group>
              ))}
            </div>
          </Box>
        ))}
        <Divider mb="sm" />
        <Text c="dimmed" fz={13}>
          Tap a seat to pick it. Keyboard: Tab to the map, arrows to move, Space
          to pick.
        </Text>
      </Box>
    </Paper>
  );
};
