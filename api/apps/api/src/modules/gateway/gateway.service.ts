import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import dayjs from 'dayjs';
import { API_PREFIX } from '@app/common/constants/api.js';
import type { Result } from '@app/common/interfaces/result.interface.js';
import { signWebhook } from '@app/common/utils/webhook-signature.util.js';
import type { Env } from '@app/common/config/env.js';
import { PrismaService } from '@app/infra/prisma/prisma.service.js';
import { PayDto } from './gateway.dto.js';

const LATE_SECONDS = 9 * 60;
const RETRY_SECONDS = [2, 4, 8, 16, 32];

@Injectable()
export class GatewayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async pay(dto: PayDto): Promise<Result> {
    const payment = await this.prisma.payment.findUnique({
      where: { paymentRef: dto.paymentRef },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    const body = JSON.stringify({
      event_id: `evt_${randomUUID()}`,
      type: dto.action === 'FAIL' ? 'payment.failed' : 'payment.succeeded',
      payment_ref: payment.paymentRef,
      amount: payment.amount / 100,
    });

    // not awaited, the webhook arrives later like from a real gateway
    this.sendWebhook(body, dto.action === 'SUCCEED_LATE' ? LATE_SECONDS : 0);
    if (dto.action === 'SUCCEED_TWICE') this.sendWebhook(body, 0);

    return { status: HttpStatus.ACCEPTED, message: 'Payment is processing' };
  }

  async sendWebhook(body: string, delaySeconds: number): Promise<void> {
    const port = this.config.get('PORT', { infer: true });
    const secret = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true });

    for (const seconds of [delaySeconds, ...RETRY_SECONDS]) {
      await sleep(seconds * 1000, undefined, { ref: false });

      const timestamp = String(dayjs().unix());
      const response = await fetch(
        `http://localhost:${port}/${API_PREFIX}/webhooks/payment`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Timestamp': timestamp,
            'X-Signature': signWebhook(secret, timestamp, body),
          },
          body,
        },
      ).catch(() => null);

      if (response?.ok) return;
    }
  }
}
