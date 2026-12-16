import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { PromoBarService } from './promo-bar.service';
import { SavePromoBarDto } from './dto/save-promo-bar.dto';

@ApiTags('Promo Bar')
@Controller('promo-bar')
export class PublicPromoBarController {
  constructor(private readonly promoBarService: PromoBarService) {}

  @Get()
  @ApiOperation({ summary: 'Get the currently active promotional strip for the storefront' })
  @ApiResponse({ status: 200, description: 'Returns the active promo bar or null when hidden' })
  findPublic() {
    return this.promoBarService.findPublic();
  }
}

@ApiTags('Admin Promo Bar')
@AdminAuth()
@Controller('admin/promo-bar')
export class AdminPromoBarController {
  constructor(private readonly promoBarService: PromoBarService) {}

  @Get()
  @ApiOperation({ summary: 'Get the saved promotional strip settings' })
  findAdmin() {
    return this.promoBarService.findAdmin();
  }

  @Put()
  @ApiOperation({ summary: 'Create or update the single promotional strip' })
  save(@Body() dto: SavePromoBarDto) {
    return this.promoBarService.save(dto);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete the saved promotional strip' })
  delete() {
    return this.promoBarService.delete();
  }
}
