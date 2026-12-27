import { randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '@app/common/config/env.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { RedisService } from '@app/infra/redis/redis.service.js';
import type { JwtPayload, RefreshPayload } from './token.types.js';

export interface TokenPair {
  accessToken: string;
  accessExpiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {}

  // used for REST requests and for the WebSocket handshake
  async authUser(accessToken: string | undefined): Promise<AuthUser> {
    if (!accessToken) {
      throw new UnauthorizedException('Missing access token');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(accessToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user = await this.prisma.user.findUnique({
      where: { uid: payload.sub },
      select: { id: true },
    });
    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return {
      id: user.id,
      uid: payload.sub,
      userName: payload.userName,
      role: payload.role,
    };
  }

  async issue(payload: JwtPayload): Promise<TokenPair> {
    const accessExpiresIn = this.config.get('JWT_ACCESS_EXPIRES_IN', {
      infer: true,
    });
    const refreshExpiresIn = this.config.get('JWT_REFRESH_EXPIRES_IN', {
      infer: true,
    });
    const jti = randomUUID();
    const refreshPayload: RefreshPayload = { sub: payload.sub, jti };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
        expiresIn: refreshExpiresIn,
      }),
    ]);

    await this.redis.set(
      this.key(payload.sub, jti),
      '1',
      'EX',
      refreshExpiresIn,
    );

    return { accessToken, accessExpiresIn, refreshToken, refreshExpiresIn };
  }

  async consume(refreshToken: string | undefined): Promise<string> {
    const payload = await this.verify(refreshToken);
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const deleted = await this.redis.unlink(this.key(payload.sub, payload.jti));
    if (deleted === 0) {
      await this.revokeAll(payload.sub);
      throw new UnauthorizedException(
        'Refresh token was already used; please log in again',
      );
    }

    return payload.sub;
  }

  async revoke(refreshToken: string | undefined): Promise<void> {
    const payload = await this.verify(refreshToken);
    if (payload) await this.redis.unlink(this.key(payload.sub, payload.jti));
  }

  async revokeAll(userUid: string): Promise<void> {
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        this.key(userUid, '*'),
        'COUNT',
        100,
      );
      if (keys.length) await this.redis.unlink(...keys);
      cursor = next;
    } while (cursor !== '0');
  }

  private async verify(
    refreshToken: string | undefined,
  ): Promise<RefreshPayload | null> {
    if (!refreshToken) return null;
    try {
      return await this.jwtService.verifyAsync<RefreshPayload>(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
      });
    } catch {
      return null;
    }
  }

  private key(userUid: string, jti: string): string {
    return `refresh:${userUid}:${jti}`;
  }
}
