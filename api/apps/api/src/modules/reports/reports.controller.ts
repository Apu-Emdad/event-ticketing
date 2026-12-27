import { Controller, Get, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLE } from '@app/common/constants/roles.js';
import { CurrentUser } from '@app/common/decorators/current-user.decorator.js';
import { Roles } from '@app/common/decorators/roles.decorator.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { ReportsService } from './reports.service.js';

// the role covers every report route
@ApiBearerAuth()
@ApiTags('Reports')
@Roles(ROLE.ORGANIZER)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('events')
  async getMyEvents(@CurrentUser() authUser: AuthUser, @Res() res: Response) {
    const result = await this.reportsService.getMyEvents(authUser);
    res.status(result.status).json(result);
  }
}
