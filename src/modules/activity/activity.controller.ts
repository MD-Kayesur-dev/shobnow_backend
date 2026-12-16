import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { CreatePageViewDto } from './dto/create-page-view.dto';

@ApiTags('Activity')
@Controller('activity')
export class ActivityController {
  @Post('pageview')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Record a website page view for authenticated or anonymous visitors',
  })
  recordPageView(@Body() dto: CreatePageViewDto) {
    return ResponseHelper.success(
      { pagePath: dto.pagePath },
      'Page view recorded',
    );
  }
}
