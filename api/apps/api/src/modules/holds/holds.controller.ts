import { Body, Controller, Headers, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLE } from '@app/common/constants/roles.js';
import { CurrentUser } from '@app/common/decorators/current-user.decorator.js';
import { Roles } from '@app/common/decorators/roles.decorator.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { CreateHoldDto } from './holds.dto.js';
import { HoldsService } from './holds.service.js';

@ApiBearerAuth()
@ApiTags('Holds')
@Roles(ROLE.CUSTOMER)
@Controller('holds')
export class HoldsController {
  constructor(private readonly holdsService: HoldsService) {}

  @Post()
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  async createHold(
    @Body() dto: CreateHoldDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.holdsService.createHold(
      dto,
      idempotencyKey,
      authUser,
    );
    res.status(result.status).json(result);
  }
}
