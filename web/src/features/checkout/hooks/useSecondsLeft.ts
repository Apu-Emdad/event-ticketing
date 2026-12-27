import dayjs from 'dayjs';
import { useEffect, useState } from 'react';

// counts to the server's end time, a wrong browser clock does not matter
export const useSecondsLeft = (expiresAt: string, clockOffset: number) => {
  const [now, setNow] = useState(() => dayjs());
  // kept from the first answer, so the countdown never jumps back
  const [offset] = useState(clockOffset);

  useEffect(() => {
    const timer = setInterval(() => setNow(dayjs()), 1000);
    return () => clearInterval(timer);
  }, []);

  const ms = dayjs(expiresAt).diff(now.add(offset, 'ms'));
  return Math.max(0, Math.ceil(ms / 1000));
};
