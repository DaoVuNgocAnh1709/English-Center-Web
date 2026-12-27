"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ChangePasswordModal } from "@/components/auth/change-password-modal";
import { apiFetch } from "@/lib/api-client";
import { renderFormattedText, stripFormattedText } from "@/lib/formatted-text";
import { safeExternalUrl } from "@/lib/safe-url";

type ActiveDraft = {
  attemptId: string;
  examSlug: string;
  examTitle: string;
  grade: number;
  answeredCount: number;
  totalQuestions: number;
  remainingSeconds: number;
  updatedAt: string;
};

type RecentAttempt = {
  id: string;
  examSlug: string;
  examTitle: string;
  grade: number;
  earned: number;
  possible: number;
  percent: number;
  status: string;
  submittedAt: string;
};

type SkillItem = {
  taskType: string;
  correct: number;
  total: number;
  accuracyPercent: number;
};

type MistakeItem = {
  id: string;
  examSlug: string;
  examTitle: string;
  position: number;
  taskType: string;
  content: string;
  studentAnswer: string;
  correctAnswer: string;
  explanation: string | null;
};

type Overview = {
  user: { fullName: string; email: string; role: "ADMIN" | "TEACHER" | "STUDENT" };
  metrics: {
    courses?: number;
    averageProgress?: number;
    completedExams?: number;
    averageScorePercent?: number;
    mistakeCount?: number;
  };
  activeDrafts?: ActiveDraft[];
  recentAttempts?: RecentAttempt[];
  skillBreakdown?: SkillItem[];
  mistakes?: MistakeItem[];
  enrollments?: {
    id: string;
    progress: number;
    course: {
      slug: string;
      title: string;
      ageRange: string;
      lessons: { id: string; title: string; driveUrl?: string; youtubeUrl?: string }[];
    };
  }[];
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";
const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const taskTypeLabels: Record<string, string> = {
  PHONETICS: "Ngữ âm / Phát âm",
  STRESS: "Trọng âm",
  VOCABULARY: "Từ vựng",
  GRAMMAR: "Ngữ pháp",
  READING: "Đọc hiểu",
  CLOZE: "Điền từ vào đoạn văn",
  REWRITE: "Viết lại câu",
  MATCHING: "Nối cặp",
  ORDERING: "Sắp xếp câu",
  LISTENING: "Nghe hiểu",
  DICTATION: "Nghe chép",
  WRITING: "Viết tự luận",
  OTHER: "Dạng khác",
  GENERAL: "Tổng hợp",
};

export function StudentProfile() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [showAllMistakes, setShowAllMistakes] = useState(false);

  useEffect(() => {
    apiFetch(`${api}/portal/overview`)
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/dang-nhap?returnTo=/hoc-vien");
          return null;
        }
        if (!response.ok) throw new Error("Không tải được hồ sơ học viên.");
        const value = (await response.json()) as Overview;
        if (value.user.role !== "STUDENT") {
          router.replace(value.user.role === "ADMIN" ? "/admin" : "/giao-vien/dashboard");
          return null;
        }
        return value;
      })
      .then((value) => value && setData(value))
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Có lỗi xảy ra."),
      );
  }, [router]);

  if (error) return <div className="container-shell py-20 text-red-700">{error}</div>;
  if (!data)
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Loader2 className="animate-spin text-[#d91f2a]" size={34} />
      </div>
    );

  const activeDrafts = data.activeDrafts ?? [];
  const recentAttempts = data.recentAttempts ?? [];
  const chartAttempts = [...recentAttempts].slice(0, 8).reverse();
  const skillBreakdown = data.skillBreakdown ?? [];
  const mistakes = data.mistakes ?? [];
  const visibleMistakes = showAllMistakes ? mistakes : mistakes.slice(0, 5);

  return (
    <section className="pb-12 pt-8">
      <div className="container-shell">
        <div className="surface-panel px-6 py-7 md:px-9 md:py-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-5">
              <span className="grid h-20 w-20 shrink-0 place-items-center rounded-[24px] border-2 border-[var(--brand-red-dark)] bg-[var(--brand-red)] font-display text-2xl font-extrabold text-white shadow-[0_5px_0_var(--brand-red-dark)]">
                {initials(data.user.fullName)}
              </span>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
                  {data.user.fullName}
                </h1>
                <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
                  <Mail size={15} />
                  {data.user.email}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border-2 border-[var(--brand-aqua)]/40 bg-[var(--brand-aqua-soft)] px-4 py-3 text-sm text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
              <ShieldCheck size={20} />
              <div>
                <strong className="block font-display">Tài khoản học viên</strong>
                <span className="text-xs font-bold">Đang hoạt động</span>
              </div>
            </div>
          </div>
        </div>

        {/* Active Drafts Resume Banner */}
        {activeDrafts.length > 0 && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/60 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-900">
                <Clock3 size={20} className="shrink-0 text-amber-600" />
                <div>
                  <h2 className="text-sm font-extrabold">
                    Bạn có {activeDrafts.length} bài thi đang làm dở
                  </h2>
                  <p className="text-xs text-amber-800/80">
                    Thời gian làm bài vẫn đang tiếp tục đếm ngược. Nhấn vào đề để làm tiếp ngay.
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {activeDrafts.map((draft) => {
                const mins = Math.max(1, Math.ceil(draft.remainingSeconds / 60));
                return (
                  <Link
                    key={draft.attemptId}
                    href={`/luyen-de/${draft.examSlug}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white px-4 py-3 transition hover:border-[#d91f2a] hover:shadow-sm"
                  >
                    <div className="min-w-0">
                      <strong className="block truncate text-sm text-[#092b4c]">
                        {draft.examTitle}
                      </strong>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Đã làm {draft.answeredCount}/{draft.totalQuestions} câu · Còn ~{mins} phút
                      </span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#d91f2a] px-3 py-1.5 text-xs font-bold text-white">
                      Làm tiếp <ArrowRight size={13} />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <div className="metric-strip mt-6">
          {[
            [FileText, "Đề đã hoàn thành", data.metrics.completedExams ?? 0],
            [Award, "Điểm trung bình", `${data.metrics.averageScorePercent ?? 0}%`],
            [BookOpen, "Khóa học tham gia", data.metrics.courses ?? 0],
            [AlertCircle, "Câu cần ôn lại", data.metrics.mistakeCount ?? 0],
          ].map(([Icon, label, value]) => {
            const MetricIcon = Icon as typeof BookOpen;
            return (
              <div key={String(label)} className="metric-cell flex items-center gap-4">
                <MetricIcon className="shrink-0 text-[#d91f2a]" size={24} />
                <div>
                  <strong>{String(value)}</strong>
                  <span className="mt-1.5 block text-xs font-bold text-slate-500">
                    {String(label)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[300px_1fr]">
          <aside className="hec-card h-fit p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
              <UserRound size={20} className="text-[var(--brand-red)]" />
              Thông tin tài khoản
            </h2>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  Họ và tên
                </dt>
                <dd className="mt-1 font-extrabold text-[var(--brand-blue-dark)]">{data.user.fullName}</dd>
              </div>
              <div>
                <dt className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  Email đăng nhập
                </dt>
                <dd className="mt-1 break-all font-semibold text-[var(--muted)]">{data.user.email}</dd>
              </div>
              <div>
                <dt className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  Vai trò
                </dt>
                <dd className="mt-1">
                  <span className="inline-flex rounded-full bg-[var(--brand-aqua-soft)] px-3 py-1 font-display text-xs font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                    Học viên
                  </span>
                </dd>
              </div>
            </dl>
            <div className="mt-6 border-t-2 border-[var(--line)] pt-5">
              <p className="text-xs font-semibold leading-5 text-[var(--muted)]">
                Thông tin cá nhân được trung tâm quản lý. Bạn có thể tự đổi mật khẩu bất cứ lúc nào.
              </p>
            </div>
            <Link href="/on-tap" className="btn-primary mt-5 w-full">
              <RotateCcw size={16} />
              Mở trang Ôn tập & Flashcard
            </Link>
            <Link href="/luyen-de" className="btn-aqua mt-2.5 w-full">
              <PlayCircle size={17} />
              Luyện đề ngay
            </Link>
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="btn-outline mt-2.5 w-full"
            >
              <KeyRound size={16} />
              Đổi mật khẩu
            </button>
          </aside>

          <div className="space-y-6">
            {/* Score Trend Chart & Skill Breakdown */}
            <div className="grid gap-6 xl:grid-cols-2">
              <section className="hec-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                    <TrendingUp size={19} className="text-[var(--brand-aqua)]" />
                    Biểu đồ tiến bộ điểm số
                  </h2>
                  <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
                    {chartAttempts.length} đề gần nhất
                  </span>
                </div>
                {chartAttempts.length > 0 ? (
                  <div className="mt-6">
                    <div className="flex h-44 items-end gap-2.5 border-b-2 border-[var(--line)] pb-2">
                      {chartAttempts.map((item) => {
                        const heightPct = Math.max(12, item.percent);
                        const barColor =
                          item.percent >= 80
                            ? "bg-[var(--brand-aqua)]"
                            : item.percent >= 60
                              ? "bg-[var(--brand-mango)]"
                              : "bg-[var(--brand-red)]";
                        return (
                          <Link
                            key={item.id}
                            href={`/luyen-de/${item.examSlug}`}
                            title={`${item.examTitle}: ${item.earned}/${item.possible} (${item.percent}%)`}
                            className="group flex flex-1 flex-col items-center justify-end gap-1.5"
                          >
                            <span className="font-display text-xs font-extrabold text-[var(--brand-blue-dark)]">
                              {item.percent}%
                            </span>
                            <div
                              className={`w-full max-w-10 rounded-t-2xl transition-all group-hover:brightness-105 ${barColor}`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </Link>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex gap-2.5">
                      {chartAttempts.map((item, idx) => (
                        <span
                          key={item.id}
                          className="flex-1 truncate text-center text-[11px] font-bold text-[var(--muted)]"
                          title={item.examTitle}
                        >
                          Đề {idx + 1}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] p-6 text-center text-xs font-semibold text-[var(--muted)]">
                    Hoàn thành ít nhất 1 đề luyện tập để xem biểu đồ tiến bộ của bạn.
                  </div>
                )}
              </section>

              <section className="hec-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                    <GraduationCap size={19} className="text-[var(--brand-grape)]" />
                    Điểm mạnh & Điểm yếu
                  </h2>
                  <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
                    Theo dạng bài
                  </span>
                </div>
                {skillBreakdown.length > 0 ? (
                  <div className="mt-5 space-y-3.5">
                    {skillBreakdown.slice(0, 6).map((skill) => {
                      const label = taskTypeLabels[skill.taskType] || skill.taskType;
                      const badge =
                        skill.accuracyPercent >= 80
                          ? { text: "Điểm mạnh", cls: "bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]", bar: "bg-[var(--brand-aqua)]" }
                          : skill.accuracyPercent >= 60
                            ? { text: "Khá tốt", cls: "bg-[var(--brand-amber-soft)] text-[#9e5d00] dark:text-[var(--brand-mango)]", bar: "bg-[var(--brand-mango)]" }
                            : { text: "Cần ôn thêm", cls: "bg-[var(--brand-red-soft)] text-[var(--brand-red-dark)]", bar: "bg-[var(--brand-red)]" };
                      return (
                        <div key={skill.taskType}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-extrabold text-[var(--brand-blue-dark)]">{label}</span>
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full px-2.5 py-0.5 font-display text-[10px] font-extrabold ${badge.cls}`}>
                                {badge.text}
                              </span>
                              <strong className="tabular-nums text-[var(--brand-blue-dark)]">
                                {skill.accuracyPercent}% ({skill.correct}/{skill.total})
                              </strong>
                            </div>
                          </div>
                          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface)]">
                            <div
                              className={`h-full rounded-full transition-all ${badge.bar}`}
                              style={{ width: `${Math.max(skill.accuracyPercent, 4)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] p-6 text-center text-xs font-semibold text-[var(--muted)]">
                    Hệ thống sẽ tự động phân tích điểm mạnh/yếu ngay sau khi bạn nộp bài luyện đề đầu tiên.
                  </div>
                )}
              </section>
            </div>

            {/* Mistake Review Notebook */}
            {mistakes.length > 0 && (
              <section className="hec-card p-6 md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
                      <RotateCcw size={19} className="text-[var(--brand-red)]" />
                      Sổ tay ôn tập câu làm sai ({mistakes.length})
                    </h2>
                    <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                      Xem lại các câu trả lời chưa chính xác gần đây hoặc qua trang Ôn tập chơi thẻ Flashcard 3D.
                    </p>
                  </div>
                  {mistakes.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAllMistakes((v) => !v)}
                      className="font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                    >
                      {showAllMistakes ? "Thu gọn" : `Xem tất cả ${mistakes.length} câu`}
                    </button>
                  )}
                </div>
                <div className="mt-5 space-y-3">
                  {visibleMistakes.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-cream)]/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-display font-extrabold text-[var(--brand-blue-dark)]">
                          {item.examTitle} · Câu {item.position}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[var(--brand-grape-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                            {taskTypeLabels[item.taskType] || item.taskType}
                          </span>
                          <Link
                            href={`/luyen-de/${item.examSlug}`}
                            className="font-display font-extrabold text-[var(--brand-red)] hover:underline"
                          >
                            Làm lại đề →
                          </Link>
                        </div>
                      </div>
                      <p className="mt-2 text-sm font-bold leading-6 text-[var(--brand-blue-dark)]">
                        {renderFormattedText(item.content)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-3 text-xs">
                        <span className="rounded-xl bg-[var(--brand-red-soft)] px-3 py-1 font-bold text-[var(--brand-red-dark)]">
                          Bạn chọn: {stripFormattedText(item.studentAnswer)}
                        </span>
                        <span className="rounded-xl bg-[var(--brand-aqua-soft)] px-3 py-1 font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                          Đáp án đúng: {stripFormattedText(item.correctAnswer)}
                        </span>
                      </div>
                      {item.explanation && (
                        <div className="mt-2.5 rounded-xl border-2 border-[var(--brand-grape)]/25 bg-[var(--brand-grape-soft)] px-3.5 py-2 text-xs font-semibold leading-5 text-[var(--brand-blue-dark)]">
                          <strong className="font-display text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">Giải thích: </strong>
                          {renderFormattedText(item.explanation)}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Enrolled Courses */}
            <section className="hec-card p-6 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
                  Khóa học đang tham gia
                </h2>
                <Link href="/khoa-hoc" className="font-display text-sm font-extrabold text-[var(--brand-red)] hover:underline">
                  Xem tất cả khóa học →
                </Link>
              </div>
              <div className="mt-5 space-y-4">
                {data.enrollments?.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)]/35 p-5 transition hover:border-[var(--brand-red)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                          {item.course.title}
                        </h3>
                        <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                          Độ tuổi: {item.course.ageRange}
                        </p>
                      </div>
                      <strong className="rounded-full bg-[var(--brand-red-soft)] px-3.5 py-1 font-display text-sm font-extrabold text-[var(--brand-red-dark)]">
                        {item.progress}%
                      </strong>
                    </div>
                    <div className="mt-4 h-2.5 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface-card)]">
                      <div
                        className="h-full rounded-full bg-[var(--brand-aqua)] transition-[width]"
                        style={{ width: `${Math.max(item.progress, 3)}%` }}
                      />
                    </div>
                    <div className="mt-5 grid gap-2">
                      {item.course.lessons.map((lesson, index) => {
                        const lessonUrl =
                          safeExternalUrl(lesson.driveUrl) ||
                          safeExternalUrl(lesson.youtubeUrl);
                        return (
                          <div
                            key={lesson.id}
                            className="flex items-center justify-between gap-3 rounded-xl border-2 border-[var(--line)]/70 bg-[var(--surface-card)] px-4 py-3"
                          >
                            <span className="flex items-center gap-2 text-xs font-bold text-[var(--brand-blue-dark)]">
                              <CheckCircle2 size={15} className="text-[var(--brand-aqua)]" />
                              {index + 1}. {lesson.title}
                            </span>
                            {lessonUrl ? (
                              <a
                                href={lessonUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                              >
                                Mở bài →
                              </a>
                            ) : (
                              <span className="shrink-0 text-[11px] font-bold text-[var(--muted)]">
                                Chờ học liệu
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <Link
                      href={`/khoa-hoc/${item.course.slug}`}
                      className="mt-5 inline-flex font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                    >
                      Xem chi tiết chương trình →
                    </Link>
                  </article>
                ))}
                {!data.enrollments?.length && (
                  <div className="rounded-2xl border-2 border-dashed border-[var(--line)] p-8 text-center">
                    <BookOpen className="mx-auto text-[var(--muted)]/50" size={34} />
                    <p className="mt-3 text-sm font-semibold text-[var(--muted)]">
                      Bạn chưa được ghi danh vào khóa học nào.
                    </p>
                    <Link
                      href="/lien-he"
                      className="mt-4 inline-flex font-display text-sm font-extrabold text-[var(--brand-red)] hover:underline"
                    >
                      Liên hệ trung tâm →
                    </Link>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </section>
  );
}
