import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ProductAiAdminController } from './product-ai-admin.controller';
import { ProductAiController } from './product-ai.controller';
import { GeminiAiService } from './gemini-ai.service';
import { ProductAiAdminService } from './product-ai-admin.service';
import { PRODUCT_AI_QUEUE, ProductAiService } from './product-ai.service';
import { ProductAiProcessor } from './product-ai.processor';
import { StorefrontProductsController } from './storefront-products.controller';
import { CosmeticChatService } from './cosmetic-chat.service';
import { GuestAssistantController } from './guest-assistant.controller';

@Module({
  imports: [PrismaModule, BullModule.registerQueue({ name: PRODUCT_AI_QUEUE })],
  controllers: [ProductAiController, ProductAiAdminController, StorefrontProductsController, GuestAssistantController],
  providers: [ProductAiService, ProductAiAdminService, GeminiAiService, ProductAiProcessor, CosmeticChatService],
  exports: [ProductAiService, CosmeticChatService],
})
export class ProductAiModule {}
