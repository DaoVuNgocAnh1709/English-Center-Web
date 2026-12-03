import { Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { AccessPayload } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AccessPayload) {
    return this.notifications.listForUser(user.sub);
  }

  @Patch("read-all")
  markAllRead(@CurrentUser() user: AccessPayload) {
    return this.notifications.markAllRead(user.sub);
  }

  @Patch(":id/read")
  markRead(@CurrentUser() user: AccessPayload, @Param("id") id: string) {
    return this.notifications.markRead(user.sub, id);
  }
}
