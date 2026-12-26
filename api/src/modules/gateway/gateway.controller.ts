import { Body, Controller, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLE } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { PayDto } from './gateway.dto.js';
import { GatewayService } from './gateway.service.js';

@ApiBearerAuth()
@ApiTags('Fake payment gateway')
@Roles(ROLE.CUSTOMER)
@Controller('gateway')
export class GatewayController {
  constructor(private readonly gatewayService: GatewayService) {}

  @Post('pay')
  async pay(@Body() dto: PayDto, @Res() res: Response) {
    const result = await this.gatewayService.pay(dto);
    res.status(result.status).json(result);
  }
}
