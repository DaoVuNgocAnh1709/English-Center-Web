import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { CourseStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  findPublished() {
    const load = () =>
      this.prisma.course.findMany({
        where: { status: CourseStatus.PUBLISHED },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          slug: true,
          title: true,
          ageRange: true,
          summary: true,
          level: true,
          duration: true,
          thumbnailUrl: true,
        },
      });
    if (this.realtime?.getOrSetPublicCache) {
      return this.realtime.getOrSetPublicCache("courses:list", 60_000, load);
    }
    return load();
  }

  async findOnePublished(slug: string) {
    const load = async () => {
      const course = await this.prisma.course.findFirst({
        where: { slug, status: CourseStatus.PUBLISHED },
        include: {
          lessons: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              summary: true,
              sortOrder: true,
              isPreview: true,
              youtubeUrl: true,
            },
          },
        },
      });
      if (!course) throw new NotFoundException("Không tìm thấy khóa học.");
      return course;
    };
    if (this.realtime?.getOrSetPublicCache) {
      return this.realtime.getOrSetPublicCache(`courses:slug:${slug}`, 60_000, load);
    }
    return load();
  }
}

