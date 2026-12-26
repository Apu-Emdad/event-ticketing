import {
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import type { Result } from '../../common/interfaces/result.interface.js';
import {
  toSafeUser,
  type UserWithRole,
} from '../../common/utils/safe-user.util.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { TokenService } from '../../infra/token/token.service.js';
import type { JwtPayload } from '../../infra/token/token.types.js';
import type { AuthResult } from './auth.types.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async login(dto: LoginDto): Promise<AuthResult> {
    // a value with "@" is an email
    const where = dto.userNameOrEmail.includes('@')
      ? { email: dto.userNameOrEmail }
      : { userName: dto.userNameOrEmail };

    const user = await this.prisma.user.findUnique({
      where,
      include: { roleInfo: true },
    });

    // same message, so accounts can't be discovered
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid username, email or password');
    }

    const { tokens, ...refresh } = await this.issueTokens(user);
    return {
      ...refresh,
      result: {
        status: HttpStatus.OK,
        message: 'Login successful',
        data: { ...tokens, user: toSafeUser(user) },
      },
    };
  }

  // refresh token rotation
  async refresh(refreshToken: string | undefined): Promise<AuthResult> {
    const uid = await this.tokenService.consume(refreshToken);

    const user = await this.prisma.user.findUnique({
      where: { uid },
      include: { roleInfo: true },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    const { tokens, ...refresh } = await this.issueTokens(user);
    return {
      ...refresh,
      result: {
        status: HttpStatus.OK,
        message: 'Access token refreshed',
        data: { ...tokens, user: toSafeUser(user) },
      },
    };
  }

  async logout(refreshToken: string | undefined): Promise<Result> {
    await this.tokenService.revoke(refreshToken);

    return { status: HttpStatus.OK, message: 'Logged out' };
  }

  async me(uid: string): Promise<Result> {
    const user = await this.prisma.user.findUnique({
      where: { uid },
      include: { roleInfo: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      status: HttpStatus.OK,
      message: 'Current user fetched successfully',
      data: toSafeUser(user),
    };
  }

  // refresh token goes only in the cookie
  private async issueTokens(user: UserWithRole) {
    const payload: JwtPayload = {
      sub: user.uid,
      userName: user.userName,
      role: user.roleInfo.name,
    };
    const tokens = await this.tokenService.issue(payload);

    return {
      refreshToken: tokens.refreshToken,
      refreshExpiresIn: tokens.refreshExpiresIn,
      tokens: {
        accessToken: tokens.accessToken,
        tokenType: 'Bearer',
        expiresIn: tokens.accessExpiresIn,
      },
    };
  }
}
