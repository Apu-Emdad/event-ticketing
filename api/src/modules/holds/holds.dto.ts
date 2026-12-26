import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateHoldDto {
  @ApiProperty({ example: 'V1StGXR8_Z5j' })
  @IsString({ message: 'Event must be a string' })
  @IsNotEmpty({ message: 'Event is required' })
  eventUid: string;

  @ApiProperty({ type: [String], example: ['V1StGXR8_Z5j'] })
  @IsArray({ message: 'Seats must be a list' })
  @ArrayNotEmpty({ message: 'Select at least one seat' })
  @ArrayUnique({ message: 'The same seat is selected twice' })
  @IsString({ each: true, message: 'Each seat must be a string' })
  seatUids: string[];

  @ApiPropertyOptional({ example: 'STAGE15' })
  @IsOptional()
  @IsString({ message: 'Coupon must be a string' })
  @MaxLength(50, { message: 'Coupon must be at most 50 characters' })
  couponCode?: string;
}
