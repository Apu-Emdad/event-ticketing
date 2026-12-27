import dayjs from 'dayjs';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { PaymentsService } from './payments.service.js';

const customer = { id: 1n, uid: 'customer-a', userName: 'a', role: 'CUSTOMER' };

describe('PaymentsService', () => {
  const tx = {
    $queryRaw: vi.fn(),
    booking: { findFirst: vi.fn() },
    payment: { create: vi.fn() },
  };
  const paymentsService = new PaymentsService({
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-30T12:00:00+06:00');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts a payment only while the hold is active', async () => {
    const start = () =>
      paymentsService.startPayment({ bookingUid: 'booking-a' }, customer);
    const booking = { id: 1n, status: 'HELD', payable: 722_000, payments: [] };

    tx.booking.findFirst.mockResolvedValue(null);
    await expect(start()).rejects.toMatchObject({ status: 404 });

    const expiresAt = dayjs().toDate();
    tx.booking.findFirst.mockResolvedValue({ ...booking, expiresAt });
    await expect(start()).rejects.toMatchObject({ status: 409 });

    const later = dayjs().add(1, 'second').toDate();
    tx.booking.findFirst.mockResolvedValue({ ...booking, expiresAt: later });
    tx.payment.create.mockImplementation(({ data }) => data);
    await expect(start()).resolves.toMatchObject({
      status: 201,
      data: { amount: 722_000 },
    });
  });
});
