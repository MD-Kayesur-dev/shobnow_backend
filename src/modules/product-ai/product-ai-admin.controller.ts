import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min, MaxLength } from 'class-validator';
import { memoryStorage } from 'multer';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { ProductAiAdminService } from './product-ai-admin.service';
import { ProductAiService } from './product-ai.service';
import { UpsertCosmeticDetailDto, UpsertJewelryDetailDto } from './dto/product-ai.dto';

class TryOnAssetStatusDto {
  @IsBoolean() isApproved: boolean;
  @IsBoolean() isActive: boolean;
}

class TryOnAssetUploadFieldsDto {
  @IsOptional() @IsString() @MaxLength(150) assetName?: string;
  @IsOptional() @IsUUID() variantId?: string;
}

class UpdateAiStudioSettingsDto {
  @IsBoolean() isEnabled: boolean;
  @IsArray() @ArrayMaxSize(7) @IsIn(['EARRING', 'RING', 'NECKLACE', 'PENDANT', 'BRACELET', 'ANKLET', 'WATCH'], { each: true }) supportedCategories: string[];
  @IsInt() @Min(1) @Max(100) dailyGenerationLimit: number;
  @IsInt() @Min(1) @Max(90) generatedImageRetentionDays: number;
}

@ApiTags('(Admin) Product AI data')
@ApiBearerAuth()
@AdminAuth()
@Controller('admin')
export class ProductAiAdminController {
  constructor(
    private readonly adminService: ProductAiAdminService,
    private readonly aiService: ProductAiService,
  ) {}

  @Get('ai/try-on/dashboard')
  @ApiOperation({ summary: 'Review AI Try-On provider readiness, settings, and aggregated usage analytics' })
  async getTryOnDashboard() {
    return this.adminService.getTryOnDashboard();
  }

  @Patch('ai/try-on/settings')
  @ApiOperation({ summary: 'Configure AI Try-On availability, supported jewelry categories, user quota, and image retention' })
  async updateTryOnSettings(@Body() dto: UpdateAiStudioSettingsDto) {
    return this.adminService.updateTryOnSettings(dto);
  }

  @Put('products/:id/cosmetics')
  @ApiOperation({ summary: 'Create or replace cosmetics, ingredient, compatibility, and warning data' })
  async upsertCosmetics(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertCosmeticDetailDto) {
    return this.adminService.upsertCosmetic(id, dto);
  }

  @Get('products/:id/cosmetics')
  @ApiOperation({ summary: 'Get cosmetics, ingredient, compatibility, and warning data for a product' })
  async getCosmetics(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getCosmetic(id);
  }

  @Put('products/:id/jewelry')
  @ApiOperation({ summary: 'Create or replace jewelry material, gemstone, size, and measurement data' })
  async upsertJewelry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertJewelryDetailDto) {
    return this.adminService.upsertJewelry(id, dto);
  }

  @Get('products/:id/jewelry')
  @ApiOperation({ summary: 'Get jewelry material, gemstone, size, and measurement data for a product' })
  async getJewelry(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getJewelry(id);
  }

  @Post('products/:id/try-on-assets')
  @UseInterceptors(FileInterceptor('image', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => {
      if (!['image/jpeg', 'image/png'].includes(file.mimetype)) return callback(new BadRequestException('Only JPEG and PNG images are accepted'), false);
      callback(null, true);
    },
  }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['image'], properties: {
    assetName: { type: 'string', example: 'Front view' },
    variantId: { type: 'string', format: 'uuid', description: 'Optional exact product variation.' },
    image: { type: 'string', format: 'binary' },
  } } })
  @ApiOperation({ summary: 'Upload a private reference image for a jewelry product; admin approval is required before use' })
  async uploadTryOnAsset(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() fields: TryOnAssetUploadFieldsDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.adminService.addTryOnAsset(id, file, fields.assetName, fields.variantId);
  }

  @Get('products/:id/try-on-assets')
  @ApiOperation({ summary: 'List private jewelry reference assets and their review status' })
  async listTryOnAssets(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.listTryOnAssets(id);
  }

  @Patch('jewelry-try-on-assets/:assetId')
  @ApiOperation({ summary: 'Approve/deactivate a private jewelry reference asset' })
  async updateTryOnAsset(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: TryOnAssetStatusDto,
  ) {
    return this.adminService.setTryOnAssetStatus(assetId, dto.isApproved, dto.isActive);
  }

  @Post('products/:id/ai-index')
  @ApiOperation({ summary: 'Generate/update a 768-dimension Gemini product embedding for pgvector search' })
  async reindexProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.aiService.reindexProduct(id);
  }
}
