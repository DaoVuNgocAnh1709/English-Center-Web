import { Controller, Get, Optional } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RedisService } from "./redis/redis.service";

@ApiTags("system")
@Controller("health")
export class HealthController {
  constructor(@Optional() private readonly redis?: RedisService) {}

  @Get()
  check() {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
      cache: this.redis?.isReady() ? "redis" : "memory",
    };
  }
}

