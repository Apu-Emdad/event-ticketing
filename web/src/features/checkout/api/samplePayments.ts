// with ?sample=refund a late payment finds the seats sold to someone else
import { nanoid } from '@reduxjs/toolkit';
import dayjs from 'dayjs';
import {
  paySampleBooking,
  readSampleBooking,
  saveSampleBooking,
} from '@/features/bookings/api/sampleBookings';
import type { BookingStatus, PaymentStatus } from '@/features/bookings/types';
import { sample, wait } from '@/shared/utils/sample';
import type { GatewayParams } from '../types';

const finish = (status: BookingStatus, paymentStatus: PaymentStatus) => {
  const held = readSampleBooking();
  const booking = status === 'PAID' ? paySampleBooking(held) : held;
  const [payment, ...older] = booking.payments;
  saveSampleBooking({
    ...booking,
    status,
    payments: [{ ...payment, status: paymentStatus }, ...older],
  });
};

export const startSamplePayment = async (_bookingUid: string) => {
  await wait(400);
  const booking = readSampleBooking();
  saveSampleBooking({
    ...booking,
    payments: [
      { paymentRef: `PAY-${nanoid(6)}`, status: 'PENDING' },
      ...booking.payments,
    ],
  });
};

export const chooseSampleResult = async ({ action }: GatewayParams) => {
  await wait(300);
  if (action === 'SUCCEED_LATE') {
    // the hold ends now instead of after 8 minutes
    saveSampleBooking({
      ...readSampleBooking(),
      expiresAt: dayjs().toISOString(),
    });
    const late = sample() === 'refund' ? 'REFUND_DUE' : 'PAID';
    setTimeout(() => finish(late, 'SUCCEEDED'), 6000);
    return;
  }
  setTimeout(
    () =>
      action === 'FAIL'
        ? finish('HELD', 'FAILED')
        : finish('PAID', 'SUCCEEDED'),
    1500,
  );
};
