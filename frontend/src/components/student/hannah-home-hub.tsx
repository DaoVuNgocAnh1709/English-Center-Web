"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Clock3,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  Lock,
  Play,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { HannahCompanionStage } from "@/components/mascot/hannah-companion-stage";
import { RANK_TIERS, RankEmblem } from "@/components/student/rank-emblem";
import { apiFetch } from "@/lib/api-client";
import { gradeLabel } from "@/lib/content-options";
import { playStepClick } from "@/lib/sound-engine";

type PublicExam = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  grade: number;
  durationMinutes: number;
  questions: { position: number }[];
};

type StudentSummary = {
  user: { fullName: string; role: string };
  metrics: {
    completedExams?: number;
    averageScorePercent?: number;
    mistakeCount?: number;
  };
  gamification?: {
    xp: number;
    streakDays: number;
    weekActivity: { active: boolean; isToday: boolean }[];
  };
  activeDrafts?: {
    attemptId: string;
    examSlug: string;
    examTitle: string;
    answeredCount: number;
    totalQuestions: number;
    remainingSeconds: number;
  }[];
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";
const weekLabels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const weekdayShortToIdx: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

function vietnamWeekdayIndex(): number {
  try {
    const short = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Ho_Chi_Minh",
      weekday: "short",
    }).format(new Date());
    return weekdayShortToIdx[short] ?? 0;
  } catch {
    return 0;
  }
}

function computeStage(xp: number) {
  let idx = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (xp >= RANK_TIERS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1] || null;
  const remaining = next ? Math.max(0, next.minXp - xp) : 0;
  const percent = next
    ? Math.min(
        100,
        Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100),
      )
    : 100;
  return { idx, current, next, remaining, percent };
}

