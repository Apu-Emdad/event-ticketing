import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

// the API sends money in poisha, 1 BDT = 100 poisha
export const formatBdt = (poisha: number): string => {
  const digits = poisha % 100 === 0 ? 0 : 2;
  const amount = (poisha / 100).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${amount} BDT`;
};

export const formatEventTime = (iso: string): string => {
  return dayjs(iso).tz('Asia/Dhaka').format('D MMMM YYYY, HH:mm');
};
