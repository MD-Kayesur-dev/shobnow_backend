import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminSupportController, SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({ imports: [PrismaModule], controllers: [SupportController, AdminSupportController], providers: [SupportService] })
export class SupportModule {}
