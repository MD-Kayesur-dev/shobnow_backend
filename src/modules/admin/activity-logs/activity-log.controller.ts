import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { ActivityLogService } from './activity-log.service';
import { QueryActivityLogDto } from './dto/query-activity-log.dto';

@ApiTags('(Admin) Activity Logs')
@AdminAuth()
@Controller('admin/activity-logs')
export class ActivityLogController {
  constructor(private readonly activityLogService: ActivityLogService) {}

  @Get()
  @ApiOperation({ summary: 'List and filter user activity with pagination' })
  async findAll(@Query() query: QueryActivityLogDto) {
    return this.activityLogService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single activity record' })
  @ApiParam({ name: 'id', description: 'Activity log UUID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.activityLogService.findOne(id);
  }
}
