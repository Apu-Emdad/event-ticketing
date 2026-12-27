import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { HOLDS_QUEUE } from '@app/infra/queue/queue.module.js';
import { HoldsService } from './holds.service.js';

// runs when a hold ends, so open seat maps show the seats free again
@Processor(HOLDS_QUEUE)
export class HoldsProcessor extends WorkerHost {
  private readonly logger = new Logger(HoldsProcessor.name);

  constructor(private readonly holdsService: HoldsService) {
    super();
  }

  async process(job: Job<{ bookingUid: string }>): Promise<void> {
    await this.holdsService.expireHold(job.data.bookingUid);
  }

  @OnWorkerEvent('failed')
  onFailed(_job: Job | undefined, error: Error): void {
    this.logger.error('Ending a hold failed', error.stack);
  }
}
