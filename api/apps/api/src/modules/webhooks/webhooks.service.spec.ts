import type { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import dayjs from 'dayjs';
import type { Env } from '@app/common/config/env.js';
import { signWebhook } from '@app/common/utils/webhook-signature.util.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { SeatUpdatesService } from '@app/infra/redis/seat-updates.service.js';
import { WebhooksService } from './webhooks.service.js';

const SECRET = 'whsec_fullstack_test';

describe('WebhooksService', () => {
  const tx = {
    $queryRaw: vi.fn(),
    booking: { update: vi.fn(), updateMany: vi.fn() },
    payment: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
    },
    seatClaim: { count: vi.fn(), deleteMany: vi.fn() },
    webhookEvent: { create: vi.fn() },
  };
  const prisma = {
    ...tx,
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
  };
  const addJob = vi.fn();
  const seatUpdates = { publish: vi.fn() };
  const webhooksService = new WebhooksService(
    prisma as unknown as PrismaService,
    { get: () => SECRET } as unknown as ConfigService<Env, true>,
    { add: addJob } as unknown as Queue,
    seatUpdates as unknown as SeatUpdatesService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-30T12:00:00+06:00');
    tx.seatClaim.count.mockResolvedValue(0);
    tx.payment.findUniqueOrThrow.mockResolvedValue({
      bookingInfo: { eventInfo: { uid: 'event-a' }, seats: [] },
    });
    addJob.mockRejectedValue(new Error('redis is down'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const pay = (status: string, bookingStatus: string) =>
    tx.payment.findUnique.mockResolvedValue({
      id: 1n,
      status,
      amount: 722_000,
      bookingInfo: {
        id: 1n,
        eventId: 1n,
        status: bookingStatus,
        seats: [{ seatId: 1n }, { seatId: 2n }],
      },
    });

  const send = async (type: string, amount = 7220) => {
    const body = JSON.stringify({
      event_id: 'evt_1001',
      type,
      payment_ref: 'PAY-1001',
      amount,
    });
    const timestamp = String(dayjs().unix());
    const result = await webhooksService.handlePayment(
      Buffer.from(body),
      timestamp,
      signWebhook(SECRET, timestamp, body),
    );
    expect(tx.webhookEvent.create).toHaveBeenCalledOnce();
    return result.data.outcome;
  };

  it('a success pays the booking and claims the seats', async () => {
    pay('PENDING', 'HELD');
    expect(await send('payment.succeeded')).toBe('APPLIED');

    const { data } = tx.booking.update.mock.calls[0][0];
    expect(data.status).toBe('PAID');
    expect(data.seatClaims.createMany.data).toHaveLength(2);
    expect(addJob).toHaveBeenCalledOnce();
  });

  it('a success tells open seat maps that the seats are sold', async () => {
    pay('PENDING', 'HELD');
    tx.payment.findUniqueOrThrow.mockResolvedValue({
      bookingInfo: {
        eventInfo: { uid: 'event-a' },
        seats: [{ seatInfo: { uid: 'C-1' } }, { seatInfo: { uid: 'C-2' } }],
      },
    });

    await send('payment.succeeded');
    expect(seatUpdates.publish).toHaveBeenCalledWith(
      'event-a',
      ['C-1', 'C-2'],
      'SOLD',
    );
  });

  it.each([
    ['payment.succeeded', 'SUCCEEDED', 'PAID', 'DUPLICATE'],
    ['payment.failed', 'SUCCEEDED', 'PAID', 'IGNORED'],
    ['payment.failed', 'FAILED', 'HELD', 'DUPLICATE'],
    ['payment.other', 'PENDING', 'HELD', 'IGNORED'],
  ])(
    '%s on a %s payment of a %s booking is %s',
    async (type, status, bookingStatus, outcome) => {
      pay(status, bookingStatus);
      expect(await send(type)).toBe(outcome);
      expect(tx.payment.update).not.toHaveBeenCalled();
      expect(tx.booking.update).not.toHaveBeenCalled();
      expect(addJob).not.toHaveBeenCalled();
      expect(seatUpdates.publish).not.toHaveBeenCalled();
    },
  );

  it('a failed payment keeps the hold and asks for no tickets', async () => {
    pay('PENDING', 'HELD');
    expect(await send('payment.failed')).toBe('APPLIED');
    expect(tx.booking.update).not.toHaveBeenCalled();
    expect(addJob).not.toHaveBeenCalled();
  });

  it('a wrong amount changes nothing', async () => {
    pay('PENDING', 'HELD');
    expect(await send('payment.succeeded', 7219)).toBe('AMOUNT_MISMATCH');
    expect(tx.payment.update).not.toHaveBeenCalled();
    expect(tx.booking.update).not.toHaveBeenCalled();
  });

  it('TC-18: a late payment is marked for refund if the seats are gone', async () => {
    pay('PENDING', 'EXPIRED');
    tx.seatClaim.count.mockResolvedValue(1);

    expect(await send('payment.succeeded')).toBe('REFUND_DUE');
    expect(tx.payment.update.mock.calls[0][0].data.status).toBe('SUCCEEDED');
    expect(tx.booking.update.mock.calls[0][0].data.status).toBe('REFUND_DUE');
  });

  it('a second payment of a paid booking is marked for refund', async () => {
    pay('PENDING', 'PAID');
    expect(await send('payment.succeeded')).toBe('REFUND_DUE');
    expect(tx.booking.update).not.toHaveBeenCalled();
  });

  it('an unknown payment is saved and ignored', async () => {
    tx.payment.findUnique.mockResolvedValue(null);
    expect(await send('payment.succeeded')).toBe('IGNORED');
  });
});
