import { IsIn, IsOptional } from 'class-validator';

export class QueryIpBlocksDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  includeInactive?: string;
}
