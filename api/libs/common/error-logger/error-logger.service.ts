import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '@app/common/config/env.js';
import type { Result } from '@app/common/interfaces/result.interface.js';

interface LogErrorInput {
  errorMessage: string;
  errorStack: unknown;
  context: string;
}

@Injectable()
export class ErrorLoggerService {
  private readonly logger = new Logger(ErrorLoggerService.name);

  constructor(private readonly config: ConfigService<Env, true>) {}

  logError({ errorMessage, errorStack, context }: LogErrorInput): Result {
    this.logger.error(
      errorMessage,
      errorStack instanceof Error ? errorStack.stack : String(errorStack),
      context,
    );

    const isProduction =
      this.config.get('NODE_ENV', { infer: true }) === 'production';

    return {
      status: 500,
      message: errorMessage,
      // raw errors are hidden in production
      error: isProduction
        ? undefined
        : errorStack instanceof Error
          ? errorStack.message
          : String(errorStack),
      context,
    };
  }
}
