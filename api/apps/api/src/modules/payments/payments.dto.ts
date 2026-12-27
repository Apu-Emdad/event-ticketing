import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class StartPaymentDto {
  @ApiProperty({ example: 'V1StGXR8_Z5j' })
  @IsString()
  @IsNotEmpty()
  bookingUid: string;
}
