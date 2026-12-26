import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ErrorLoggerModule } from './common/error-logger/error-logger.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { ErrorMessageInterceptor } from './common/interceptors/error-message.interceptor.js';
import { validateEnv } from './config/env.js';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { TokenModule } from './infra/token/token.module.js';
import { AuthGuard } from './common/guards/auth.guard.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { GatewayModule } from './modules/gateway/gateway.module.js';
import { HoldsModule } from './modules/holds/holds.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { WebhooksModule } from './modules/webhooks/webhooks.module.js';
import { RolesGuard } from './common/guards/roles.guard.js';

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
    TokenModule,
    ErrorLoggerModule,
    AuthModule,
    BookingsModule,
    GatewayModule,
    HoldsModule,
    PaymentsModule,
    ReportsModule,
    WebhooksModule,
  ],
  controllers: [HealthController],
  providers: [
    // order matters: auth guard runs before roles guard
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: ErrorMessageInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
