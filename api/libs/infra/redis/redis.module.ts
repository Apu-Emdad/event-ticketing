import { Global, Module } from '@nestjs/common';
import { RateLimitService } from './rate-limit.service.js';
import { RedisService } from './redis.service.js';
import { SeatUpdatesService } from './seat-updates.service.js';

@Global()
@Module({
  providers: [RedisService, RateLimitService, SeatUpdatesService],
  exports: [RedisService, RateLimitService, SeatUpdatesService],
})
export class RedisModule {}
