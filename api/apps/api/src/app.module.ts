import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ErrorLoggerModule } from '@app/common/error-logger/error-logger.module.js';
import { HttpExceptionFilter } from '@app/common/filters/http-exception.filter.js';
import { validateEnv } from '@app/common/config/env.js';
import { HealthModule } from './modules/health/health.module.js';
import { PrismaModule } from '@app/infra/prisma/prisma.module.js';
import { QueueModule } from '@app/infra/queue/queue.module.js';
import { RedisModule } from '@app/infra/redis/redis.module.js';
import { TokenModule } from '@app/infra/token/token.module.js';
import { AuthGuard } from '@app/common/guards/auth.guard.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { GatewayModule } from './modules/gateway/gateway.module.js';
import { HoldsModule } from './modules/holds/holds.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { WebhooksModule } from './modules/webhooks/webhooks.module.js';
import { RolesGuard } from '@app/common/guards/roles.guard.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    RedisModule,
    QueueModule,
    TokenModule,
    ErrorLoggerModule,
    AuthModule,
    BookingsModule,
    EventsModule,
    GatewayModule,
    HealthModule,
    HoldsModule,
    PaymentsModule,
    ReportsModule,
    WebhooksModule,
  ],
  providers: [
    // order matters: auth guard runs before roles guard
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
