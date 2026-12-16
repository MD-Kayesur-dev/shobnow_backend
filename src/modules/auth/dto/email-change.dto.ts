import { IsEmail, IsString, Length } from 'class-validator';

export class RequestEmailChangeDto {
  @IsEmail()
  email: string;
}

export class VerifyEmailChangeDto extends RequestEmailChangeDto {
  @IsString()
  @Length(6, 6)
  code: string;
}
