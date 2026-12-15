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
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "HV";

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
              <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-[#123d68] text-xl font-black text-white shadow-[0_12px_28px_rgba(18,61,104,.2)]">
                {initials(data.user.fullName)}
              </span>
              <div>
                <h1 className="text-2xl font-extrabold text-[#092b4c] md:text-3xl">
                  {data.user.fullName}
                </h1>
                <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                  <Mail size={15} />
                  {data.user.email}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <ShieldCheck size={20} />
              <div>
                <strong className="block">Tài khoản học viên</strong>
                <span className="text-xs text-emerald-700">Đang hoạt động</span>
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
          <aside className="surface-panel h-fit p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#092b4c]">
              <UserRound size={20} />
              Thông tin tài khoản
            </h2>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Họ và tên
                </dt>
                <dd className="mt-1 font-bold text-slate-800">{data.user.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Email đăng nhập
                </dt>
                <dd className="mt-1 break-all text-slate-600">{data.user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Vai trò
                </dt>
                <dd className="mt-1">
                  <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                    Học viên
                  </span>
                </dd>
              </div>
            </dl>
            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-xs leading-5 text-slate-500">
                Thông tin cá nhân được trung tâm quản lý. Bạn có thể tự đổi mật khẩu bất cứ lúc nào.
              </p>
            </div>
            <Link href="/on-tap" className="btn-primary mt-5 w-full">
              <RotateCcw size={16} />
              Mở trang Ôn tập
            </Link>
            <Link href="/luyen-de" className="btn-outline mt-2.5 w-full">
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
              <section className="surface-panel p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#092b4c]">
                    <TrendingUp size={19} className="text-[#d91f2a]" />
                    Biểu đồ tiến bộ điểm số
                  </h2>
                  <span className="text-xs font-semibold text-slate-400">
                    {chartAttempts.length} đề gần nhất
                  </span>
                </div>
                {chartAttempts.length > 0 ? (
                  <div className="mt-6">
                    <div className="flex h-44 items-end gap-2.5 border-b border-slate-200 pb-2">
                      {chartAttempts.map((item) => {
                        const heightPct = Math.max(10, item.percent);
                        const barColor =
                          item.percent >= 80
                            ? "bg-emerald-500"
                            : item.percent >= 60
                              ? "bg-[#123d68]"
                              : "bg-[#d91f2a]";
                        return (
                          <Link
                            key={item.id}
                            href={`/luyen-de/${item.examSlug}`}
                            title={`${item.examTitle}: ${item.earned}/${item.possible} (${item.percent}%)`}
                            className="group flex flex-1 flex-col items-center justify-end gap-1.5"
                          >
                            <span className="text-[11px] font-extrabold text-[#092b4c]">
                              {item.percent}%
                            </span>
                            <div
                              className={`w-full max-w-10 rounded-t-lg transition-all group-hover:opacity-85 ${barColor}`}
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
                          className="flex-1 truncate text-center text-[10px] font-semibold text-slate-500"
                          title={item.examTitle}
                        >
                          Đề {idx + 1}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    Hoàn thành ít nhất 1 đề luyện tập để xem biểu đồ tiến bộ của bạn.
                  </div>
                )}
              </section>

              <section className="surface-panel p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#092b4c]">
                    <GraduationCap size={19} className="text-[#123d68]" />
                    Điểm mạnh & Điểm yếu
                  </h2>
                  <span className="text-xs font-semibold text-slate-400">
                    Theo dạng bài
                  </span>
                </div>
                {skillBreakdown.length > 0 ? (
                  <div className="mt-5 space-y-3.5">
                    {skillBreakdown.slice(0, 6).map((skill) => {
                      const label = taskTypeLabels[skill.taskType] || skill.taskType;
                      const badge =
                        skill.accuracyPercent >= 80
                          ? { text: "Điểm mạnh", cls: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" }
                          : skill.accuracyPercent >= 60
                            ? { text: "Khá tốt", cls: "bg-blue-50 text-[#123d68]", bar: "bg-[#123d68]" }
                            : { text: "Cần ôn thêm", cls: "bg-red-50 text-[#d91f2a]", bar: "bg-[#d91f2a]" };
                      return (
                        <div key={skill.taskType}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-700">{label}</span>
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                                {badge.text}
                              </span>
                              <strong className="tabular-nums text-[#092b4c]">
                                {skill.accuracyPercent}% ({skill.correct}/{skill.total})
                              </strong>
                            </div>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all ${badge.bar}`}
                              style={{ width: `${skill.accuracyPercent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    Hệ thống sẽ tự động phân tích điểm mạnh/yếu ngay sau khi bạn nộp bài luyện đề đầu tiên.
                  </div>
                )}
              </section>
            </div>

            {/* Mistake Review Notebook */}
            {mistakes.length > 0 && (
              <section className="surface-panel p-6 md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#092b4c]">
                      <RotateCcw size={19} className="text-[#d91f2a]" />
                      Sổ tay ôn tập câu làm sai ({mistakes.length})
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Xem lại các câu trả lời chưa chính xác gần đây để tránh lặp lại lỗi tương tự.
                    </p>
                  </div>
                  {mistakes.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAllMistakes((v) => !v)}
                      className="text-xs font-extrabold text-[#123d68] hover:text-[#d91f2a]"
                    >
                      {showAllMistakes ? "Thu gọn" : `Xem tất cả ${mistakes.length} câu`}
                    </button>
                  )}
                </div>
                <div className="mt-5 space-y-3">
                  {visibleMistakes.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-[#123d68]">
                          {item.examTitle} · Câu {item.position}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                            {taskTypeLabels[item.taskType] || item.taskType}
                          </span>
                          <Link
                            href={`/luyen-de/${item.examSlug}`}
                            className="font-extrabold text-[#d91f2a] hover:underline"
                          >
                            Làm lại đề →
                          </Link>
                        </div>
                      </div>
                      <p className="mt-2 text-sm font-semibold leading-6 text-[#092b4c]">
                        {renderFormattedText(item.content)}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-3 text-xs">
                        <span className="rounded-lg bg-red-50 px-2.5 py-1 font-semibold text-red-700">
                          Bạn chọn: {stripFormattedText(item.studentAnswer)}
                        </span>
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                          Đáp án đúng: {stripFormattedText(item.correctAnswer)}
                        </span>
                      </div>
                      {item.explanation && (
                        <div className="mt-2.5 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs leading-5 text-slate-700">
                          <strong className="text-indigo-800">💡 Giải thích: </strong>
                          {renderFormattedText(item.explanation)}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Enrolled Courses */}
            <section className="surface-panel p-6 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-extrabold text-[#092b4c]">
                  Khóa học đang tham gia
                </h2>
                <Link href="/khoa-hoc" className="text-sm font-extrabold text-[#123d68]">
                  Xem tất cả khóa học →
                </Link>
              </div>
              <div className="mt-6 space-y-4">
                {data.enrollments?.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 p-5 transition hover:border-[#123d68]/25 hover:shadow-[0_12px_35px_rgba(9,43,76,.07)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h3 className="font-extrabold text-[#092b4c]">
                          {item.course.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Độ tuổi: {item.course.ageRange}
                        </p>
                      </div>
                      <strong className="rounded-full bg-[#fff0f1] px-3 py-1 text-sm text-[#d91f2a]">
                        {item.progress}%
                      </strong>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#d91f2a] transition-[width]"
                        style={{ width: `${item.progress}%` }}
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
                            className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3"
                          >
                            <span className="flex items-center gap-2 text-xs font-bold text-slate-700">
                              <CheckCircle2 size={15} className="text-slate-400" />
                              {index + 1}. {lesson.title}
                            </span>
                            {lessonUrl ? (
                              <a
                                href={lessonUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 text-xs font-extrabold text-[#d91f2a]"
                              >
                                Mở bài
                              </a>
                            ) : (
                              <span className="shrink-0 text-[11px] text-slate-400">
                                Chờ học liệu
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <Link
                      href={`/khoa-hoc/${item.course.slug}`}
                      className="mt-5 inline-flex text-xs font-extrabold text-[#123d68]"
                    >
                      Xem chi tiết chương trình →
                    </Link>
                  </article>
                ))}
                {!data.enrollments?.length && (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                    <BookOpen className="mx-auto text-slate-300" size={34} />
                    <p className="mt-3 text-sm text-slate-500">
                      Bạn chưa được ghi danh vào khóa học nào.
                    </p>
                    <Link
                      href="/lien-he"
                      className="mt-4 inline-flex text-sm font-extrabold text-[#d91f2a]"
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
