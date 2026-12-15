import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  findPublic(category?: string) {
    const load = () =>
      this.prisma.material.findMany({
        where: { isPublic: true, ...(category ? { category } : {}) },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          category: true,
          level: true,
          type: true,
          driveUrl: true,
          youtubeUrl: true,
          publishedAt: true,
        },
      });
    if (this.realtime?.getOrSetPublicCache) {
      return this.realtime.getOrSetPublicCache(
        `library:list:${category || "ALL"}`,
        30_000,
        load,
      );
    }
    return load();
  }
}
