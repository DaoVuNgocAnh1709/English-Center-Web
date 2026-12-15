"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Award, Check, Clock3, Crown, Flame, Gem, Play, RotateCcw, Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { gradeLabel } from "@/lib/content-options";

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

const rankTiers = [
  { code: "01", name: "Đồng", minXp: 0, badgeBg: "#b4692c", tint: "rgba(180,105,44,0.14)", Icon: Shield },
  { code: "02", name: "Bạc", minXp: 300, badgeBg: "#64748b", tint: "rgba(100,116,139,0.14)", Icon: Shield },
  { code: "03", name: "Vàng", minXp: 800, badgeBg: "#ca8a04", tint: "rgba(202,138,4,0.15)", Icon: Award },
  { code: "04", name: "Bạch Kim", minXp: 1600, badgeBg: "#0e7490", tint: "rgba(14,116,144,0.14)", Icon: Award },
  { code: "05", name: "Kim Cương", minXp: 2800, badgeBg: "#2563eb", tint: "rgba(37,99,235,0.14)", Icon: Gem },
  { code: "06", name: "Hồng Ngọc", minXp: 4500, badgeBg: "#d91f2a", tint: "rgba(217,31,42,0.16)", Icon: Crown },
] as const;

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

const studyTracks = [
  {
    href: "/luyen-de",
    title: "Luyện đề theo cấp học",
    description:
      "Đề trắc nghiệm, điền khuyết, bài đọc song song và bài nghe Audio có chỉnh tốc độ. Chấm điểm & giải thích tức thì.",
    cta: "Vào kho đề",
    image: "/images/hec-card-exam.jpg",
    alt: "Minh họa luyện đề trực tuyến",
  },
  {
    href: "/on-tap",
    title: "Ôn tập & Sổ tay câu sai",
    description:
      "Biểu đồ tiến bộ điểm số, phân tích điểm mạnh – điểm yếu theo từng dạng bài và danh sách câu cần ôn lại.",
    cta: "Mở sổ tay",
    image: "/images/hec-card-review.jpg",
    alt: "Minh họa sổ tay ôn tập và tiến bộ",
  },
  {
    href: "/thu-vien",
    title: "Thư viện học liệu",
    description:
      "Kho tài liệu PDF, chuyên đề ngữ pháp – từ vựng và video bài giảng phân loại rõ ràng theo từng lớp.",
    cta: "Xem học liệu",
    image: "/images/hec-card-library.jpg",
    alt: "Minh họa thư viện học liệu tiếng Anh",
  },
] as const;

