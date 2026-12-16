import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'John Doe', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'john.doe@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: '01625457343',
    required: false,
    description: 'Optional Bangladesh mobile number (local 01… or international +8801… format)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^(?:01[3-9]\d{8}|\+?8801[3-9]\d{8})$/, {
    message: 'phoneNumber must be a valid Bangladesh mobile number',
  })
  phoneNumber?: string;

  @ApiProperty({
    example: 'BeautyShop123!',
    minLength: 8,
    description: 'At least 8 characters with uppercase, lowercase, a number, and a symbol',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/[a-z]/, { message: 'password must include a lowercase letter' })
  @Matches(/[A-Z]/, { message: 'password must include an uppercase letter' })
  @Matches(/\d/, { message: 'password must include a number' })
  @Matches(/[^A-Za-z0-9\s]/, { message: 'password must include a symbol' })
  password: string;

  @ApiProperty({ example: 'BeautyShop123!', minLength: 8 })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(72)
  confirmPassword: string;
}
