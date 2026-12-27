"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Clock3,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  List,
  Loader2,
  LogIn,
  Play,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { SpeakButton } from "@/components/ui/speak-button";
import { apiFetch } from "@/lib/api-client";
import { renderFormattedText, stripFormattedText } from "@/lib/formatted-text";
import { MistakeFlashcards } from "./mistake-flashcards";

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
  PRONUNCIATION: "Phát âm",
  STRESS: "Trọng âm",
  VOCABULARY: "Từ vựng",
  GRAMMAR: "Ngữ pháp",
  READING: "Đọc hiểu",
  READING_COMPREHENSION: "Đọc hiểu",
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
  const [reviewMode, setReviewMode] = useState<"flashcard" | "list">("flashcard");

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
        kicker="Ôn tập & Thẻ Flashcard"
        title="Sổ tay câu sai & Thẻ lật thông minh"
        description="Ôn lại các câu vừa làm nhầm bằng thẻ Flashcard 3D vui nhộn, bấm nghe phát âm chuẩn và theo dõi biểu đồ tiến bộ mỗi ngày."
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
              <div className="mx-auto flex justify-center">
                <HannahFoxMascot
                  mood="detective"
                  size={136}
                  trackCursor
                  interactive
                  ariaLabel="Bé Cáo Thám Tử Hannah"
                />
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
                Sổ tay ôn tập & Thẻ lật 3D cùng Bé Cáo Hannah
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm font-semibold leading-7 text-[var(--muted)]">
                Đăng nhập tài khoản học viên để Bé Cáo tự động lưu các câu bạn làm sai thành bộ thẻ Flashcard 3D, vẽ biểu đồ điểm số và hỗ trợ nghe phát âm chuẩn.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link href="/dang-nhap?returnTo=/on-tap" className="btn-primary px-6">
                  <LogIn size={16} /> Đăng nhập để ôn tập
                </Link>
                <Link href="/luyen-de" className="btn-aqua px-6">
                  <Play size={15} /> Vào kho luyện đề
                </Link>
              </div>
            </div>
          )}

          {state === "staff" && (
            <div className="hec-card mx-auto max-w-2xl p-8 text-center md:p-10">
              <h2 className="font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
                Bạn đang dùng tài khoản Giáo viên / Quản trị
              </h2>
              <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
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
                <div className="rounded-[26px] border-2 border-[var(--brand-mango-dark)]/45 bg-[var(--brand-amber-soft)] p-5 shadow-[0_4px_0_rgba(217,138,0,0.25)] md:p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--brand-mango)] text-[#2d223c] shadow-[0_3px_0_var(--brand-mango-dark)]">
                      <Clock3 size={20} />
                    </span>
                    <div>
                      <h2 className="font-display text-base font-extrabold text-[var(--brand-blue-dark)]">
                        Bài thi đang làm dở ({activeDrafts.length})
                      </h2>
                      <p className="text-xs font-semibold text-[var(--muted)]">
                        Đồng hồ vẫn đang chạy — chạm vào đề để làm tiếp ngay nhé!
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
                          className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] px-4 py-3.5 shadow-[0_3px_0_var(--line)] transition hover:-translate-y-0.5 hover:border-[var(--brand-red)]"
                        >
                          <div className="min-w-0">
                            <strong className="block truncate font-display text-sm text-[var(--brand-blue-dark)]">
                              {draft.examTitle}
                            </strong>
                            <span className="mt-0.5 block text-xs font-semibold text-[var(--muted)]">
                              Đã làm {draft.answeredCount}/{draft.totalQuestions} câu · Còn ~{mins} phút
                            </span>
                          </div>
                          <span className="btn-primary min-h-9 shrink-0 px-3.5 text-xs">
                            Làm tiếp <ArrowRight size={13} />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3 Playful Cartoon Metrics */}
              <div className="grid gap-4 sm:grid-cols-3">
                {[
                  {
                    Icon: FileText,
                    label: "Đề đã hoàn thành",
                    value: data.metrics.completedExams ?? 0,
                    iconBg: "bg-[var(--brand-sky)] shadow-[0_3px_0_var(--brand-sky-dark)]",
                  },
                  {
                    Icon: Award,
                    label: "Điểm trung bình",
                    value: `${data.metrics.averageScorePercent ?? 0}%`,
                    iconBg: "bg-[var(--brand-aqua)] shadow-[0_3px_0_var(--brand-aqua-dark)]",
                  },
                  {
                    Icon: AlertCircle,
                    label: "Thẻ câu cần ôn",
                    value: data.metrics.mistakeCount ?? 0,
                    iconBg: "bg-[var(--brand-red)] shadow-[0_3px_0_var(--brand-red-dark)]",
                  },
                ].map(({ Icon, label, value, iconBg }) => (
                  <div key={label} className="hec-card flex items-center gap-4 p-5">
                    <span
                      className={`grid size-13 shrink-0 place-items-center rounded-2xl text-white ${iconBg}`}
                    >
                      <Icon size={23} />
                    </span>
                    <div>
                      <strong className="block font-display text-3xl font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                        {String(value)}
                      </strong>
                      <span className="text-xs font-bold text-[var(--muted)]">{label}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Mistake Review Notebook + 3D Flashcards (Featured First!) */}
              <section className="hec-card p-6 md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-[var(--brand-blue-dark)]">
                      <RotateCcw size={21} className="text-[var(--brand-grape)]" />
                      Sổ tay ôn tập câu làm sai ({mistakes.length})
                    </h2>
                    <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                      Lật thẻ Flashcard 3D để ghi nhớ nhanh, hoặc xem danh sách chi tiết kèm giọng đọc tiếng Anh chuẩn.
                    </p>
                  </div>

                  {mistakes.length > 0 && (
                    <div className="inline-flex rounded-full border-2 border-[var(--line)] bg-[var(--surface)] p-1">
                      <button
                        type="button"
                        onClick={() => setReviewMode("flashcard")}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-xs font-extrabold transition ${
                          reviewMode === "flashcard"
                            ? "bg-[var(--brand-grape)] text-white shadow-sm"
                            : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
                        }`}
                      >
                        <Layers size={13} /> Thẻ lật 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewMode("list")}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-xs font-extrabold transition ${
                          reviewMode === "list"
                            ? "bg-[var(--brand-red)] text-white shadow-sm"
                            : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
                        }`}
                      >
                        <List size={13} /> Danh sách
                      </button>
                    </div>
                  )}
                </div>

                {mistakes.length > 0 ? (
                  reviewMode === "flashcard" ? (
                    <MistakeFlashcards
                      items={mistakes}
                      taskTypeLabels={taskTypeLabels}
                    />
                  ) : (
                    <>
                      <div className="mt-5 space-y-3.5">
                        {visibleMistakes.map((item) => (
                          <article
                            key={item.id}
                            className="rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-cream)]/60 p-4 md:p-5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-display font-extrabold text-[var(--brand-blue-dark)]">
                                {item.examTitle} · Câu {item.position}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-[var(--brand-grape-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                                  {taskTypeLabels[item.taskType] || item.taskType}
                                </span>
                                <SpeakButton
                                  text={stripFormattedText(item.content)}
                                  label="Nghe câu"
                                  compact
                                />
                                <Link
                                  href={`/luyen-de/${item.examSlug}`}
                                  className="font-display font-extrabold text-[var(--brand-red)] hover:underline"
                                >
                                  Làm lại đề →
                                </Link>
                              </div>
                            </div>
                            <p className="mt-2.5 text-sm font-bold leading-6 text-[var(--brand-blue-dark)]">
                              {renderFormattedText(item.content)}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
                              <span className="rounded-xl bg-[var(--brand-red-soft)] px-3 py-1.5 font-bold text-[var(--brand-red-dark)]">
                                Bạn chọn: {stripFormattedText(item.studentAnswer)}
                              </span>
                              <span className="rounded-xl bg-[var(--brand-aqua-soft)] px-3 py-1.5 font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                                Đáp án đúng: {stripFormattedText(item.correctAnswer)}
                              </span>
                              <SpeakButton
                                text={stripFormattedText(item.correctAnswer)}
                                label="Nghe đáp án"
                                rate={0.82}
                                compact
                              />
                            </div>
                            {item.explanation && (
                              <div className="mt-3 rounded-2xl border-2 border-[var(--brand-grape)]/25 bg-[var(--brand-grape-soft)] px-4 py-2.5 text-xs leading-6 text-[var(--brand-blue-dark)]">
                                <strong className="inline-flex items-center gap-1 font-display text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                                  <Lightbulb size={13} /> Giải thích:
                                </strong>{" "}
                                <span className="font-semibold text-[var(--text)]">
                                  {renderFormattedText(item.explanation)}
                                </span>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                      {mistakes.length > 8 && (
                        <div className="mt-4 text-center">
                          <button
                            type="button"
                            onClick={() => setShowAllMistakes((v) => !v)}
                            className="btn-outline min-h-10 px-5 text-xs"
                          >
                            {showAllMistakes
                              ? "Thu gọn danh sách"
                              : `Xem tất cả ${mistakes.length} câu`}
                          </button>
                        </div>
                      )}
                    </>
                  )
                ) : (
                  <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] bg-[var(--surface)]/40 p-8 text-center">
                    <div className="mx-auto flex justify-center">
                      <HannahFoxMascot
                        mood="encourage"
                        size={112}
                        trackCursor
                        interactive
                        ariaLabel="Bé Cáo Hannah cổ vũ"
                      />
                    </div>
                    <p className="mt-4 font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      Chưa có câu làm sai nào trong sổ tay!
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs font-semibold text-[var(--muted)]">
                      Hãy vào kho luyện đề để chinh phục bài mới — các câu sai (nếu có) sẽ tự động biến thành bộ thẻ Flashcard 3D tại đây.
                    </p>
                    <Link href="/luyen-de" className="btn-primary mt-5 min-h-11 px-6 text-xs">
                      <Play size={14} fill="currentColor" /> Vào kho luyện đề
                    </Link>
                  </div>
                )}
              </section>

              {/* Score Trend Chart + Skill Breakdown */}
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="hec-card p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      <TrendingUp size={19} className="text-[var(--brand-aqua)]" />
                      Biểu đồ tiến bộ điểm số
                    </h2>
                    <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--muted)]">
                      {chartAttempts.length} lượt gần nhất
                    </span>
                  </div>
                  {chartAttempts.length > 0 ? (
                    <div className="mt-6">
                      <div className="flex h-44 items-end gap-3 border-b-2 border-[var(--line)] pb-2">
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
                              <span className="font-display text-xs font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                                {item.percent}%
                              </span>
                              <div
                                className={`w-full max-w-12 rounded-t-2xl transition-all group-hover:brightness-105 ${barColor}`}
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
                    <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] p-8 text-center text-sm font-semibold text-[var(--muted)]">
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
                    <div className="mt-5 space-y-4">
                      {skillBreakdown.slice(0, 6).map((skill) => {
                        const label = taskTypeLabels[skill.taskType] || skill.taskType;
                        const badge =
                          skill.accuracyPercent >= 80
                            ? {
                                text: "Điểm mạnh",
                                cls: "bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]",
                                bar: "bg-[var(--brand-aqua)]",
                              }
                            : skill.accuracyPercent >= 60
                              ? {
                                  text: "Khá tốt",
                                  cls: "bg-[var(--brand-amber-soft)] text-[#9e5d00] dark:text-[var(--brand-mango)]",
                                  bar: "bg-[var(--brand-mango)]",
                                }
                              : {
                                  text: "Cần ôn thêm",
                                  cls: "bg-[var(--brand-red-soft)] text-[var(--brand-red-dark)]",
                                  bar: "bg-[var(--brand-red)]",
                                };
                        return (
                          <div key={skill.taskType}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-extrabold text-[var(--brand-blue-dark)]">
                                {label}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 font-display text-[10px] font-extrabold ${badge.cls}`}
                                >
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
                    <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] p-8 text-center text-sm font-semibold text-[var(--muted)]">
                      Hệ thống sẽ tự động phân tích điểm mạnh/yếu ngay sau khi bạn nộp bài có đáp án trắc nghiệm.
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
