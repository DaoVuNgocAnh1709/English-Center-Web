import { Global, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { NotificationsController } from "../notifications/notifications.controller";
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimeController } from "./realtime.controller";
import { RealtimeService } from "./realtime.service";

@Global()
@Module({
  imports: [AuthModule],
  controllers: [RealtimeController, NotificationsController],
  providers: [RealtimeService, NotificationsService],
  exports: [RealtimeService, NotificationsService],
})
export class RealtimeModule {}
