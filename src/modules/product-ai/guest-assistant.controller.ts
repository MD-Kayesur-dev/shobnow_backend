import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  SetMetadata,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CosmeticChatDto } from './dto/product-ai.dto';
import { CosmeticChatService } from './cosmetic-chat.service';

@ApiTags('Shopping Assistant (guest)')
@Controller('assistant')
export class GuestAssistantController {
  constructor(private readonly cosmeticChat: CosmeticChatService) {}

  @Post('chat')
  @SetMetadata('skipIpBlockCheck', true)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
          return callback(new BadRequestException('Only JPEG, PNG, or WebP photos are accepted'), false);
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
        message: { type: 'string', maxLength: 2000 },
        history: { type: 'string', description: 'JSON array of up to 8 recent user/assistant turns.' },
        age: { type: 'integer', minimum: 13, maximum: 120 },
        skinType: { type: 'string', maxLength: 80 },
        photoConsent: { type: 'boolean', description: 'Must be true when photo is uploaded.' },
        photo: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Temporary guest beauty chat. Guest messages and sessions are not stored.' })
  async chat(@Body() dto: CosmeticChatDto, @UploadedFile() photo?: Express.Multer.File) {
    return this.cosmeticChat.chat(null, dto, photo);
  }

  @Post('transcribe')
  @SetMetadata('skipIpBlockCheck', true)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 4 } })
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!file.mimetype.toLowerCase().startsWith('audio/')) {
          return callback(new BadRequestException('Please send a supported audio recording'), false);
        }
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['audio'], properties: { audio: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Transcribe a user-recorded voice message without storing the audio.' })
  async transcribe(@UploadedFile() audio?: Express.Multer.File) {
    if (!audio) throw new BadRequestException('Record a voice message first');
    const mimeType = audio.mimetype.split(';', 1)[0].trim().toLowerCase();
    const transcript = await this.cosmeticChat.transcribeSpeech(audio.buffer, mimeType);
    return { transcript };
  }
}
