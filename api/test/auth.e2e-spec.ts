import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import * as argon2 from 'argon2';
import dayjs from 'dayjs';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { FakeRedis } from './fakes/fake-redis.js';

type FakeUser = Record<string, any>;

function createFakePrisma(users: FakeUser[]) {
  return {
    users,
    user: {
      findUnique: async ({ where }: { where: Record<string, string> }) => {
        if (where.userName === 'db_down') throw new Error('database is down');
        return (
          users.find((user) =>
            Object.entries(where).every(([key, value]) => user[key] === value),
          ) ?? null
        );
      },
    },
  };
}

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;

  const credentials = {
    userNameOrEmail: 'Apu_Emdad',
    password: 'correct-horse-battery',
  };

  let fakePrisma: ReturnType<typeof createFakePrisma>;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await argon2.hash(credentials.password);
  });

  beforeEach(async () => {
    fakePrisma = createFakePrisma([
      {
        id: 1n,
        uid: randomUUID(),
        userName: 'apu_emdad',
        email: 'apu@example.com',
        passwordHash,
        createdAt: dayjs().toDate(),
        roleInfo: { name: 'CUSTOMER' },
      },
    ]);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(RedisService)
      .useValue(new FakeRedis())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const login = () =>
    request(app.getHttpServer()).post('/api/auth/login').send(credentials);

  it('rejects an invalid body with 400 and lists the problems', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userNameOrEmail: '', password: credentials.password })
      .expect(400);
    expect(res.body.status).toBe(400);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.data).toEqual(
      expect.arrayContaining(['userNameOrEmail should not be empty']),
    );
  });

  it('logs in with the username or the email', async () => {
    for (const userNameOrEmail of ['apu_emdad', 'APU@example.com']) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ userNameOrEmail, password: credentials.password })
        .expect(200);
      expect(res.body.status).toBe(200);
      expect(res.body.data.user.userName).toBe('apu_emdad');
    }
  });

  it('rejects a wrong password with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userNameOrEmail: 'apu_emdad', password: 'wrong-password' })
      .expect(401);
  });

  it('GET /auth/me needs a valid token', async () => {
    const { body } = await login().expect(200);

    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token')
      .expect(401);

    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${body.data.accessToken}`)
      .expect(200);
    expect(res.body.data.userName).toBe('apu_emdad');
  });

  it('rejects a token whose user no longer exists', async () => {
    const { body } = await login().expect(200);
    fakePrisma.users.length = 0;

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${body.data.accessToken}`)
      .expect(401);
  });

  it('public routes ignore the token, even an invalid one', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
    await request(app.getHttpServer())
      .get('/api/health')
      .set('Authorization', 'Bearer not-a-real-token')
      .expect(200);
  });

  it('sends unexpected errors as a 500 Result with the generic message', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ userNameOrEmail: 'db_down', password: 'whatever-123' })
      .expect(500);

    expect(res.body).toEqual({
      status: 500,
      message: 'An error occurred',
      error: 'database is down',
      context: 'POST /api/auth/login',
    });
  });

  const refreshCookieOf = (res: request.Response): string => {
    const cookies = res.headers['set-cookie'] as unknown as string[];
    const cookie = cookies.find((c) => c.startsWith('refresh_token='));
    if (!cookie) throw new Error('no refresh_token cookie set');
    return cookie.split(';')[0];
  };

  describe('refresh tokens', () => {
    const refresh = (cookie?: string) => {
      const req = request(app.getHttpServer()).post('/api/auth/refresh');
      return cookie ? req.set('Cookie', cookie) : req;
    };

    it('login sets an httpOnly refresh cookie and keeps the token out of the body', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ userNameOrEmail: 'apu_emdad', password: credentials.password })
        .expect(200);

      const raw = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
        c.startsWith('refresh_token='),
      );
      expect(raw).toMatch(/HttpOnly/);
      expect(raw).toMatch(/Path=\/api\/auth/);
      expect(raw).toMatch(/SameSite=Strict/);
      expect(res.body.data.refreshToken).toBeUndefined();
      expect(res.body.data.expiresIn).toBe(900);
    });

    it('refresh returns a new access token and rotates the cookie', async () => {
      const first = refreshCookieOf(await login().expect(200));

      const res = await refresh(first).expect(200);

      expect(res.body.message).toBe('Access token refreshed');
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      expect(res.body.data.user).toMatchObject({
        uid: expect.any(String),
        role: 'CUSTOMER',
      });
      expect(refreshCookieOf(res)).not.toBe(first);
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${res.body.data.accessToken}`)
        .expect(200);
    });

    it('reusing a refresh token is rejected and revokes the rotated one too', async () => {
      const first = refreshCookieOf(await login().expect(200));
      const second = refreshCookieOf(await refresh(first).expect(200));

      await refresh(first).expect(401);
      await refresh(second).expect(401);
    });

    it('refresh without a cookie is rejected', async () => {
      await refresh().expect(401);
    });

    it('logout clears the cookie and the old refresh token stops working', async () => {
      const cookie = refreshCookieOf(await login().expect(200));

      const res = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .expect(200);

      expect(refreshCookieOf(res)).toBe('refresh_token=');
      await refresh(cookie).expect(401);
    });

    it('a refresh token is not accepted as an access token', async () => {
      const cookie = refreshCookieOf(await login().expect(200));

      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${cookie.split('=')[1]}`)
        .expect(401);
    });
  });
});
