import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { ErrorLogService } from './error-log.service';
import { QueryErrorLogDto } from './dto/query-error-log.dto';

@ApiTags('(Admin) Error Logs')
@AdminAuth()
@Controller('admin/error-logs')
export class ErrorLogController {
  constructor(private readonly errorLogService: ErrorLogService) {}

  @Get()
  @ApiOperation({
    summary: 'List and filter application errors with pagination',
  })
  async findAll(@Query() query: QueryErrorLogDto) {
    return this.errorLogService.findAll(query);
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'Get error details using its response requestId' })
  @ApiParam({
    name: 'requestId',
    description: 'requestId returned in error response',
  })
  async findOne(@Param('requestId', ParseUUIDPipe) requestId: string) {
    return this.errorLogService.findByRequestId(requestId);
  }
}
