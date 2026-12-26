import {
  ActionIcon,
  type ActionIconProps,
  Box,
  Divider,
  Group,
  Paper,
  Text,
  Title,
} from '@mantine/core';
import { type KeyboardEvent, useRef, useState } from 'react';
import { formatBdt } from '@/shared/utils/format';
import type { Seat, Section } from '../types';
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

const LOOK_PROPS: Record<SeatLook, ActionIconProps> = {
  FREE: { variant: 'default', bd: '1.5px solid var(--app-field)' },
  SELECTED: { variant: 'filled' },
  HELD: {
    c: 'var(--app-held)',
    bg: 'var(--app-held-bg)',
    bd: '1.5px dashed var(--app-held)',
  },
  SOLD: { c: 'dimmed', bg: 'var(--app-off)' },
};

const SEAT_RADIUS = '9px 9px 5px 5px';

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
              <ActionIcon
                component="span"
                size={24}
                radius={SEAT_RADIUS}
                fz={12}
                fw={500}
                style={{ pointerEvents: 'none' }}
                aria-hidden
                {...LOOK_PROPS[look]}
              >
                <SeatMark look={look} number={1} />
              </ActionIcon>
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
          w="min(420px, 80%)"
          bg="var(--app-off)"
          bdrs="6px 6px 50% 50% / 6px 6px 18px 18px"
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
            <Box style={{ overflowX: 'auto' }} tabIndex={-1}>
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
                    pos="sticky"
                    left={0}
                    w={20}
                    bg="var(--mantine-color-body)"
                    style={{ zIndex: 1 }}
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
                      <ActionIcon
                        key={seat.uid}
                        size={32}
                        radius={SEAT_RADIUS}
                        fz={12}
                        fw={500}
                        style={{
                          // keeps the focused seat clear of the phone panel and row name
                          scrollMargin: '80px 8px 260px 32px',
                          cursor:
                            seat.status === 'FREE' ? 'pointer' : 'not-allowed',
                        }}
                        {...LOOK_PROPS[look]}
                        data-seat={seat.uid}
                        tabIndex={seat.uid === current ? 0 : -1}
                        aria-label={`Seat ${row.name}-${seat.number}, ${section.name}, ${formatBdt(section.price)}, ${look.toLowerCase()}`}
                        aria-pressed={isSelected}
                        aria-disabled={seat.status !== 'FREE'}
                        onFocus={() => setCurrent(seat.uid)}
                        onClick={() => onToggle(seat)}
                      >
                        <SeatMark look={look} number={seat.number} />
                      </ActionIcon>
                    );
                  })}
                </Group>
              ))}
            </Box>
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
