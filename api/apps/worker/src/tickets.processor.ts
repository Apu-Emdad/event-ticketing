import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { TICKETS_QUEUE } from '@app/infra/queue/queue.module.js';
import { TicketsService } from './tickets.service.js';

@Processor(TICKETS_QUEUE)
export class TicketsProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(TicketsProcessor.name);

  constructor(
    private readonly ticketsService: TicketsService,
    @InjectQueue(TICKETS_QUEUE) private readonly ticketsQueue: Queue,
  ) {
    super();
  }

  // also runs every minute, for payments that never reached the queue
  async onApplicationBootstrap(): Promise<void> {
    await this.ticketsQueue.upsertJobScheduler('every-minute', {
      every: 60_000,
    });
  }

  async process(): Promise<void> {
    await this.ticketsService.createTickets();
  }

  @OnWorkerEvent('failed')
  onFailed(_job: Job | undefined, error: Error): void {
    this.logger.error('Creating tickets failed', error.stack);
  }
}
