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
  @IsString()
  @IsNotEmpty()
  eventUid: string;

  @ApiProperty({ type: [String], example: ['V1StGXR8_Z5j'] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  seatUids: string[];

  @ApiPropertyOptional({ example: 'STAGE15' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  couponCode?: string;
}
