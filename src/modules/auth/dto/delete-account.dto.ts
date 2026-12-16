import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({
    example: 'currentPassword123',
    description: 'Confirm account ownership with the current password',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  currentPassword: string;
}
