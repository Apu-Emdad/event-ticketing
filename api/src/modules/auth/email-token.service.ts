import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import type { Env } from '../../config/env.js';
import { EmailTokenType } from '../../generated/prisma/enums.js';
import { MailService } from '../../infra/mail/mail.service.js';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

const TOKEN_LIFETIME_MINUTES: Record<EmailTokenType, number> = {
  [EmailTokenType.VERIFY_EMAIL]: 24 * 60,
  [EmailTokenType.RESET_PASSWORD]: 30,
};

const INVALID_TOKEN_MESSAGE: Record<EmailTokenType, string> = {
  [EmailTokenType.VERIFY_EMAIL]:
    'This verification link is invalid or has expired',
  [EmailTokenType.RESET_PASSWORD]: 'This reset link is invalid or has expired',
};

interface EmailUser {
  id: bigint;
  userName: string;
  email: string;
}

@Injectable()
export class EmailTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async create(userId: bigint, type: EmailTokenType): Promise<string> {
    const token = randomBytes(32).toString('hex');

    await this.prisma.emailToken.deleteMany({
      where: { userId, type, usedAt: null },
    });
    await this.prisma.emailToken.create({
      data: {
        userId,
        type,
        tokenHash: this.hash(token),
        expiresAt: dayjs().add(TOKEN_LIFETIME_MINUTES[type], 'minute').toDate(),
      },
    });

    return token;
  }

  async consume(token: string, type: EmailTokenType): Promise<bigint> {
    const row = await this.prisma.emailToken.findUnique({
      where: { tokenHash: this.hash(token) },
      select: { id: true, userId: true, type: true, expiresAt: true },
    });

    if (!row || row.type !== type || row.expiresAt < new Date()) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE[type]);
    }

    // only one request can use the token
    const { count } = await this.prisma.emailToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) {
      throw new BadRequestException(INVALID_TOKEN_MESSAGE[type]);
    }

    return row.userId;
  }

  async sendVerifyEmail(user: EmailUser): Promise<void> {
    const token = await this.create(user.id, EmailTokenType.VERIFY_EMAIL);
    await this.mailService.sendVerifyEmail(
      user.email,
      user.userName,
      this.link('/verify-email', token),
    );
  }

  async sendResetPassword(user: EmailUser): Promise<void> {
    const token = await this.create(user.id, EmailTokenType.RESET_PASSWORD);
    await this.mailService.sendResetPassword(
      user.email,
      user.userName,
      this.link('/reset-password', token),
    );
  }

  private link(path: string, token: string): string {
    // new URL() would drop a path in WEB_URL
    const base = this.config
      .get('WEB_URL', { infer: true })
      .replace(/\/+$/, '');
    return `${base}${path}?token=${token}`;
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
