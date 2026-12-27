import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ROLE } from '@app/common/constants/roles.js';
import { CurrentUser } from '@app/common/decorators/current-user.decorator.js';
import { Roles } from '@app/common/decorators/roles.decorator.js';
import type { AuthUser } from '@app/common/interfaces/auth-user.interface.js';
import { BookingsQueryDto, CancelSeatsDto } from './bookings.dto.js';
import { BookingsService } from './bookings.service.js';

@ApiBearerAuth()
@ApiTags('Bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @Roles(ROLE.CUSTOMER)
  async getMyBookings(
    @Query() query: BookingsQueryDto,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.bookingsService.getMyBookings(query, authUser);
    res.status(result.status).json(result);
  }

  @Get(':uid')
  async getBooking(
    @Param('uid') uid: string,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.bookingsService.getBooking(uid, authUser);
    res.status(result.status).json(result);
  }

  @Post(':uid/cancel')
  @Roles(ROLE.CUSTOMER)
  async cancelSeats(
    @Param('uid') uid: string,
    @Body() dto: CancelSeatsDto,
    @CurrentUser() authUser: AuthUser,
    @Res() res: Response,
  ) {
    const result = await this.bookingsService.cancelSeats(uid, dto, authUser);
    res.status(result.status).json(result);
  }
}
