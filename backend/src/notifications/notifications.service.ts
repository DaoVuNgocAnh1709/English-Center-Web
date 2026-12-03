import { Injectable } from "@nestjs/common";
import { NotificationType, Role } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeService } from "../realtime/realtime.service";

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    const unreadCount = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { ok: true, unreadCount };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { ok: true, unreadCount: 0 };
  }

  async notifyUser(
    userId: string,
    data: {
      type: NotificationType;
      title: string;
      message: string;
      link?: string | null;
    },
  ) {
    const created = await this.prisma.notification.create({
      data: {
        userId,
        type: data.type,
        title: data.title.slice(0, 160),
        message: data.message.slice(0, 400),
        link: data.link || null,
      },
    });
    this.realtime.emitToUser(userId, "NOTIFICATION_NEW", {
      notification: created,
    });
    return created;
  }

  async notifyAllStudents(data: {
    type: NotificationType;
    title: string;
    message: string;
    link?: string | null;
  }) {
    const students = await this.prisma.user.findMany({
      where: { role: Role.STUDENT, isActive: true },
      select: { id: true },
      take: 5000,
    });
    if (!students.length) return;
    const title = data.title.slice(0, 160);
    const message = data.message.slice(0, 400);
    const link = data.link || null;

    await this.prisma.notification.createMany({
      data: students.map((student) => ({
        userId: student.id,
        type: data.type,
        title,
        message,
        link,
      })),
    });

    const now = new Date().toISOString();
    for (const student of students) {
      this.realtime.emitToUser(student.id, "NOTIFICATION_NEW", {
        notification: {
          id: `rt-${Date.now()}-${student.id.slice(-4)}`,
          userId: student.id,
          type: data.type,
          title,
          message,
          link,
          isRead: false,
          createdAt: now,
        },
      });
    }
  }
}
