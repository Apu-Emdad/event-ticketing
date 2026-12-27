import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import dayjs from 'dayjs';
import { FakeRedis } from '../../../../../test/fakes/fake-redis.js';
import type { Env } from '@app/common/config/env.js';
import type { PrismaService } from '@app/infra/prisma/prisma.service.js';
import type { RedisService } from '@app/infra/redis/redis.service.js';
import { AuthService } from './auth.service.js';
import { TokenService } from '@app/infra/token/token.service.js';

const ACCESS_SECRET = 'a-test-access-secret-at-least-32-chars';
const env: Record<string, unknown> = {
  JWT_ACCESS_SECRET: ACCESS_SECRET,
  JWT_REFRESH_SECRET: 'a-test-refresh-secret-at-least-32-chars',
  JWT_ACCESS_EXPIRES_IN: 900,
  JWT_REFRESH_EXPIRES_IN: 604800,
};
const USER_UID = 'k3F9x2Mq7A';

async function makeUser(password: string) {
  return {
    id: 1n,
    uid: USER_UID,
    userName: 'apu_emdad',
    email: 'apu@example.com',
    passwordHash: await argon2.hash(password),
    roleId: 1n,
    createdAt: dayjs('2026-10-01T00:00:00Z').toDate(),
    updatedAt: dayjs().toDate(),
    roleInfo: {
      id: 1n,
      uid: 'role-uid',
      name: 'CUSTOMER',
      createdAt: dayjs().toDate(),
      updatedAt: dayjs().toDate(),
    },
  };
}

describe('AuthService', () => {
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: JwtService;
  let redis: FakeRedis;
  let tokenService: TokenService;
  let authService: AuthService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi.fn(),
      },
    };
    jwtService = new JwtService();
    redis = new FakeRedis();
    const config = {
      get: (key: string) => env[key],
    } as unknown as ConfigService<Env, true>;
    tokenService = new TokenService(
      jwtService,
      redis as unknown as RedisService,
      config,
      prisma as unknown as PrismaService,
    );
    authService = new AuthService(
      prisma as unknown as PrismaService,
      tokenService,
    );
  });

  it('login looks up by email when the value contains "@"', async () => {
    prisma.user.findUnique.mockResolvedValue(
      await makeUser('correct-horse-battery'),
    );

    const auth = await authService.login({
      userNameOrEmail: 'apu@example.com',
      password: 'correct-horse-battery',
    });

    expect(prisma.user.findUnique.mock.calls[0][0].where).toEqual({
      email: 'apu@example.com',
    });
    expect(auth.result.data.tokenType).toBe('Bearer');
    expect(auth.result.data.expiresIn).toBe(900);
    expect(auth.refreshToken).toEqual(expect.any(String));
  });

  it('login returns the safe user and a signed access token', async () => {
    prisma.user.findUnique.mockResolvedValue(
      await makeUser('correct-horse-battery'),
    );

    const auth = await authService.login({
      userNameOrEmail: 'apu_emdad',
      password: 'correct-horse-battery',
    });

    expect(auth.result.data.user).toEqual({
      uid: USER_UID,
      userName: 'apu_emdad',
      email: 'apu@example.com',
      role: 'CUSTOMER',
      createdAt: dayjs('2026-10-01T00:00:00Z').toDate(),
    });
    expect(
      await jwtService.verifyAsync(auth.result.data.accessToken, {
        secret: ACCESS_SECRET,
      }),
    ).toMatchObject({
      sub: USER_UID,
      userName: 'apu_emdad',
      role: 'CUSTOMER',
    });
  });

  it('login rejects a wrong password', async () => {
    prisma.user.findUnique.mockResolvedValue(
      await makeUser('correct-horse-battery'),
    );

    await expect(
      authService.login({ userNameOrEmail: 'apu_emdad', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('login rejects an unknown user with the same error', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      authService.login({ userNameOrEmail: 'nobody', password: 'whatever' }),
    ).rejects.toThrow(
      new UnauthorizedException('Invalid username, email or password'),
    );
  });

  it('me rejects an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(authService.me(USER_UID)).rejects.toThrow(NotFoundException);
  });

  it('lets unexpected errors propagate to the global filter', async () => {
    prisma.user.findUnique.mockRejectedValue(new Error('connection refused'));

    await expect(
      authService.login({
        userNameOrEmail: 'apu_emdad',
        password: 'correct-horse-battery',
      }),
    ).rejects.toThrow('connection refused');
  });
});