export function HannahHomeHub() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [materialCount, setMaterialCount] = useState<number>(0);
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${api}/public-content/exams`)
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
      fetch(`${api}/public-content/materials`)
        .then((res) => (res.ok ? res.json() : []))
        .catch(() => []),
    ]).then(([examList, matList]) => {
      if (!active) return;
      if (Array.isArray(examList)) setExams(examList);
      if (Array.isArray(matList)) setMaterialCount(matList.length);
    });
    return () => {
      active = false;
    };
  }, [refreshTick]);

  // Realtime SSE refresh when a new exam is published
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined")
      return;
    const source = new EventSource(`${api}/realtime/public`);
    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        if (parsed.type === "EXAM_PUBLISHED" || parsed.type === "EXAM_UPDATED") {
          setRefreshTick((t) => t + 1);
        }
      } catch {}
    };
    return () => source.close();
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${api}/auth/session`, { credentials: "include" })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const session = (await res.json()) as {
          authenticated?: boolean;
          user?: { role?: string } | null;
        };
        if (!session.authenticated || session.user?.role !== "STUDENT") return;
        const overviewRes = await apiFetch(`${api}/portal/overview`);
        if (!active || !overviewRes.ok) return;
        const data = (await overviewRes.json()) as StudentSummary;
        if (active && data?.user?.role === "STUDENT") setStudent(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const xp = student?.gamification?.xp ?? 0;
  const streakDays = student?.gamification?.streakDays ?? 0;
  const mistakeCount = student?.metrics?.mistakeCount ?? 0;
  const todayIdx = vietnamWeekdayIndex();
  const weekActivity =
    student?.gamification?.weekActivity ||
    Array.from({ length: 7 }, (_, i) => ({
      active: false,
      isToday: i === todayIdx,
    }));
  const stage = computeStage(xp);
  const displayIdx = previewIdx !== null ? previewIdx : stage.idx;
  const displayTier = RANK_TIERS[displayIdx];
  const isPreviewingOther = previewIdx !== null && previewIdx !== stage.idx;
  const isLockedPreview = displayIdx > stage.idx;

  const activeDraft = student?.activeDrafts?.[0] || null;
  const quickExams = exams.slice(0, 3);
  const extraExams = exams.slice(3, 9);

  return (
    <div className="pb-14 pt-6 md:pt-8">
      <div className="container-shell space-y-8 md:space-y-10">
        {/* BAND 1: Open Asymmetric Split Hero + Live Interactive Bé Cáo Hannah Stage */}
        <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <h1 className="font-display text-[34px] font-extrabold leading-[1.08] tracking-[-.025em] text-[var(--brand-blue-dark)] sm:text-[44px] lg:text-[52px]">
              Học tiếng Anh thật vui,{" "}
              <span className="relative inline-block text-[var(--brand-red)]">
                chinh phục mỗi ngày.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 280 14"
                  className="pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 10 Q72 2 142 8 T277 6"
                    fill="none"
                    stroke="#FFB703"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-5 max-w-[56ch] text-[15px] font-semibold leading-7 text-[var(--muted)] sm:text-base">
              Công cụ tự học tại <strong className="text-[var(--brand-blue-dark)]">HannahCenter</strong> giúp bạn luyện đề từng câu tập trung, ôn câu sai bằng thẻ Flashcard 3D và luyện phát âm chuẩn mỗi ngày.
            </p>

            {/* Active Draft Resume Strip (only when returning with unfinished exam) */}
            {activeDraft && (
              <Link
                href={`/luyen-de/${activeDraft.examSlug}`}
                className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--brand-mango-dark)]/45 bg-[var(--brand-amber-soft)] px-4 py-3 transition hover:border-[var(--brand-red)]"
              >
                <div className="min-w-0">
                  <span className="block font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
                    Đang làm dở: {activeDraft.examTitle}
                  </span>
                  <span className="text-xs font-bold text-[var(--muted)]">
                    Đã làm {activeDraft.answeredCount}/{activeDraft.totalQuestions} câu · Còn ~
                    {Math.max(1, Math.ceil(activeDraft.remainingSeconds / 60))} phút
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-red)] px-3.5 py-1.5 font-display text-xs font-extrabold text-white">
                  Làm tiếp <ArrowRight size={13} />
                </span>
              </Link>
            )}

            {/* Primary & Secondary 3D Tactile CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/luyen-de" className="btn-primary min-h-12 px-6 text-sm">
                <Play size={16} fill="currentColor" /> Bắt đầu luyện đề
              </Link>
              <Link href="/on-tap" className="btn-mango min-h-12 px-5 text-sm">
                <RotateCcw size={16} /> Ôn thẻ Flashcard 3D
              </Link>
            </div>

            {/* Quiet Clean Live Summary Strip */}
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-t-2 border-[var(--line)] pt-5 text-sm font-bold text-[var(--muted)]">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-red)]" />
                <strong className="font-display text-base font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                  {exams.length}
                </strong>{" "}
                đề luyện trực tuyến
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-sky)]" />
                <strong className="font-display text-base font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                  {materialCount}
                </strong>{" "}
                học liệu PDF & Video
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-aqua)]" />
                <strong className="font-display text-base font-extrabold text-[var(--brand-blue-dark)]">
                  Lớp 1–12
                </strong>{" "}
                Tiểu học – THPT
              </span>
            </div>
          </div>

          {/* Right: Live Animated & Interactive Bé Cáo Hannah Playground */}
          <div className="lg:col-span-5">
            <HannahCompanionStage
              studentName={student?.user?.fullName}
              activeDraftTitle={activeDraft?.examTitle}
            />
          </div>
        </section>

        {/* BAND 2: Instant-Action Bento Workspace (Live Exam Hub + Stacked Tool Cards) */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Left 7 Cols: Live Published Exams Quick-Launch Hub */}
          <div className="hec-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--brand-red-soft)] text-[var(--brand-red)]">
                    <FileText size={21} />
                  </span>
                  <div>
                    <h2 className="font-display text-xl font-extrabold text-[var(--brand-blue-dark)] sm:text-2xl">
                      Vào làm đề ngay
                    </h2>
                    <p className="text-xs font-semibold text-[var(--muted)]">
                      Làm từng câu tập trung, tự động lưu & chấm điểm tức thì
                    </p>
                  </div>
                </div>
                <Link
                  href="/luyen-de"
                  className="inline-flex items-center gap-1 font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline sm:text-sm"
                >
                  Tất cả đề ({exams.length}) <ArrowRight size={14} />
                </Link>
              </div>

              {quickExams.length > 0 ? (
                <div className="mt-5 divide-y-2 divide-[var(--line)]">
                  {quickExams.map((exam) => (
                    <Link
                      key={exam.id}
                      href={`/luyen-de/${exam.slug}`}
                      className="group flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1 last:pb-1 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[var(--brand-red-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-red)]">
                            {gradeLabel(exam.grade)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--muted)]">
                            <Clock3 size={13} /> {exam.durationMinutes} phút ·{" "}
                            {exam.questions.length} câu
                          </span>
                        </div>
                        <h3 className="mt-1.5 truncate font-display text-base font-extrabold text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)] sm:text-lg">
                          {exam.title}
                        </h3>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-cream)] px-3.5 py-2 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] transition group-hover:border-[var(--brand-red)] group-hover:bg-[var(--brand-red)] group-hover:text-white">
                        Làm bài <ArrowRight size={14} />
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border-2 border-dashed border-[var(--line)] p-6 text-center text-sm font-semibold text-[var(--muted)]">
                  Hiện chưa có đề luyện nào được mở. Giáo viên sẽ sớm cập nhật đề mới!
                </div>
              )}

              {/* Compact study feature strip when 1-2 exams are published so Bento stays balanced */}
              {quickExams.length > 0 && quickExams.length <= 2 && (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      title: "1 câu / màn hình",
                      desc: "Tập trung tuyệt đối, bấm mũi tên chuyển câu",
                    },
                    {
                      title: "Tô sáng bài đọc",
                      desc: "Highlight 3 màu trực tiếp trên đoạn văn",
                    },
                    {
                      title: "Nghe phát âm",
                      desc: "Đọc chuẩn câu hỏi & đáp án tiếng Anh",
                    },
                  ].map((feat) => (
                    <div
                      key={feat.title}
                      className="rounded-2xl bg-[var(--surface)]/75 px-3.5 py-3"
                    >
                      <strong className="block font-display text-xs font-extrabold text-[var(--brand-blue-dark)]">
                        {feat.title}
                      </strong>
                      <span className="mt-0.5 block text-[11px] font-semibold leading-4 text-[var(--muted)]">
                        {feat.desc}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--line)] pt-4 text-xs font-bold text-[var(--muted)]">
              <span>Hỗ trợ bài đọc song song, tô sáng câu & bài nghe có chỉnh tốc độ</span>
              <Link
                href="/luyen-de"
                className="font-display font-extrabold text-[var(--brand-blue-dark)] hover:text-[var(--brand-red)]"
              >
                Lọc theo lớp 1–12 →
              </Link>
            </div>
          </div>

          {/* Right 5 Cols: Two Horizontal Quick-Tool Cards + Course Shortcut */}
          <div className="grid gap-5 lg:col-span-5">
            <Link
              href="/on-tap"
              className="hec-card hec-card-hover group flex items-center gap-4 p-5 sm:p-6"
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua)] text-white shadow-[0_4px_0_var(--brand-aqua-dark)] transition-transform group-hover:scale-105">
                <Layers size={25} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)] group-hover:text-[var(--brand-aqua-dark)] dark:group-hover:text-[var(--brand-aqua)]">
                    Ôn câu sai · Flashcard 3D
                  </h2>
                  {student && mistakeCount > 0 && (
                    <span className="rounded-full bg-[var(--brand-aqua-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                      {mistakeCount} câu
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold leading-5 text-[var(--muted)]">
                  Lật thẻ 3D ghi nhớ câu hay nhầm, bấm nghe phát âm và theo dõi biểu đồ tiến bộ.
                </p>
              </div>
              <ArrowRight
                size={18}
                className="shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--brand-aqua)]"
              />
            </Link>

            <Link
              href="/thu-vien"
              className="hec-card hec-card-hover group flex items-center gap-4 p-5 sm:p-6"
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-[var(--brand-sky-dark)] bg-[var(--brand-sky)] text-white shadow-[0_4px_0_var(--brand-sky-dark)] transition-transform group-hover:scale-105">
                <BookOpenCheck size={25} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)] group-hover:text-[var(--brand-sky-dark)] dark:group-hover:text-[var(--brand-sky)]">
                    Thư viện học liệu
                  </h2>
                  <span className="rounded-full bg-[var(--brand-sky-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-sky-dark)] dark:text-[var(--brand-sky)]">
                    {materialCount} tài liệu
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold leading-5 text-[var(--muted)]">
                  Tài liệu PDF, chuyên đề ngữ pháp – từ vựng và video bài giảng gọn gàng theo từng lớp.
                </p>
              </div>
              <ArrowRight
                size={18}
                className="shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--brand-sky)]"
              />
            </Link>

            <Link
              href="/khoa-hoc"
              className="flex items-center justify-between gap-3 rounded-[22px] border-2 border-[var(--line)] bg-[var(--surface)]/80 px-5 py-3.5 font-display text-sm font-extrabold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-grape)] hover:bg-[var(--brand-grape-soft)]"
            >
              <span className="flex items-center gap-2.5">
                <GraduationCap size={18} className="text-[var(--brand-grape)]" />
                Xem lộ trình khóa học HannahCenter
              </span>
              <ArrowRight size={15} className="text-[var(--brand-grape)]" />
            </Link>
          </div>
        </section>

        {/* BAND 3: Split 2-Card Dynamic Rank Trophy Shelf + Standalone Daily Streak */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* Left 8 Cols: Dynamic Tier-Matched SVG Rank Emblem + Interactive 6-Tier Ladder */}
          <div className="hec-card p-6 sm:p-7 lg:col-span-8">
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
              {/* Dynamic Vector Rank Crest (always matches active or inspected tier!) */}
              <div className="flex shrink-0 flex-col items-center">
                <RankEmblem
                  tier={displayTier.key}
                  size={136}
                  locked={isLockedPreview}
                />
                {isPreviewingOther && (
                  <button
                    type="button"
                    onClick={() => {
                      playStepClick();
                      setPreviewIdx(null);
                    }}
                    className="mt-1 text-xs font-extrabold text-[var(--brand-red)] underline underline-offset-2"
                  >
                    Về hạng hiện tại ({stage.current.name})
                  </button>
                )}
              </div>

              {/* Rank Details + XP Meter */}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
                    <h2 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] sm:text-3xl">
                      Hạng {displayTier.name}
                    </h2>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1 font-display text-xs font-extrabold"
                      style={{
                        backgroundColor: displayTier.softBg,
                        color: displayTier.accentDark,
                      }}
                    >
                      {displayIdx === stage.idx ? (
                        "Hạng hiện tại"
                      ) : isLockedPreview ? (
                        <>
                          <Lock size={11} /> Mở khóa từ {displayTier.minXp.toLocaleString("vi-VN")} XP
                        </>
                      ) : (
                        <>
                          <Check size={12} /> Đã đạt
                        </>
                      )}
                    </span>
                  </div>

                  {student ? (
                    <span className="rounded-full bg-[var(--surface)] px-3 py-1 font-display text-xs font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                      {xp.toLocaleString("vi-VN")} XP
                    </span>
                  ) : (
                    <Link
                      href="/dang-nhap"
                      className="font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                    >
                      Đăng nhập lưu XP →
                    </Link>
                  )}
                </div>

                <p className="mt-2 text-sm font-semibold text-[var(--muted)]">
                  {displayTier.tagline}. Nhấn vào từng huy hiệu bên dưới để xem trước các bậc cao hơn.
                </p>

                {/* Progress Bar toward Next Rank */}
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                    <span className="text-[var(--brand-blue-dark)]">
                      {isLockedPreview
                        ? `Cần thêm ${Math.max(0, displayTier.minXp - xp).toLocaleString("vi-VN")} XP để đạt Hạng ${displayTier.name}`
                        : stage.next
                          ? `Còn ${stage.remaining.toLocaleString("vi-VN")} XP để lên Hạng ${stage.next.name}`
                          : "Xuất sắc! Bạn đã chinh phục Hạng tối thượng Hồng Ngọc!"}
                    </span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {isLockedPreview
                        ? `${Math.min(100, Math.round((xp / Math.max(1, displayTier.minXp)) * 100))}%`
                        : `${stage.percent}%`}
                    </span>
                  </div>
                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-[var(--surface)] p-0.5">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(
                          isLockedPreview
                            ? Math.min(100, Math.round((xp / Math.max(1, displayTier.minXp)) * 100))
                            : stage.percent,
                          4,
                        )}%`,
                        backgroundColor: displayTier.accent,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive 6-Tier Medallion Strip */}
            <div className="mt-6 grid grid-cols-3 gap-2 border-t-2 border-[var(--line)] pt-5 sm:grid-cols-6">
              {RANK_TIERS.map((tier, idx) => {
                const isSelected = idx === displayIdx;
                const isCurrent = idx === stage.idx;
                const isUnlocked = idx <= stage.idx;
                return (
                  <button
                    key={tier.key}
                    type="button"
                    onClick={() => {
                      playStepClick();
                      setPreviewIdx(idx === stage.idx ? null : idx);
                    }}
                    aria-pressed={isSelected}
                    className={`group flex flex-col items-center rounded-2xl border-2 px-2 py-2.5 text-center transition ${
                      isSelected
                        ? "border-[var(--brand-blue-dark)] bg-[var(--surface)] shadow-sm"
                        : "border-transparent bg-transparent hover:border-[var(--line)] hover:bg-[var(--surface)]/50"
                    }`}
                  >
                    <span
                      className="grid h-9 w-9 place-items-center rounded-xl font-display text-xs font-extrabold transition-transform group-hover:scale-105"
                      style={{
                        backgroundColor: isUnlocked ? tier.accent : tier.softBg,
                        color: isUnlocked ? "#FFFFFF" : tier.accentDark,
                      }}
                    >
                      {idx < stage.idx ? (
                        <Check size={16} />
                      ) : (
                        tier.code
                      )}
                    </span>
                    <span
                      className={`mt-1.5 font-display text-xs leading-tight ${
                        isSelected || isCurrent
                          ? "font-extrabold text-[var(--brand-blue-dark)]"
                          : "font-bold text-[var(--muted)]"
                      }`}
                    >
                      {tier.name}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold tabular-nums text-[var(--muted)]">
                      {tier.minXp === 0 ? "Khởi đầu" : `${tier.minXp} XP`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 4 Cols: Standalone Weekly Fire Streak Card */}
          <div className="flex flex-col justify-between rounded-[26px] border-2 border-[var(--brand-mango-dark)]/35 bg-[var(--brand-amber-soft)] p-6 shadow-[0_6px_0_rgba(217,138,0,0.16)] lg:col-span-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-[var(--brand-mango-dark)] bg-[var(--brand-mango)] text-[#2d223c] shadow-[0_3px_0_var(--brand-mango-dark)]">
                  <Flame size={24} className="fill-[#ff4b5c] text-[#b91c2c]" />
                </span>
                <span className="rounded-full bg-[var(--surface-card)] px-3 py-1 font-display text-xs font-extrabold text-[var(--brand-blue-dark)]">
                  Tuần này
                </span>
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <strong className="font-display text-4xl font-extrabold leading-none tabular-nums text-[var(--brand-blue-dark)]">
                  {streakDays}
                </strong>
                <span className="font-display text-base font-extrabold text-[var(--brand-blue-dark)]">
                  ngày học liên tiếp
                </span>
              </div>

              <p className="mt-2 text-xs font-semibold leading-5 text-[var(--muted)]">
                Hoàn thành 1 đề luyện tập hoặc ôn thẻ Flashcard 3D mỗi ngày để giữ chuỗi lửa không tắt.
              </p>

              {/* 7-Day Ring Row */}
              <div className="mt-5 grid grid-cols-7 gap-1.5">
                {weekLabels.map((day, idx) => {
                  const info = weekActivity[idx];
                  return (
                    <div key={day} className="flex flex-col items-center gap-1.5">
                      <span className="text-[11px] font-extrabold text-[var(--muted)]">
                        {day}
                      </span>
                      <span
                        className={`grid h-9 w-9 place-items-center rounded-full text-xs font-extrabold transition ${
                          info?.active
                            ? "bg-[var(--brand-red)] text-white shadow-sm"
                            : info?.isToday
                              ? "border-2 border-dashed border-[var(--brand-red)] bg-[var(--surface-card)] text-[var(--brand-red)]"
                              : "bg-[var(--surface-card)]/75 text-transparent"
                        }`}
                      >
                        {info?.active ? <Check size={14} /> : "•"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <Link
              href={activeDraft ? `/luyen-de/${activeDraft.examSlug}` : "/luyen-de"}
              className="btn-primary mt-6 min-h-11 w-full text-xs"
            >
              {activeDraft ? "Tiếp tục đề đang làm" : "Thắp chuỗi lửa hôm nay"}
              <ArrowRight size={14} />
            </Link>
          </div>
        </section>

        {/* BAND 4: Additional Published Exams (only rendered if more than 3 exams exist) */}
        {extraExams.length > 0 && (
          <section>
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
                Khám phá thêm đề luyện
              </h2>
              <Link
                href="/luyen-de"
                className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold text-[var(--brand-red)] hover:underline"
              >
                Xem toàn bộ ({exams.length}) <ArrowRight size={15} />
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {extraExams.map((exam) => (
                <Link
                  key={exam.id}
                  href={`/luyen-de/${exam.slug}`}
                  className="hec-card hec-card-hover group flex flex-col justify-between p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="rounded-full bg-[var(--brand-red-soft)] px-3 py-1 font-display text-xs font-extrabold text-[var(--brand-red)]">
                        {gradeLabel(exam.grade)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                        <Clock3 size={14} /> {exam.durationMinutes} phút
                      </span>
                    </div>
                    <h3 className="mt-3.5 font-display text-lg font-extrabold leading-snug text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)]">
                      {exam.title}
                    </h3>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t-2 border-[var(--line)] pt-3.5 text-sm font-bold">
                    <span className="text-[var(--muted)]">
                      {exam.questions.length} câu hỏi
                    </span>
                    <span className="inline-flex items-center gap-1 font-display font-extrabold text-[var(--brand-red)]">
                      Làm bài <ArrowRight size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