function computeStage(xp: number) {
  let idx = 0;
  for (let i = rankTiers.length - 1; i >= 0; i--) {
    if (xp >= rankTiers[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = rankTiers[idx];
  const next = rankTiers[idx + 1] || null;
  const remaining = next ? Math.max(0, next.minXp - xp) : 0;
  const percent = next
    ? Math.min(
        100,
        Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100),
      )
    : 100;
  return { idx, current, next, remaining, percent };
}

export function HecHomeHub() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [materialCount, setMaterialCount] = useState<number>(0);
  const [student, setStudent] = useState<StudentSummary | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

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
  const todayIdx = vietnamWeekdayIndex();
  const weekActivity =
    student?.gamification?.weekActivity ||
    Array.from({ length: 7 }, (_, i) => ({
      active: false,
      isToday: i === todayIdx,
    }));
  const stage = computeStage(xp);
  const activeDraft = student?.activeDrafts?.[0] || null;
  const featuredExams = exams.slice(0, 6);

  return (
    <div className="pb-12 pt-4 md:pt-5">
      <div className="container-shell space-y-8 md:space-y-10">
        {/* 1. ForumFlash-proportioned Seamless Crimson Hero Banner */}
        <section className="relative overflow-hidden rounded-[26px] bg-[#76111e] text-white md:rounded-[36px]">
          <div className="grid items-center lg:grid-cols-[48%_52%]">
            <div className="relative z-10 p-6 sm:p-8 md:p-10 lg:py-10 lg:pl-12 lg:pr-4">
              <h1 className="text-[28px] font-extrabold leading-[1.12] tracking-[-.04em] text-white sm:text-[36px] lg:text-[44px]">
                Luyện theo từng đề,
                <br />
                <span className="text-[#ffbdc2]">nhớ theo từng bài.</span>
              </h1>

              {/* 3 Stats separated by vertical hairlines — exact ForumFlash rhythm */}
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 sm:mt-7 sm:gap-x-8">
                <div>
                  <strong className="block text-[26px] font-black leading-none tabular-nums text-white md:text-[34px]">
                    {exams.length}
                  </strong>
                  <span className="mt-1.5 block text-xs font-semibold text-white/75">
                    đề luyện online
                  </span>
                </div>
                <span className="hidden h-10 w-px bg-white/20 sm:block" />
                <div>
                  <strong className="block text-[26px] font-black leading-none tabular-nums text-white md:text-[34px]">
                    {materialCount}
                  </strong>
                  <span className="mt-1.5 block text-xs font-semibold text-white/75">
                    học liệu PDF & Video
                  </span>
                </div>
                <span className="hidden h-10 w-px bg-white/20 sm:block" />
                <div>
                  <strong className="block text-[26px] font-black leading-none text-white md:text-[34px]">
                    Lớp 1–12
                  </strong>
                  <span className="mt-1.5 block text-xs font-semibold text-white/75">
                    Tiểu học – THPT
                  </span>
                </div>
              </div>

              {/* High-contrast Hero CTAs (single-line crisp on 390px mobile + immune to Dark Mode) */}
              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                <Link
                  href="/luyen-de"
                  className="hero-cta-white inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[13px] bg-white px-3 text-[13px] font-extrabold text-[#76111e] transition hover:-translate-y-0.5 hover:bg-[#fff4f5] sm:min-w-[180px] sm:gap-2 sm:px-6 sm:text-sm"
                >
                  <Play size={14} fill="currentColor" className="shrink-0" /> Luyện đề ngay
                </Link>
                <Link
                  href="/on-tap"
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[13px] border border-white/30 bg-white/10 px-3 text-[13px] font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-white/20 sm:gap-2 sm:px-6 sm:text-sm"
                >
                  <RotateCcw size={14} className="shrink-0" /> Sổ tay ôn tập
                </Link>
              </div>
            </div>

            {/* Seamless Edge-to-Edge Crimson Cartoon Art */}
            <div className="relative h-[210px] sm:h-[260px] lg:h-[325px]">
              <Image
                src="/images/hec-hero-banner.jpg"
                alt="Học sinh luyện tiếng Anh trên HECFlash"
                fill
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 1024px) 100vw, 52vw"
                className="object-cover object-center"
              />
              {/* Soft left fade on desktop so text transitions organically into illustration */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-24 bg-gradient-to-r from-[#76111e] to-transparent lg:block"
              />
            </div>
          </div>
        </section>

        {/* 2. HECFlash 6-Tier Rank System (Đồng → Bạc → Vàng → Bạch Kim → Kim Cương → Hồng Ngọc) + Weekly Streak */}
        <section className="rounded-[26px] border border-[var(--line)] bg-[var(--surface-card)] p-6 sm:p-8 md:rounded-[36px] lg:p-11">
          <div className="grid items-center gap-8 lg:grid-cols-[1.22fr_.82fr] lg:gap-12">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-sm"
                    style={{ backgroundColor: stage.current.badgeBg }}
                  >
                    <stage.current.Icon size={22} />
                  </span>
                  <div>
                    <h2 className="text-2xl font-extrabold tracking-[-.035em] text-[var(--brand-blue-dark)] sm:text-3xl md:text-[40px] md:leading-none">
                      Hạng {stage.current.name}
                    </h2>
                  </div>
                </div>
                {student ? (
                  <span className="rounded-full bg-[var(--brand-red-soft)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--brand-red)]">
                    {xp.toLocaleString("vi-VN")} XP tích lũy
                  </span>
                ) : (
                  <Link
                    href="/dang-nhap"
                    className="text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                  >
                    Đăng nhập để tích điểm thăng hạng →
                  </Link>
                )}
              </div>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)] md:text-[15px]">
                Hoàn thành đề luyện và ôn tập mỗi ngày để tích lũy XP, mở khóa huy hiệu từ{" "}
                <strong className="text-[var(--brand-blue-dark)]">Đồng</strong> lên{" "}
                <strong className="text-[var(--brand-red)]">Hồng Ngọc</strong>.
              </p>

              {/* Rank XP Progress Box */}
              <div className="mt-6 rounded-[22px] bg-[var(--brand-red-soft)] p-5 md:p-6">
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm font-extrabold text-[var(--brand-blue-dark)] md:text-[15px]">
                    {stage.next
                      ? `Còn ${stage.remaining.toLocaleString("vi-VN")} XP để lên Hạng ${stage.next.name}`
                      : "Chúc mừng! Bạn đã đạt Hạng tối thượng — Hồng Ngọc!"}
                  </strong>
                  <span className="rounded-full bg-[var(--surface-card)] px-3 py-1 text-xs font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                    {stage.percent}%
                  </span>
                </div>

                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[var(--brand-red)]/15">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(stage.percent, 3)}%`,
                      backgroundColor: stage.current.badgeBg,
                    }}
                  />
                </div>

                {/* 6 Rank Tiers */}
                <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {rankTiers.map((item, i) => {
                    const TierIcon = item.Icon;
                    const isCurrent = i === stage.idx;
                    const isDone = i < stage.idx;
                    return (
                      <div
                        key={item.code}
                        className="flex flex-col items-center text-center"
                      >
                        <span
                          className={`grid h-10 w-10 place-items-center rounded-xl text-xs font-extrabold transition ${
                            isCurrent
                              ? "text-white shadow-md ring-2 ring-offset-2 ring-offset-transparent"
                              : isDone
                                ? "text-white opacity-85"
                                : "bg-[var(--surface-card)]/80 text-[var(--muted)]"
                          }`}
                          style={
                            isCurrent || isDone
                              ? { backgroundColor: item.badgeBg }
                              : undefined
                          }
                        >
                          {isDone ? <Check size={16} /> : <TierIcon size={17} />}
                        </span>
                        <span
                          className={`mt-1.5 text-[11px] leading-tight ${
                            isCurrent
                              ? "font-extrabold text-[var(--brand-blue-dark)]"
                              : "font-semibold text-[var(--muted)]"
                          }`}
                        >
                          {item.name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Weekly Streak Box */}
              <div className="mt-4 rounded-[22px] bg-[var(--brand-amber-soft)] p-5 md:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--surface-card)] text-[var(--brand-red)] shadow-sm">
                      <Flame size={22} />
                    </span>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <strong className="text-2xl font-black leading-none tabular-nums text-[var(--brand-blue-dark)]">
                          {streakDays}
                        </strong>
                        <span className="text-sm font-extrabold text-[var(--brand-blue-dark)]">
                          ngày học liên tiếp
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                        {activeDraft ? (
                          <Link
                            href={`/luyen-de/${activeDraft.examSlug}`}
                            className="font-extrabold text-[var(--brand-red)] underline underline-offset-2"
                          >
                            Đang làm dở: {activeDraft.examTitle} (
                            {activeDraft.answeredCount}/{activeDraft.totalQuestions} câu) →
                          </Link>
                        ) : (
                          "Hoàn thành một đề hoặc ôn tập sổ tay câu sai mỗi ngày để giữ chuỗi lửa."
                        )}
                      </p>
                    </div>
                  </div>

                  {/* 7-day Mon–Sun Dots */}
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    {weekLabels.map((day, idx) => {
                      const info = weekActivity[idx];
                      return (
                        <div
                          key={day}
                          className="flex flex-col items-center gap-1.5"
                        >
                          <span className="text-[11px] font-bold text-[var(--muted)]">
                            {day}
                          </span>
                          <span
                            className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold transition ${
                              info?.active
                                ? "bg-[var(--brand-red)] text-white"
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
              </div>
            </div>

            {/* Gleaming Crimson-Ruby & Metallic Rank Crest Art */}
            <div className="hec-art-seedling hidden overflow-hidden rounded-[24px] bg-[#fffcf8] lg:block">
              <Image
                src="/images/hec-rank-crest.jpg"
                alt="Huy hiệu xếp hạng HECFlash từ Đồng đến Hồng Ngọc"
                width={800}
                height={600}
                sizes="38vw"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* 3. ForumFlash-Scale 3-Column Study Tracks */}
        <section>
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="text-2xl font-extrabold tracking-[-.03em] text-[var(--brand-blue-dark)] md:text-[32px]">
              Chọn nội dung học
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
            {studyTracks.map((track) => (
              <Link
                key={track.href}
                href={track.href}
                className="hec-card hec-card-hover group flex flex-col p-3"
              >
                <div className="hec-art-frame overflow-hidden rounded-[20px] bg-[#f9f7f2]">
                  <Image
                    src={track.image}
                    alt={track.alt}
                    width={640}
                    height={480}
                    sizes="(max-width: 768px) 100vw, 31vw"
                    className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col px-3 pb-3 pt-5 md:px-4 md:pb-4">
                  <h3 className="text-xl font-extrabold tracking-[-.02em] text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)] md:text-[24px]">
                    {track.title}
                  </h3>
                  <p className="mt-2.5 flex-1 text-sm leading-6 text-[var(--muted)] md:text-[15px]">
                    {track.description}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--brand-red)]">
                    {track.cta}
                    <ArrowRight
                      size={15}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. Latest Published Exams (adaptive grid so 1–2 exams never look lonely) */}
        {featuredExams.length > 0 && (
          <section>
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-2xl font-extrabold tracking-[-.03em] text-[var(--brand-blue-dark)] md:text-[32px]">
                Đề luyện mới cập nhật
              </h2>
              <Link
                href="/luyen-de"
                className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--brand-red)] hover:underline"
              >
                Xem tất cả ({exams.length}) <ArrowRight size={15} />
              </Link>
            </div>
            <div
              className={`grid gap-5 ${
                featuredExams.length === 1
                  ? "grid-cols-1"
                  : featuredExams.length === 2
                    ? "md:grid-cols-2"
                    : "sm:grid-cols-2 lg:grid-cols-3"
              }`}
            >
              {featuredExams.map((exam) => (
                <Link
                  key={exam.id}
                  href={`/luyen-de/${exam.slug}`}
                  className="hec-card hec-card-hover group flex flex-col justify-between p-6"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="rounded-full bg-[var(--brand-red-soft)] px-3 py-1 text-xs font-extrabold text-[var(--brand-red)]">
                        {gradeLabel(exam.grade)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                        <Clock3 size={14} /> {exam.durationMinutes} phút
                      </span>
                    </div>
                    <h3 className="mt-3.5 text-lg font-extrabold leading-snug text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)] md:text-xl">
                      {exam.title}
                    </h3>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-3.5 text-sm font-bold">
                    <span className="text-[var(--muted)]">
                      {exam.questions.length} câu hỏi
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--brand-red)]">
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
