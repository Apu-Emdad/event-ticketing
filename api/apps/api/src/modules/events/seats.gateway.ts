import { Logger, OnModuleDestroy } from '@nestjs/common';
import { OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import type { Redis } from 'ioredis';
import type { Server } from 'socket.io';
import { RedisService } from '@app/infra/redis/redis.service.js';
import { SEAT_UPDATES_CHANNEL } from '@app/infra/redis/seat-updates.service.js';
import { EventsService } from './events.service.js';

@WebSocketGateway()
export class SeatsGateway implements OnGatewayInit, OnModuleDestroy {
  private readonly logger = new Logger(SeatsGateway.name);
  private readonly subscriber: Redis;

  constructor(
    private readonly eventsService: EventsService,
    redis: RedisService,
  ) {
    this.subscriber = redis.duplicate();
  }

  afterInit(server: Server) {
    // a wrong token or event fails the handshake, the browser gets connect_error
    server.use((socket, next) => {
      this.eventsService
        .seatMapRoom(socket.handshake.auth)
        .then(async (eventUid) => {
          await socket.join(eventUid);
          next();
        })
        .catch((error: Error) => next(error));
    });

    // updates come through redis, from every API process and the worker
    this.subscriber.on('message', (_channel: string, message: string) => {
      const update = JSON.parse(message) as { eventUid: string };
      server.to(update.eventUid).emit('seats', update);
    });
    this.subscriber
      .subscribe(SEAT_UPDATES_CHANNEL)
      .catch((error: Error) =>
        this.logger.error('Listening for seat updates failed', error.stack),
      );
  }

  onModuleDestroy() {
    this.subscriber.disconnect();
  }
}
