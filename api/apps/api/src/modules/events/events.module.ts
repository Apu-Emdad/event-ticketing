import { Module } from '@nestjs/common';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { SeatsGateway } from './seats.gateway.js';

@Module({
  controllers: [EventsController],
  providers: [EventsService, SeatsGateway],
})
export class EventsModule {}
