import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { HOLDS_QUEUE, TICKETS_QUEUE } from '@app/infra/queue/queue.module.js';
import { RedisService } from '@app/infra/redis/redis.service.js';
import { AppModule } from '../../apps/api/src/app.module.js';
import { FakeRedis } from '../fakes/fake-redis.js';

// the whole API without Redis and without the queue
export const testModule = () =>
  Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisService)
    .useFactory({ factory: () => new FakeRedis() })
    .overrideProvider(getQueueToken(TICKETS_QUEUE))
    .useValue({ add: async () => null })
    .overrideProvider(getQueueToken(HOLDS_QUEUE))
    .useValue({ add: async () => null });
