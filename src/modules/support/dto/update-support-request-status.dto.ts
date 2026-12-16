import { IsEnum } from 'class-validator';
import { SupportRequestStatus } from '../../../../prisma/generated/client';

export class UpdateSupportRequestStatusDto {
  @IsEnum(SupportRequestStatus)
  status: SupportRequestStatus;
}
