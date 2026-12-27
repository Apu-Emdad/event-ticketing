import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '@app/common/config/env.js';

export const TICKETS_QUEUE = 'tickets';
export const HOLDS_QUEUE = 'holds';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: {
          host: config.get('REDIS_HOST', { infer: true }),
          port: config.get('REDIS_PORT', { infer: true }),
          db: config.get('REDIS_DB', { infer: true }),
        },
        defaultJobOptions: { removeOnComplete: true, removeOnFail: 100 },
      }),
    }),
    BullModule.registerQueue({ name: TICKETS_QUEUE }, { name: HOLDS_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
