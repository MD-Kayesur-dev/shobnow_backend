import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ActivityLogsModule } from '../admin/activity-logs/activity-logs.module';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { ActivityController } from './activity.controller';

@Module({
  imports: [AuthModule, ActivityLogsModule],
  controllers: [ActivityController],
  providers: [OptionalJwtAuthGuard],
})
export class ActivityModule {}
