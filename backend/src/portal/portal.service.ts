import { Injectable } from "@nestjs/common";
import { AttemptStatus, QuestionKind, Role } from "@prisma/client";
import { AccessPayload } from "../auth/auth.types";
import { isScoringAnswerMatch } from "../content/content.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PortalService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(payload: AccessPayload) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: payload.sub },
      select: { id: true, email: true, fullName: true, role: true },
    });

    if (user.role === Role.STUDENT) {
      const [enrollments, attempts] = await Promise.all([
        this.prisma.enrollment.findMany({
          where: { userId: user.id },
          include: {
            course: {
              select: {
                slug: true,
                title: true,
                ageRange: true,
                lessons: {
                  orderBy: { sortOrder: "asc" },
                  select: {
                    id: true,
                    title: true,
                    summary: true,
                    driveUrl: true,
                    youtubeUrl: true,
                  },
                },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
        }),
        this.prisma.examAttempt.findMany({
          where: { userId: user.id },
          include: {
            exam: {
              select: {
                id: true,
                slug: true,
                title: true,
                grade: true,
                durationMinutes: true,
                showAnswers: true,
                questions: {
                  orderBy: { position: "asc" },
                  select: {
                    position: true,
                    kind: true,
                    taskType: true,
                    answer: true,
                    explanation: true,
                    content: true,
                    points: true,
                  },
                },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 25,
        }),
      ]);

      const nowMs = Date.now();
      const activeDrafts = attempts
        .filter((item) => item.status === AttemptStatus.DRAFT)
        .map((item) => {
          const durationSec = Math.max(1, item.exam.durationMinutes || 45) * 60;
          const startedAtMs = item.createdAt.getTime();
          const elapsedSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
          const remainingSeconds = Math.max(0, durationSec - elapsedSec);
          const rawAnswers =
            item.answers && typeof item.answers === "object" && !Array.isArray(item.answers)
              ? (item.answers as Record<string, string>)
              : {};
          const answeredCount = Object.values(rawAnswers).filter((v) =>
            String(v || "").trim(),
          ).length;
          return {
            attemptId: item.id,
            examSlug: item.exam.slug,
            examTitle: item.exam.title,
            grade: item.exam.grade,
            answeredCount,
            totalQuestions: item.exam.questions.length,
            remainingSeconds,
            updatedAt: item.updatedAt,
          };
        })
        .filter((draft) => draft.remainingSeconds > 0)
        .slice(0, 5);

      const completed = attempts.filter(
        (item) =>
          item.status === AttemptStatus.SUBMITTED ||
          item.status === AttemptStatus.GRADED,
      );

      const recentAttempts = completed.slice(0, 12).map((item) => {
        const percent =
          item.possible > 0
            ? Math.round((item.earned / item.possible) * 100)
            : 0;
        return {
          id: item.id,
          examSlug: item.exam.slug,
          examTitle: item.exam.title,
          grade: item.exam.grade,
          earned: item.earned,
          possible: item.possible,
          percent,
          status: item.status,
          submittedAt: item.submittedAt || item.updatedAt,
        };
      });

      const skillStats = new Map<string, { correct: number; total: number }>();
      const mistakes: {
        id: string;
        examSlug: string;
        examTitle: string;
        position: number;
        taskType: string;
        content: string;
        studentAnswer: string;
        correctAnswer: string;
        explanation: string | null;
      }[] = [];

      for (const attempt of completed) {
        const rawAnswers =
          attempt.answers &&
          typeof attempt.answers === "object" &&
          !Array.isArray(attempt.answers)
            ? (attempt.answers as Record<string, string>)
            : {};

        for (const question of attempt.exam.questions) {
          if (question.kind === QuestionKind.ESSAY || !question.answer) continue;
          const studentAns = String(rawAnswers[String(question.position)] || "").trim();
          const correct = isScoringAnswerMatch(
            studentAns,
            question.answer,
            question.kind,
            question.taskType,
          );
          const stat = skillStats.get(question.taskType) || { correct: 0, total: 0 };
          stat.total += 1;
          if (correct) stat.correct += 1;
          skillStats.set(question.taskType, stat);

          if (
            !correct &&
            attempt.exam.showAnswers !== false &&
            mistakes.length < 20
          ) {
            mistakes.push({
              id: `${attempt.id}-${question.position}`,
              examSlug: attempt.exam.slug,
              examTitle: attempt.exam.title,
              position: question.position,
              taskType: question.taskType,
              content: (question.content || `Câu ${question.position}`).slice(0, 280),
              studentAnswer: studentAns || "(Chưa trả lời)",
              correctAnswer: question.answer,
              explanation: question.explanation || null,
            });
          }
        }
      }

      const skillBreakdown = Array.from(skillStats.entries())
        .map(([taskType, stat]) => ({
          taskType,
          correct: stat.correct,
          total: stat.total,
          accuracyPercent: stat.total
            ? Math.round((stat.correct / stat.total) * 100)
            : 0,
        }))
        .sort((a, b) => a.accuracyPercent - b.accuracyPercent);

      const averageScorePercent = recentAttempts.length
        ? Math.round(
            recentAttempts.reduce((sum, item) => sum + item.percent, 0) /
              recentAttempts.length,
          )
        : 0;

      return {
        user,
        enrollments,
        activeDrafts,
        recentAttempts,
        skillBreakdown,
        mistakes,
        metrics: {
          courses: enrollments.length,
          averageProgress: enrollments.length
            ? Math.round(
                enrollments.reduce((sum, item) => sum + item.progress, 0) /
                  enrollments.length,
              )
            : 0,
          completedExams: completed.length,
          averageScorePercent,
          mistakeCount: mistakes.length,
        },
      };
    }

    const [courses, materials, leads] = await Promise.all([
      this.prisma.course.count(),
      this.prisma.material.count(),
      this.prisma.lead.count({ where: { status: "NEW" } }),
    ]);
    return { user, metrics: { courses, materials, newLeads: leads } };
  }
}
