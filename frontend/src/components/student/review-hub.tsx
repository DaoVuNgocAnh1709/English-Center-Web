"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Clock3,
  FileText,
  GraduationCap,
  Loader2,
  LogIn,
  Play,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { apiFetch } from "@/lib/api-client";
import { renderFormattedText, stripFormattedText } from "@/lib/formatted-text";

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

type ReviewOverview = {
  user: { fullName: string; email: string; role: "ADMIN" | "TEACHER" | "STUDENT" };
  metrics: {
    completedExams?: number;
    averageScorePercent?: number;
    mistakeCount?: number;
  };
  activeDrafts?: ActiveDraft[];
  recentAttempts?: RecentAttempt[];
  skillBreakdown?: SkillItem[];
  mistakes?: MistakeItem[];
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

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

export function ReviewHub() {
  const [state, setState] = useState<"loading" | "guest" | "staff" | "ready">("loading");
  const [data, setData] = useState<ReviewOverview | null>(null);
  const [showAllMistakes, setShowAllMistakes] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${api}/auth/session`, { credentials: "include" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) return setState("guest");
        const session = (await res.json()) as {
          authenticated?: boolean;
          user?: { role?: string } | null;
        };
        if (!session.authenticated || !session.user) {
          setState("guest");
          return;
        }
        if (session.user.role !== "STUDENT") {
          setState("staff");
          return;
        }
        const overviewRes = await apiFetch(`${api}/portal/overview`);
        if (!active) return;
        if (!overviewRes.ok) {
          setState("guest");
          return;
        }
        const overview = (await overviewRes.json()) as ReviewOverview;
        if (active) {
          setData(overview);
          setState("ready");
        }
      })
      .catch(() => active && setState("guest"));
    return () => {
      active = false;
    };
  }, []);

  const activeDrafts = data?.activeDrafts ?? [];
  const recentAttempts = data?.recentAttempts ?? [];
  const chartAttempts = [...recentAttempts].slice(0, 8).reverse();
  const skillBreakdown = data?.skillBreakdown ?? [];
  const mistakes = data?.mistakes ?? [];
  const visibleMistakes = showAllMistakes ? mistakes : mistakes.slice(0, 8);

  return (
    <>
      <PageHero
        kicker="Ôn tập & Sổ tay"
        title="Ôn tập câu làm sai & Theo dõi tiến bộ"
        description="Tự động tổng hợp các câu bạn vừa làm sai, biểu đồ điểm số và điểm mạnh – điểm yếu theo từng dạng bài."
      />

      <section className="py-8 md:py-12">
        <div className="container-shell">
          {state === "loading" && (
            <div className="grid min-h-[40vh] place-items-center">
              <Loader2 className="animate-spin text-[var(--brand-red)]" size={32} />
            </div>
          )}

          {state === "guest" && (
            <div className="hec-card mx-auto max-w-2xl p-8 text-center md:p-12">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                <RotateCcw size={26} />
              </span>
              <h2 className="mt-5 text-2xl font-extrabold text-[var(--brand-blue-dark)]">
                Sổ tay ôn tập cá nhân hóa
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-[var(--muted)]">
                Đăng nhập tài khoản học viên để hệ thống tự động lưu lại các câu làm sai sau mỗi đề thi,
                vẽ biểu đồ tiến bộ và chỉ ra kỹ năng bạn cần ưu tiên ôn tập.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link href="/dang-nhap?returnTo=/on-tap" className="btn-primary px-6">
                  <LogIn size={16} /> Đăng nhập để ôn tập
                </Link>
                <Link href="/luyen-de" className="btn-outline px-6">
                  <Play size={15} /> Vào kho luyện đề
                </Link>
              </div>
            </div>
          )}

          {state === "staff" && (
            <div className="hec-card mx-auto max-w-2xl p-8 text-center md:p-10">
              <h2 className="text-xl font-extrabold text-[var(--brand-blue-dark)]">
                Bạn đang dùng tài khoản Giáo viên / Quản trị
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Khu vực sổ tay ôn tập dành cho tài khoản học viên. Bạn có thể xem tiến độ và lỗi sai của toàn bộ học viên trong bảng điều khiển quản trị.
              </p>
              <Link href="/admin" className="btn-primary mt-6">
                Mở không gian quản trị →
              </Link>
            </div>
          )}

          {state === "ready" && data && (
            <div className="space-y-6">
              {/* Active Drafts Resume Banner */}
              {activeDrafts.length > 0 && (
                <div className="rounded-[24px] border border-amber-200 bg-[var(--brand-amber-soft)] p-5 md:p-6">
                  <div className="flex items-center gap-2.5 text-amber-950">
                    <Clock3 size={20} className="shrink-0 text-[var(--brand-red)]" />
                    <div>
                      <h2 className="text-base font-extrabold text-[var(--brand-blue-dark)]">
                        Bài thi đang làm dở ({activeDrafts.length})
                      </h2>
                      <p className="text-xs text-[var(--muted)]">
                        Thời gian làm bài vẫn đang tiếp tục tính. Bấm vào đề để làm tiếp ngay.
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {activeDrafts.map((draft) => {
                      const mins = Math.max(1, Math.ceil(draft.remainingSeconds / 60));
                      return (
                        <Link
                          key={draft.attemptId}
                          href={`/luyen-de/${draft.examSlug}`}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-card)] px-4 py-3.5 transition hover:border-[var(--brand-red)]"
                        >
                          <div className="min-w-0">
                            <strong className="block truncate text-sm text-[var(--brand-blue-dark)]">
                              {draft.examTitle}
                            </strong>
                            <span className="mt-0.5 block text-xs text-[var(--muted)]">
                              Đã làm {draft.answeredCount}/{draft.totalQuestions} câu · Còn ~{mins} phút
                            </span>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[var(--brand-red)] px-3.5 py-2 text-xs font-bold text-white">
                            Làm tiếp <ArrowRight size={13} />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3 Focused Review Metrics */}
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  [FileText, "Đề đã hoàn thành", data.metrics.completedExams ?? 0],
                  [Award, "Điểm trung bình", `${data.metrics.averageScorePercent ?? 0}%`],
                  [AlertCircle, "Câu cần ôn lại", data.metrics.mistakeCount ?? 0],
                ].map(([Icon, label, value]) => {
                  const MetricIcon = Icon as typeof FileText;
                  return (
                    <div key={String(label)} className="hec-card flex items-center gap-4 p-5">
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                        <MetricIcon size={22} />
                      </span>
                      <div>
                        <strong className="block text-2xl font-black tabular-nums text-[var(--brand-blue-dark)]">
                          {String(value)}
                        </strong>
                        <span className="text-xs font-bold text-[var(--muted)]">
                          {String(label)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Score Trend Chart + Skill Breakdown */}
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="hec-card p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      <TrendingUp size={19} className="text-[var(--brand-red)]" />
                      Biểu đồ tiến bộ điểm số
                    </h2>
                    <span className="text-xs font-semibold text-[var(--muted)]">
                      {chartAttempts.length} lượt gần nhất
                    </span>
                  </div>
                  {chartAttempts.length > 0 ? (
                    <div className="mt-6">
                      <div className="flex h-44 items-end gap-3 border-b border-[var(--line)] pb-2">
                        {chartAttempts.map((item) => {
                          const heightPct = Math.max(12, item.percent);
                          const barColor =
                            item.percent >= 80
                              ? "bg-emerald-500"
                              : item.percent >= 60
                                ? "bg-amber-500"
                                : "bg-[var(--brand-red)]";
                          return (
                            <Link
                              key={item.id}
                              href={`/luyen-de/${item.examSlug}`}
                              title={`${item.examTitle}: ${item.earned}/${item.possible} (${item.percent}%)`}
                              className="group flex flex-1 flex-col items-center justify-end gap-1.5"
                            >
                              <span className="text-xs font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                                {item.percent}%
                              </span>
                              <div
                                className={`w-full max-w-12 rounded-t-xl transition-all group-hover:opacity-85 ${barColor}`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </Link>
                          );
                        })}
                      </div>
                      <div className="mt-2.5 flex gap-3">
                        {chartAttempts.map((item, idx) => (
                          <span
                            key={item.id}
                            className="flex-1 truncate text-center text-[11px] font-bold text-[var(--muted)]"
                            title={item.examTitle}
                          >
                            Lần {idx + 1}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">
                      Hoàn thành ít nhất 1 đề luyện tập để xem biểu đồ tiến bộ của bạn.
                    </div>
                  )}
                </section>

                <section className="hec-card p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      <GraduationCap size={19} className="text-[var(--brand-red)]" />
                      Điểm mạnh & Điểm yếu
                    </h2>
                    <span className="text-xs font-semibold text-[var(--muted)]">
                      Theo dạng bài
                    </span>
                  </div>
                  {skillBreakdown.length > 0 ? (
                    <div className="mt-5 space-y-4">
                      {skillBreakdown.slice(0, 6).map((skill) => {
                        const label = taskTypeLabels[skill.taskType] || skill.taskType;
                        const badge =
                          skill.accuracyPercent >= 80
                            ? { text: "Điểm mạnh", cls: "bg-emerald-500/15 text-emerald-700", bar: "bg-emerald-500" }
                            : skill.accuracyPercent >= 60
                              ? { text: "Khá tốt", cls: "bg-amber-500/15 text-amber-800", bar: "bg-amber-500" }
                              : { text: "Cần ôn thêm", cls: "bg-[var(--brand-red-soft)] text-[var(--brand-red)]", bar: "bg-[var(--brand-red)]" };
                        return (
                          <div key={skill.taskType}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[var(--brand-blue-dark)]">{label}</span>
                              <div className="flex items-center gap-2">
                                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                                  {badge.text}
                                </span>
                                <strong className="tabular-nums text-[var(--brand-blue-dark)]">
                                  {skill.accuracyPercent}% ({skill.correct}/{skill.total})
                                </strong>
                              </div>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface)]">
                              <div
                                className={`h-full rounded-full transition-all ${badge.bar}`}
                                style={{ width: `${Math.max(skill.accuracyPercent, 3)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">
                      Hệ thống sẽ tự động phân tích điểm mạnh/yếu ngay sau khi bạn nộp bài có đáp án trắc nghiệm.
                    </div>
                  )}
                </section>
              </div>

              {/* Mistake Review Notebook */}
              <section className="hec-card p-6 md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-xl font-extrabold text-[var(--brand-blue-dark)]">
                      <RotateCcw size={19} className="text-[var(--brand-red)]" />
                      Sổ tay ôn tập câu làm sai ({mistakes.length})
                    </h2>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Xem lại các câu trả lời chưa chính xác gần đây kèm giải thích chi tiết để nhớ chắc kiến thức.
                    </p>
                  </div>
                  {mistakes.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setShowAllMistakes((v) => !v)}
                      className="text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                    >
                      {showAllMistakes ? "Thu gọn" : `Xem tất cả ${mistakes.length} câu`}
                    </button>
                  )}
                </div>

                {mistakes.length > 0 ? (
                  <div className="mt-5 space-y-3.5">
                    {visibleMistakes.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-[var(--line)] bg-[var(--bg-cream)]/60 p-4 md:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-[var(--brand-blue-dark)]">
                            {item.examTitle} · Câu {item.position}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                              {taskTypeLabels[item.taskType] || item.taskType}
                            </span>
                            <Link
                              href={`/luyen-de/${item.examSlug}`}
                              className="font-extrabold text-[var(--brand-red)] hover:underline"
                            >
                              Làm lại đề →
                            </Link>
                          </div>
                        </div>
                        <p className="mt-2.5 text-sm font-semibold leading-6 text-[var(--brand-blue-dark)]">
                          {renderFormattedText(item.content)}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2.5 text-xs">
                          <span className="rounded-xl bg-red-500/12 px-3 py-1.5 font-semibold text-red-700">
                            Bạn chọn: {stripFormattedText(item.studentAnswer)}
                          </span>
                          <span className="rounded-xl bg-emerald-500/15 px-3 py-1.5 font-bold text-emerald-800">
                            Đáp án đúng: {stripFormattedText(item.correctAnswer)}
                          </span>
                        </div>
                        {item.explanation && (
                          <div className="mt-3 rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-3.5 py-2.5 text-xs leading-6 text-slate-700">
                            <strong className="text-indigo-800">💡 Giải thích: </strong>
                            {renderFormattedText(item.explanation)}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center">
                    <p className="text-sm font-bold text-[var(--brand-blue-dark)]">
                      Chưa có câu làm sai nào trong sổ tay!
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Hãy vào kho luyện đề để làm bài — các câu sai (nếu có) sẽ tự động lưu tại đây để bạn ôn lại.
                    </p>
                    <Link href="/luyen-de" className="btn-primary mt-5 min-h-10 px-5 text-xs">
                      <Play size={14} fill="currentColor" /> Vào kho luyện đề
                    </Link>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
