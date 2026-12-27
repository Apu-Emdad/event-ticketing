import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module.js';

// background jobs run here, in a separate process from the API
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
