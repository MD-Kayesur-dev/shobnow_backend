import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { RequestWithContext } from '../../common/interfaces/request-context.interface';
import {
  CosmeticChatDto,
  CosmeticSearchDto,
  SaveLookDto,
  SavedLooksQueryDto,
  TryOnOutfitMode,
  TryOnRequestDto,
  UpdateSavedLookFavoriteDto,
} from './dto/product-ai.dto';
import { ProductAiService } from './product-ai.service';
import { CosmeticChatService } from './cosmetic-chat.service';

@ApiTags('Product AI (authenticated customers)')
@ApiBearerAuth()
@Controller('ai')
export class ProductAiController {
  constructor(
    private readonly service: ProductAiService,
    private readonly cosmeticChat: CosmeticChatService,
  ) {}

  @Get('cosmetics/chat/greeting')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Get the cosmetics assistant welcome message; login required',
  })
  async cosmeticsChatGreeting() {
    return this.cosmeticChat.greeting();
  }

  @Post('cosmetics/chat')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
        ) {
          return callback(
            new BadRequestException(
              'Only JPEG, PNG, or WebP photos are accepted',
            ),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          maxLength: 2000,
          example:
            'I have oily sensitive skin and occasional acne. What would you recommend?',
        },
        sessionId: {
          type: 'string',
          format: 'uuid',
          description: 'Omit to start a new chat.',
        },
        age: {
          type: 'integer',
          minimum: 13,
          maximum: 120,
          description: 'Optional; never inferred from the photo.',
        },
        skinType: { type: 'string', example: 'oily' },
        photoConsent: {
          type: 'boolean',
          description: 'Must be true when photo is uploaded.',
        },
        photo: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({
    summary:
      'Chat with the cosmetics assistant; uses active catalog data and returns recommended product IDs only',
  })
  async cosmeticsChat(
    @CurrentUser() user: { id: string },
    @Body() dto: CosmeticChatDto,
    @UploadedFile() photo?: Express.Multer.File,
  ) {
    return this.cosmeticChat.chat(user.id, dto, photo);
  }

  @Get('cosmetics/chat/sessions')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List your cosmetics assistant chat sessions' })
  async listCosmeticsChatSessions(@CurrentUser() user: { id: string }) {
    return this.cosmeticChat.listSessions(user.id);
  }

  @Get('cosmetics/chat/sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Get messages from your own cosmetics assistant session',
  })
  async getCosmeticsChatSession(
    @CurrentUser() user: { id: string },
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.cosmeticChat.getSession(user.id, sessionId);
  }

  @Delete('cosmetics/chat/sessions/:sessionId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Delete your cosmetics assistant chat and its stored messages',
  })
  async deleteCosmeticsChatSession(
    @CurrentUser() user: { id: string },
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.cosmeticChat.deleteSession(user.id, sessionId);
  }

  @Post('cosmetics/search')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Search and recommend active cosmetics for the signed-in user',
  })
  async searchCosmetics(
    @CurrentUser() user: { id: string },
    @Body() dto: CosmeticSearchDto,
  ) {
    return this.service.searchCosmetics(user.id, dto);
  }

  @Post('jewelry/try-on')
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { ttl: 60_000, limit: 2 } })
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
          return callback(
            new BadRequestException('Only JPEG and PNG photos are accepted'),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['productId', 'consent', 'photo'],
      properties: {
        productId: { type: 'string', format: 'uuid' },
        variantId: { type: 'string', format: 'uuid' },
        consent: { type: 'boolean', example: true },
        outfitMode: {
          type: 'string',
          enum: Object.values(TryOnOutfitMode),
          default: TryOnOutfitMode.PRESERVE_OUTFIT,
        },
        photo: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({
    summary:
      'Validate the jewelry placement area, then queue a private try-on with the original face preserved as closely as possible',
  })
  @ApiResponse({
    status: 202,
    description: 'Try-on queued; poll the returned statusUrl',
  })
  async startTryOn(
    @CurrentUser() user: { id: string } | null,
    @Req() request: RequestWithContext,
    @Body() dto: TryOnRequestDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.service.startJewelryTryOn(user?.id ?? null, request.deviceId ?? '', dto, file);
  }

  @Get('jewelry/try-on/:sessionId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Get the signed-in user’s try-on processing status and private image IDs',
  })
  async getTryOn(
    @CurrentUser() user: { id: string } | null,
    @Req() request: RequestWithContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.service.getTryOn(user?.id ?? null, request.deviceId ?? '', sessionId);
  }

  @Delete('jewelry/try-on/:sessionId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Permanently remove your try-on source photo, generated images, and saved copies',
  })
  async deleteTryOn(
    @CurrentUser() user: { id: string } | null,
    @Req() request: RequestWithContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.service.deleteTryOn(user?.id ?? null, request.deviceId ?? '', sessionId);
  }

  @Get('jewelry/try-on/:sessionId/images/:imageId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Stream a try-on image only to its owner; response is private/no-store',
  })
  async streamImage(
    @CurrentUser() user: { id: string } | null,
    @Req() request: RequestWithContext,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Res() response: Response,
  ) {
    const file = await this.service.streamTryOnImage(
      user?.id ?? null,
      request.deviceId ?? '',
      sessionId,
      imageId,
    );
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Disposition', 'inline');
    response.setHeader('Cache-Control', 'private, no-store, max-age=0');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.send(file.bytes);
  }

  @Post('saved-looks')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Save one of your own generated jewelry looks' })
  async saveLook(
    @CurrentUser() user: { id: string },
    @Body() dto: SaveLookDto,
  ) {
    return this.service.saveLook(user.id, dto);
  }

  @Get('saved-looks')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List the signed-in user’s saved looks' })
  async listSavedLooks(
    @CurrentUser() user: { id: string },
    @Query() query: SavedLooksQueryDto,
  ) {
    return this.service.listSavedLooks(user.id, query);
  }

  @Patch('saved-looks/:id/favorite')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Mark or unmark one of your saved try-on looks as a favorite' })
  async setSavedLookFavorite(
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSavedLookFavoriteDto,
  ) {
    return this.service.setSavedLookFavorite(user.id, id, dto.isFavorite);
  }

  @Delete('saved-looks/:id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Remove a saved look owned by the signed-in user' })
  async deleteSavedLook(
    @CurrentUser() user: { id: string },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteSavedLook(user.id, id);
  }
}
