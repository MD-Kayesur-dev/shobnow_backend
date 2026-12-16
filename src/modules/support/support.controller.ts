import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { AdminSupportRequestsQueryDto } from './dto/admin-support-requests-query.dto';
import { CreateSupportRequestDto } from './dto/create-support-request.dto';
import { UpdateSupportRequestStatusDto } from './dto/update-support-request-status.dto';
import { SupportService } from './support.service';

@ApiTags('Customer Support')
@Controller('support/requests')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Submit a customer support request for the admin team' })
  create(@Body() dto: CreateSupportRequestDto) {
    return this.support.create(dto);
  }
}

@ApiTags('Admin Support')
@AdminAuth()
@Controller('admin/support/requests')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'Search and filter customer support requests' })
  list(@Query() query: AdminSupportRequestsQueryDto) {
    return this.support.list(query);
  }

  @Patch(':requestId/status')
  @ApiOperation({ summary: 'Update a support request workflow status' })
  updateStatus(@Param('requestId', ParseUUIDPipe) requestId: string, @Body() dto: UpdateSupportRequestStatusDto) {
    return this.support.updateStatus(requestId, dto);
  }
}
