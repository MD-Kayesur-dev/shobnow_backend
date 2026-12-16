import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  @IsString()
  @IsNotEmpty()
  resetToken: string;

  @ApiProperty({
    example: 'ShopNow123!',
    minLength: 8,
    maxLength: 72,
    description: 'At least 8 characters with uppercase, lowercase, a number, and a symbol',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/[a-z]/, { message: 'newPassword must include a lowercase letter' })
  @Matches(/[A-Z]/, { message: 'newPassword must include an uppercase letter' })
  @Matches(/\d/, { message: 'newPassword must include a number' })
  @Matches(/[^A-Za-z0-9\s]/, { message: 'newPassword must include a symbol' })
  newPassword: string;
}
