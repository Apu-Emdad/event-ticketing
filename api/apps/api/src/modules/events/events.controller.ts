import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '@app/common/decorators/current-user.decorator.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { EventsService } from './events.service.js';

@ApiBearerAuth()
@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  async getEvents(@CurrentUser() authUser: AuthUser, @Res() res: Response) {
    const result = await this.eventsService.getEvents(authUser);
    res.status(result.status).json(result);
  }

  @Get(':uid/seat-map')
  async getSeatMap(
    @Param('uid') uid: string,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.eventsService.getSeatMap(uid, authUser);
    res.status(result.status).json(result);
  }
}
