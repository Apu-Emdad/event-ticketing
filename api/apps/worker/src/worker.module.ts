import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '@app/common/config/env.js';
import { PrismaModule } from '@app/infra/prisma/prisma.module.js';
import { QueueModule } from '@app/infra/queue/queue.module.js';
import { RedisModule } from '@app/infra/redis/redis.module.js';
import { HoldsProcessor } from './holds.processor.js';
import { HoldsService } from './holds.service.js';
import { TicketsProcessor } from './tickets.processor.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    QueueModule,
    RedisModule,
  ],
  providers: [HoldsProcessor, HoldsService, TicketsProcessor, TicketsService],
})
export class WorkerModule {}
