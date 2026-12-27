import { FakeRedis } from '../../../test/fakes/fake-redis.js';
import type { RedisService } from './redis.service.js';
import {
  SEAT_UPDATES_CHANNEL,
  SeatUpdatesService,
} from './seat-updates.service.js';

describe('SeatUpdatesService', () => {
  it('numbers the updates of each event one after another', async () => {
    const redis = new FakeRedis();
    const seatUpdates = new SeatUpdatesService(
      redis as unknown as RedisService,
    );
    const messages: string[] = [];
    redis.on('message', (channel: string, message: string) => {
      if (channel === SEAT_UPDATES_CHANNEL) messages.push(message);
    });

    expect(await seatUpdates.version('event-a')).toBe(0);
    seatUpdates.publish('event-a', ['C-1', 'C-2'], 'HELD');
    seatUpdates.publish('event-a', ['C-1'], 'FREE');
    seatUpdates.publish('event-b', ['A-1'], 'SOLD');
    await vi.waitFor(() => expect(messages).toHaveLength(3));

    expect(messages.map((message) => JSON.parse(message))).toEqual([
      {
        eventUid: 'event-a',
        version: 1,
        changes: [
          { seatUid: 'C-1', status: 'HELD' },
          { seatUid: 'C-2', status: 'HELD' },
        ],
      },
      {
        eventUid: 'event-a',
        version: 2,
        changes: [{ seatUid: 'C-1', status: 'FREE' }],
      },
      {
        eventUid: 'event-b',
        version: 1,
        changes: [{ seatUid: 'A-1', status: 'SOLD' }],
      },
    ]);
    expect(await seatUpdates.version('event-a')).toBe(2);
  });
});
