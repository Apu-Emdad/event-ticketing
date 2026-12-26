import {
  Controller,
  Headers,
  Post,
  Req,
  Res,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { WebhooksService } from './webhooks.service.js';

@ApiTags('Webhooks')
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('payment')
  async handlePayment(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-timestamp') timestamp: string | undefined,
    @Headers('x-signature') signature: string | undefined,
    @Res() res: Response,
  ) {
    const result = await this.webhooksService.handlePayment(
      req.rawBody,
      timestamp,
      signature,
    );
    res.status(result.status).json(result);
  }
}
