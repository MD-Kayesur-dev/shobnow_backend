import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequestWithContext } from '../../../common/interfaces/request-context.interface';
import { AdminAuth } from '../../../common/decorators/admin-auth.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { IpBlockService } from '../../../common/ip-blocks/ip-block.service';
import { BlockIpDto } from './dto/block-ip.dto';
import { QueryIpBlocksDto } from './dto/query-ip-blocks.dto';

@ApiTags('(Admin) IP Blocks')
@AdminAuth()
@Controller('admin/ip-blocks')
export class IpBlockController {
  constructor(private readonly ipBlockService: IpBlockService) {}

  @Get()
  @ApiOperation({ summary: 'List active IP blocks; includeInactive=true includes past blocks' })
  async findAll(@Query() query: QueryIpBlocksDto) {
    return this.ipBlockService.findAll(query.includeInactive === 'true');
  }

  @Get(':id/events')
  @ApiOperation({ summary: 'View block and unblock audit history for an IP record' })
  async findEvents(@Param('id', ParseUUIDPipe) id: string) {
    return this.ipBlockService.findEvents(id);
  }

  @Post()
  @ApiOperation({ summary: 'Block an IP address, optionally until an expiry time' })
  async block(
    @Body() dto: BlockIpDto,
    @CurrentUser() admin: { id: string },
    @Req() request: RequestWithContext,
  ) {
    return this.ipBlockService.block(
      dto.ipAddress,
      dto.reason,
      dto.expiresAt,
      admin.id,
      request.ip,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Unblock an IP address by its IP block record ID' })
  async unblock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: { id: string },
  ) {
    return this.ipBlockService.unblock(id, admin.id);
  }
}
