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
    <section className={classes.card} aria-label="Seat map">
      <div className={classes.head}>
        <h2>Choose your seats</h2>
        <div className={classes.legend}>
          {LOOKS.map(({ look, label }) => (
            <span key={look}>
              <i className={classes.seat} data-look={look} aria-hidden>
                <SeatMark look={look} number={1} />
              </i>
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className={classes.body} ref={gridRef} onKeyDown={handleKeyDown}>
        <div className={classes.stage}>Stage</div>
        {sections.map((section) => (
          <div key={section.uid} className={classes.section}>
            <h3>
              {section.name} <span>{formatBdt(section.price)}</span>
            </h3>
            <div className={classes.scroll} tabIndex={-1}>
              {section.rows.map((row) => (
                <div key={row.name} className={classes.row}>
                  <b aria-hidden>{row.name}</b>
                  {row.seats.map((seat) => {
                    const isSelected = selected.includes(seat.uid);
                    const look = isSelected ? 'SELECTED' : seat.status;
                    return (
                      <button
                        key={seat.uid}
                        type="button"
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
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
        <p className={classes.hint}>
          Tap a seat to pick it. Keyboard: Tab to the map, arrows to move, Space
          to pick.
        </p>
      </div>
    </section>
  );
};
