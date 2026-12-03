import { Controller, MessageEvent, Req, Sse, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { Observable } from "rxjs";
import { AccessPayload } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RealtimeService } from "./realtime.service";

@Controller("realtime")
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse("public")
  publicEvents(): Observable<MessageEvent> {
    return this.realtime.publicStream();
  }

  @Sse("me")
  @UseGuards(JwtAuthGuard)
  myEvents(
    @CurrentUser() user: AccessPayload,
    @Req() _req: Request,
  ): Observable<MessageEvent> {
    void _req;
    return this.realtime.userStream(user.sub, user.sessionId);
  }
}
