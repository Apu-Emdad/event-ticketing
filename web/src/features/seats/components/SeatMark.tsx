import { IconCheck, IconClock, IconX } from '@tabler/icons-react';
import type { SeatStatus } from '../types';

export type SeatLook = SeatStatus | 'SELECTED';

interface Props {
  look: SeatLook;
  number: number;
}

export const SeatMark = ({ look, number }: Props) => {
  if (look === 'SELECTED') return <IconCheck size={16} stroke={2.5} />;
  if (look === 'HELD') return <IconClock size={16} stroke={2} />;
  if (look === 'SOLD') return <IconX size={15} stroke={2.25} />;
  return number;
};
