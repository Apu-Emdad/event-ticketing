import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { TestingModule } from '@nestjs/testing';
import dayjs from 'dayjs';
import { signWebhook } from '@app/common/utils/webhook-signature.util.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { RedisService } from '@app/infra/redis/redis.service.js';
import { BookingsService } from '../apps/api/src/modules/bookings/bookings.service.js';
import { HoldsService } from '../apps/api/src/modules/holds/holds.service.js';
import { PaymentsService } from '../apps/api/src/modules/payments/payments.service.js';
import { TicketsService } from '../apps/worker/src/tickets.service.js';
import { WebhooksService } from '../apps/api/src/modules/webhooks/webhooks.service.js';
import { FakeRedis } from './fakes/fake-redis.js';
import { createHall, type Hall } from './fixtures/hall.js';
import { testModule } from './fixtures/test-module.js';

describe('Payments on real PostgreSQL', () => {
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let bookingsService: BookingsService;
  let holdsService: HoldsService;
  let paymentsService: PaymentsService;
  let webhooksService: WebhooksService;
  let secret: string;
  let hall: Hall;

  beforeAll(async () => {
    moduleFixture = await testModule().compile();
    prisma = moduleFixture.get(PrismaService);
    bookingsService = moduleFixture.get(BookingsService);
    holdsService = moduleFixture.get(HoldsService);
    paymentsService = moduleFixture.get(PaymentsService);
    webhooksService = moduleFixture.get(WebhooksService);
    secret = moduleFixture
      .get(ConfigService)
      .getOrThrow('PAYMENT_WEBHOOK_SECRET');
    hall = await createHall(prisma, 2);
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-30T12:00:00+06:00');
  });

  afterEach(async () => {
    vi.useRealTimers();
    moduleFixture.get<FakeRedis>(RedisService).store.clear();
    await hall.clear();
  });

  afterAll(async () => {
    await hall.remove();
    await moduleFixture.close();
  });

  const hold = async (customer: number): Promise<string> => {
    const result = await holdsService.createHold(
      {
        eventUid: hall.eventUid,
        seatUids: [hall.seatUids['C-1'], hall.seatUids['C-2']],
      },
      randomUUID(),
      hall.customers[customer],
    );
    return result.data.uid;
  };

  const startPayment = async (bookingUid: string, customer = 0) => {
    const result = await paymentsService.startPayment(
      { bookingUid },
      hall.customers[customer],
    );
    return result.data as { paymentRef: string; amount: number };
  };

  const send = async (
    type: string,
    { paymentRef, amount }: { paymentRef: string; amount: number },
  ): Promise<string> => {
    const body = JSON.stringify({
      event_id: 'evt_1',
      type,
      payment_ref: paymentRef,
      amount: amount / 100,
    });
    const timestamp = String(dayjs().unix());
    const result = await webhooksService.handlePayment(
      Buffer.from(body),
      timestamp,
      signWebhook(secret, timestamp, body),
    );
    return result.data.outcome;
  };

  const readBooking = (uid: string) =>
    prisma.booking.findUniqueOrThrow({
      where: { uid },
      include: { payments: true, seatClaims: true },
    });

  it('TC-16: the same event 3 times in parallel pays once, one ticket per seat', async () => {
    const booking = await hold(0);
    const payment = await startPayment(booking);

    const outcomes = await Promise.all([
      send('payment.succeeded', payment),
      send('payment.succeeded', payment),
      send('payment.succeeded', payment),
    ]);

    expect(outcomes.sort()).toEqual(['APPLIED', 'DUPLICATE', 'DUPLICATE']);
    expect(await readBooking(booking)).toMatchObject({
      status: 'PAID',
      payments: [{ status: 'SUCCEEDED' }],
      seatClaims: { length: 2 },
    });
    expect(
      await prisma.webhookEvent.count({
        where: { paymentRef: payment.paymentRef },
      }),
    ).toBe(3);

    const ticketsService = new TicketsService(prisma);
    await Promise.all([
      ticketsService.createTickets(),
      ticketsService.createTickets(),
      ticketsService.createTickets(),
    ]);
    expect(
      await prisma.ticket.count({
        where: { bookingSeatInfo: { bookingInfo: { uid: booking } } },
      }),
    ).toBe(2);
  });

  it('TC-17: a failed event after a success changes nothing', async () => {
    const booking = await hold(0);
    const payment = await startPayment(booking);

    expect(await send('payment.succeeded', payment)).toBe('APPLIED');
    expect(await send('payment.failed', payment)).toBe('IGNORED');
    expect((await readBooking(booking)).status).toBe('PAID');
  });

  it('a failed payment keeps the hold, a new payment can pay it', async () => {
    const booking = await hold(0);
    const first = await startPayment(booking);
    expect(await send('payment.failed', first)).toBe('APPLIED');
    expect((await readBooking(booking)).status).toBe('HELD');

    const second = await startPayment(booking);
    expect(second.paymentRef).not.toBe(first.paymentRef);
    expect(await send('payment.succeeded', second)).toBe('APPLIED');
    expect(await send('payment.succeeded', first)).toBe('REFUND_DUE');
    expect((await readBooking(booking)).status).toBe('PAID');
  });

  it('TC-18: a late payment is marked for refund if the seats were sold', async () => {
    const late = await hold(0);
    const latePayment = await startPayment(late);

    vi.setSystemTime('2026-12-30T12:08:30+06:00');
    const owner = await hold(1);
    const ownerPayment = await startPayment(owner, 1);
    expect(await send('payment.succeeded', ownerPayment)).toBe('APPLIED');

    vi.setSystemTime('2026-12-30T12:09:00+06:00');
    expect(await send('payment.succeeded', latePayment)).toBe('REFUND_DUE');

    expect(await readBooking(late)).toMatchObject({
      status: 'REFUND_DUE',
      payments: [{ status: 'SUCCEEDED' }],
      seatClaims: { length: 0 },
    });
    expect(await readBooking(owner)).toMatchObject({
      status: 'PAID',
      seatClaims: { length: 2 },
    });
  });

  it('D3: a late payment is confirmed if the seats are still free', async () => {
    const booking = await hold(0);
    const payment = await startPayment(booking);

    vi.setSystemTime('2026-12-30T12:09:00+06:00');
    expect(await send('payment.succeeded', payment)).toBe('APPLIED');
    expect(await readBooking(booking)).toMatchObject({
      status: 'PAID',
      seatClaims: { length: 2 },
    });
  });

  it('a wrong amount does not confirm the booking', async () => {
    const booking = await hold(0);
    const { paymentRef, amount } = await startPayment(booking);

    const outcome = await send('payment.succeeded', {
      paymentRef,
      amount: amount - 100,
    });
    expect(outcome).toBe('AMOUNT_MISMATCH');
    expect(await readBooking(booking)).toMatchObject({
      status: 'HELD',
      payments: [{ status: 'PENDING' }],
    });
  });

  it('a double click starts one payment', async () => {
    const booking = await hold(0);
    const [first, second] = await Promise.all([
      startPayment(booking),
      startPayment(booking),
    ]);
    expect(second).toEqual(first);
  });

  it('a double cancel refunds once, and the seats can be held again', async () => {
    const booking = await hold(0);
    await send('payment.succeeded', await startPayment(booking));

    const booked = await prisma.bookingSeat.findMany({
      where: { bookingInfo: { uid: booking } },
    });
    const cancel = () =>
      bookingsService.cancelSeats(
        booking,
        { seatUids: booked.map((seat) => seat.uid) },
        hall.customers[0],
      );
    const results = await Promise.allSettled([cancel(), cancel()]);

    expect(results.map((result) => result.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    // 2 GOLD seats with early bird, 198,000 each, 90%
    const seats = await prisma.bookingSeat.findMany({
      where: { bookingInfo: { uid: booking } },
    });
    expect(seats.map((seat) => seat.refund)).toEqual([178_200, 178_200]);
    expect(await readBooking(booking)).toMatchObject({
      status: 'CANCELLED',
      seatClaims: { length: 0 },
    });

    expect(await readBooking(await hold(1))).toMatchObject({
      status: 'HELD',
      seatClaims: { length: 2 },
    });
  });
});
