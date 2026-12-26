import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { ROLE, type RoleName } from '../src/common/constants/roles.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { FakeRedis } from './fakes/fake-redis.js';

const labels = ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'A-7'];
const seats = labels.map((uid, i) => ({
  id: BigInt(i + 1),
  uid,
  row: 'A',
  number: i + 1,
  claims: [],
}));

describe('POST /holds (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        user: { findUnique: async () => ({ id: 1n }) },
        event: {
          findUnique: async () => ({ venueId: 1n, maxSeatsPerBooking: 6 }),
        },
        booking: { findFirst: async () => null },
        seat: { findMany: async () => seats },
        $queryRaw: async () => [],
        $transaction(run: (tx: unknown) => unknown) {
          return run(this);
        },
      })
      .overrideProvider(RedisService)
      .useValue(new FakeRedis())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const post = (role: RoleName = ROLE.CUSTOMER) =>
    request(app.getHttpServer())
      .post('/api/holds')
      .set(
        'Authorization',
        `Bearer ${app.get(JwtService).sign({ sub: 'u', userName: 'u', role })}`,
      );

  const body = { eventUid: 'event-a', seatUids: labels };

  it('TC-01: 7 seats are blocked with a rule id, the seats and a message', async () => {
    const res = await post()
      .set('Idempotency-Key', 'key-1')
      .send(body)
      .expect(400);

    expect(res.body.data).toEqual([
      {
        rule: 'MAX_SEATS',
        seats: labels.map((label) => ({ uid: label, label })),
        message: 'You can hold at most 6 seats',
      },
    ]);
  });

  it('needs an Idempotency-Key', async () => {
    await post().send(body).expect(400);
  });

  it('rejects an empty list and a repeated seat', async () => {
    for (const seatUids of [[], ['A-1', 'A-1']]) {
      await post()
        .set('Idempotency-Key', 'key-1')
        .send({ ...body, seatUids })
        .expect(400);
    }
  });

  it('is only for signed-in customers', async () => {
    await request(app.getHttpServer())
      .post('/api/holds')
      .send(body)
      .expect(401);
    await post(ROLE.ORGANIZER).send(body).expect(403);
  });
});
