import { formatBdt } from '@/shared/utils/format';
import { sum } from '@/shared/utils/sum';
import type { Booking } from '../types';
import { PriceLines } from './PriceLines';

export const Receipt = ({ booking }: { booking: Booking }) => {
  const { seats, serviceFee, vat, payable } = booking;
  const seatsTotal = sum(seats, (seat) => seat.net);

  return (
    <PriceLines
      lines={[
        { label: 'Seats', value: formatBdt(seatsTotal) },
        { label: 'Service fee', value: formatBdt(serviceFee) },
        { label: 'VAT', value: formatBdt(vat) },
        {
          label: 'Rounding',
          value: formatBdt(payable - seatsTotal - serviceFee - vat),
        },
        { label: 'Payable', value: formatBdt(payable), isTotal: true },
      ]}
    />
  );
};
