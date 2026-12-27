import type { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import type { Env } from '@app/common/config/env.js';
import { signWebhook } from '@app/common/utils/webhook-signature.util.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { PayDto } from './gateway.dto.js';
import { GatewayService } from './gateway.service.js';

const waits = vi.hoisted(() => [] as number[]);

vi.mock('node:timers/promises', () => ({
  setTimeout: async (ms: number) => {
    waits.push(ms / 1000);
    vi.setSystemTime(dayjs().add(ms, 'ms').toDate());
  },
}));

describe('GatewayService', () => {
  const fetchMock = vi.fn();
  const gatewayService = new GatewayService(
    {
      payment: {
        findUnique: async () => ({ paymentRef: 'PAY-1001', amount: 722_000 }),
      },
    } as unknown as PrismaService,
    {
      get: (name: string) => (name === 'PORT' ? 5000 : 'secret'),
    } as unknown as ConfigService<Env, true>,
  );

  beforeEach(() => {
    waits.length = 0;
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const pay = (action: PayDto['action']) =>
    gatewayService.pay({ paymentRef: 'PAY-1001', action });

  it('retries 5 times, signed again, with the same body', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    fetchMock.mockRejectedValueOnce(new Error('server is down'));

    await pay('SUCCEED');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(6));

    expect(waits).toEqual([0, 2, 4, 8, 16, 32]);
    const requests = fetchMock.mock.calls.map(([, request]) => request);
    expect(new Set(requests.map((r) => r.body)).size).toBe(1);
    expect(new Set(requests.map((r) => r.headers['X-Timestamp'])).size).toBe(6);
    for (const { headers, body } of requests) {
      expect(headers['X-Signature']).toBe(
        signWebhook('secret', headers['X-Timestamp'], body),
      );
    }
    expect(JSON.parse(requests[0].body)).toMatchObject({
      type: 'payment.succeeded',
      payment_ref: 'PAY-1001',
      amount: 7220,
    });
  });

  it('sends a failed payment once', async () => {
    await pay('FAIL');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).type).toBe(
      'payment.failed',
    );
  });

  it('can send the same event twice', async () => {
    await pay('SUCCEED_TWICE');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [first, second] = fetchMock.mock.calls;
    expect(first[1].body).toBe(second[1].body);
  });

  it('can send the event after 9 minutes', async () => {
    await pay('SUCCEED_LATE');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(waits).toEqual([540]);
  });
});
