import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service.js';

export const SEAT_UPDATES_CHANNEL = 'seat-updates';

export type SeatStatus = 'FREE' | 'HELD' | 'SOLD';

const versionKey = (eventUid: string) => `seat-map:version:${eventUid}`;

@Injectable()
export class SeatUpdatesService {
  private readonly logger = new Logger(SeatUpdatesService.name);

  constructor(private readonly redis: RedisService) {}

  // each update gets the next number, so a browser can see that it missed one
  publish(eventUid: string, seatUids: string[], status: SeatStatus) {
    this.redis
      .incr(versionKey(eventUid))
      .then((version) =>
        this.redis.publish(
          SEAT_UPDATES_CHANNEL,
          JSON.stringify({
            eventUid,
            version,
            changes: seatUids.map((seatUid) => ({ seatUid, status })),
          }),
        ),
      )
      .catch((error: Error) =>
        this.logger.error('Sending a seat update failed', error.stack),
      );
  }

  async version(eventUid: string) {
    return Number(await this.redis.get(versionKey(eventUid)));
  }
}
