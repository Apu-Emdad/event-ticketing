import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import dayjs from 'dayjs';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { signWebhook } from '../src/common/utils/webhook-signature.util.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { FakeRedis } from './fakes/fake-redis.js';

// the spaces must survive, the signature is over the raw body
const BODY =
  '{"event_id": "evt_1",  "type":"payment.succeeded","payment_ref":"PAY-1","amount":7220}';

describe('POST /webhooks/payment (e2e)', () => {
  const findPayment = vi.fn(async () => null);
  const saveEvent = vi.fn();
  let app: NestExpressApplication;
  let secret: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $queryRaw: async () => [],
        $transaction(run: (tx: unknown) => unknown) {
          return run(this);
        },
        payment: { findUnique: findPayment },
        webhookEvent: { create: saveEvent },
      })
      .overrideProvider(RedisService)
      .useValue(new FakeRedis())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>({
      rawBody: true,
    });
    configureApp(app);
    await app.init();
    secret = app.get(ConfigService).getOrThrow('PAYMENT_WEBHOOK_SECRET');
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  const send = (body: string, timestamp: string, signature: string) =>
    request(app.getHttpServer())
      .post('/api/webhooks/payment')
      .set('Content-Type', 'application/json')
      .set('X-Timestamp', timestamp)
      .set('X-Signature', signature)
      .send(body);

  it('accepts a signed event without a login', async () => {
    const now = String(dayjs().unix());
    await send(BODY, now, signWebhook(secret, now, BODY)).expect(200);
    expect(findPayment).toHaveBeenCalledOnce();
    expect(saveEvent.mock.calls[0][0].data).toMatchObject({
      gatewayEventId: 'evt_1',
      rawBody: BODY,
    });
  });

  it('TC-19: rejects a body with one changed character', async () => {
    const now = String(dayjs().unix());
    const changed = BODY.replace('7220', '7221');
    await send(changed, now, signWebhook(secret, now, BODY)).expect(401);

    expect(findPayment).not.toHaveBeenCalled();
    expect(saveEvent.mock.calls[0][0].data.outcome).toBe('REJECTED_SIGNATURE');
  });

  it('TC-19: rejects a 6 minute old timestamp', async () => {
    const old = String(dayjs().subtract(6, 'minute').unix());
    await send(BODY, old, signWebhook(secret, old, BODY)).expect(401);

    expect(findPayment).not.toHaveBeenCalled();
    expect(saveEvent.mock.calls[0][0].data.outcome).toBe('REJECTED_TIMESTAMP');
  });

  it('rejects a request without headers', async () => {
    await request(app.getHttpServer())
      .post('/api/webhooks/payment')
      .send({})
      .expect(401);
  });
});
