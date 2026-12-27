import { Body, Controller, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLE } from '@app/common/constants/roles.js';
import { CurrentUser } from '@app/common/decorators/current-user.decorator.js';
import { Roles } from '@app/common/decorators/roles.decorator.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { StartPaymentDto } from './payments.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiBearerAuth()
@ApiTags('Payments')
@Roles(ROLE.CUSTOMER)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  async startPayment(
    @Body() dto: StartPaymentDto,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.paymentsService.startPayment(dto, authUser);
    res.status(result.status).json(result);
  }
}
