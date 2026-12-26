import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

const ACTIONS = ['SUCCEED', 'FAIL', 'SUCCEED_TWICE', 'SUCCEED_LATE'] as const;

export class PayDto {
  @ApiProperty({ example: 'PAY-1001' })
  @IsString()
  @IsNotEmpty()
  paymentRef: string;

  @ApiProperty({ enum: ACTIONS })
  @IsIn(ACTIONS)
  action: (typeof ACTIONS)[number];
}
