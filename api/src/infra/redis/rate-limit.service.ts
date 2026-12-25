import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from './redis.service.js';

interface RateLimitInput {
  action: string;
  keys: string[];
  limit: number;
  windowSeconds: number;
  message: string;
}

@Injectable()
export class RateLimitService {
  constructor(private readonly redis: RedisService) {}

  async hit({
    action,
    keys,
    limit,
    windowSeconds,
    message,
  }: RateLimitInput): Promise<void> {
    for (const key of keys) {
      const redisKey = `rate:${action}:${key}`;
      const count = await this.redis.incr(redisKey);
      // first hit starts the window
      if (count === 1) await this.redis.expire(redisKey, windowSeconds);
      if (count > limit) {
        throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
      }
    }
  }
}
