"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Clock3, FileCheck2, History, LogIn, Play, RotateCcw, Search } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { PageHero } from "@/components/layout/page-hero";
import { apiFetch } from "@/lib/api-client";
import {
  gradeLabel,
  gradesForLevel,
  schoolLevels,
} from "@/lib/content-options";

type Exam = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  schoolLevel: string;
  grade: number;
  durationMinutes: number;
  questions: { position: number }[];
};

type AttemptHistory = {
  id: string;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  pending: number;
  updatedAt: string;
  exam: { title: string; slug: string };
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";
const levels = [{ value: "", label: "Tất cả" }, ...schoolLevels];

export default function ExamListPage() {
  const router = useRouter();
  const [level, setLevel] = useState("");
  const [grade, setGrade] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Exam | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [history, setHistory] = useState<AttemptHistory[]>([]);
  const [error, setError] = useState("");
  const [realtimeNotice, setRealtimeNotice] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    if (level) query.set("level", level);
    if (grade) query.set("grade", grade);
    fetch(`${api}/public-content/exams?${query}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const nextItems = (await response.json()) as Exam[];
        if (!active) return;
        setItems(nextItems);
        const requestedExam = new URLSearchParams(window.location.search).get("exam");
        const matchingExam = nextItems.find((item) => item.slug === requestedExam);
        if (matchingExam) setSelected(matchingExam);
      })
      .catch(() => active && setError("Chưa tải được danh sách đề."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [level, grade, refreshTick]);

  // Realtime updates when admin publishes or updates an exam
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    const source = new EventSource(`${api}/realtime/public`);
    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          payload?: { title?: string };
        };
        if (parsed.type === "EXAM_PUBLISHED" || parsed.type === "EXAM_UPDATED") {
          setRefreshTick((t) => t + 1);
          if (parsed.type === "EXAM_PUBLISHED") {
            setRealtimeNotice(
              parsed.payload?.title
                ? `Vừa có đề luyện tập mới: "${parsed.payload.title}"!`
                : "Danh sách đề luyện tập vừa được cập nhật mới!",
            );
          }
        }
      } catch {
        // ignore heartbeat
      }
    };
    return () => source.close();
  }, []);

  useEffect(() => {
    apiFetch(`${api}/auth/session`)
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { authenticated: boolean };
        if (!data.authenticated) return;
        setAuthenticated(true);
        const historyResponse = await apiFetch(`${api}/student/content/history`);
        if (historyResponse.ok) setHistory(await historyResponse.json());
      })
      .catch(() => {});
  }, []);

  const selectedHistory = selected
    ? history
        .filter((attempt) => attempt.exam.slug === selected.slug)
        .slice(0, 3)
    : [];

  const guestDraft = useMemo<{
    attemptId?: string;
    participantName?: string;
  } | null>(() => {
    if (typeof window === "undefined" || !selected || authenticated) return null;
    try {
      const raw =
        window.localStorage.getItem(`brightpath-attempt-${selected.id}`) ||
        window.sessionStorage.getItem(`brightpath-attempt-${selected.id}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [selected, authenticated]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("vi");
    if (!q) return items;
    return items.filter((item) =>
      `${item.title} ${item.summary} ${gradeLabel(item.grade)}`
        .toLocaleLowerCase("vi")
        .includes(q),
    );
  }, [items, search]);

  const hasFilters = Boolean(level || grade || search.trim());

  return (
    <>
      <PageHero
        kicker="Luyện đề online"
        title="Chọn đề phù hợp và luyện tập ngay"
        description="Làm bài trực tiếp, chấm điểm tức thì, xem giải thích chi tiết và tự động lưu lịch sử tiến độ."
      />
      <section className="py-8 md:py-12">
        <div className="container-shell">
          {realtimeNotice && (
            <div
              role="status"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-bold text-emerald-800"
            >
              <span>✨ {realtimeNotice}</span>
              <button
                type="button"
                onClick={() => setRealtimeNotice("")}
                className="text-xs font-extrabold underline underline-offset-4"
              >
                Ẩn thông báo
              </button>
            </div>
          )}

          {/* ForumFlash-style single-row pill toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-[240px] flex-1 sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm đề thi..."
                aria-label="Tìm kiếm đề thi"
                className="h-11 w-full rounded-full border border-[var(--line)] bg-[var(--surface-card)] pl-10 pr-4 text-sm font-medium text-[var(--text)] outline-none transition focus:border-[var(--brand-red)]"
              />
            </label>

            <select
              aria-label="Lọc theo cấp học"
              value={level}
              onChange={(event) => {
                setLoading(true);
                setLevel(event.target.value);
                setGrade("");
              }}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
            >
              {levels.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.value ? item.label : "Cấp học: Tất cả"}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo lớp"
              value={grade}
              onChange={(event) => {
                setLoading(true);
                setGrade(event.target.value);
              }}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
            >
              <option value="">Lớp: Tất cả</option>
              {(level
                ? gradesForLevel(level)
                : Array.from({ length: 13 }, (_, i) => i)
              ).map((number) => (
                <option key={number} value={number}>
                  {gradeLabel(number)}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  if (level || grade) setLoading(true);
                  setLevel("");
                  setGrade("");
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 text-xs font-bold text-[var(--muted)] transition hover:border-[var(--brand-red)] hover:text-[var(--brand-red)]"
              >
                <RotateCcw size={13} /> Xóa lọc
              </button>
            )}

            <span className="ml-auto text-sm font-extrabold tabular-nums text-[var(--muted)]">
              {loading ? "Đang tải..." : `${visibleItems.length} đề đang mở`}
            </span>
          </div>

          {error && <p className="mt-6 text-red-700">{error}</p>}

          {loading ? (
            <div className="mt-7 grid gap-5 md:grid-cols-2" aria-busy="true">
              {[1, 2, 3, 4].map((skeleton) => (
                <div
                  key={skeleton}
                  className="hec-card animate-pulse p-6 md:p-7"
                >
                  <div className="h-5 w-28 rounded-full bg-[var(--surface)]" />
                  <div className="mt-4 h-6 w-3/4 rounded bg-[var(--surface)]" />
                  <div className="mt-3 h-4 w-full rounded bg-[var(--surface)]" />
                  <div className="mt-6 h-10 w-36 rounded-xl bg-[var(--surface)]" />
                </div>
              ))}
            </div>
          ) : (
            <div
              className={`mt-7 grid gap-5 ${
                visibleItems.length === 1 ? "grid-cols-1" : "md:grid-cols-2"
              }`}
            >
              {visibleItems.map((item) => (
                <article
                  key={item.id}
                  className="hec-card hec-card-hover flex flex-col justify-between gap-5 p-6 md:p-7"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-[var(--brand-red-soft)] px-3 py-1 text-xs font-extrabold text-[var(--brand-red)]">
                        {
                          levels.find(
                            (levelItem) => levelItem.value === item.schoolLevel,
                          )?.label
                        }{" "}
                        · {gradeLabel(item.grade)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--muted)]">
                        <Clock3 size={14} /> {item.durationMinutes} phút ·{" "}
                        {item.questions.length} câu hỏi
                      </span>
                    </div>
                    <h2 className="mt-4 text-xl font-extrabold text-[var(--brand-blue-dark)] md:text-2xl">
                      {item.title}
                    </h2>
                    <p className="mt-2.5 line-clamp-2 text-sm leading-6 text-[var(--muted)]">
                      {item.summary && item.summary.trim().length > 6
                        ? item.summary
                        : "Luyện tập trực tiếp trên web, tự động lưu tiến độ và chấm điểm ngay sau khi nộp bài."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="btn-outline min-h-10 px-4 text-xs"
                    >
                      Xem chi tiết
                    </button>
                    <Link
                      href={`/luyen-de/${item.slug}`}
                      className="btn-primary min-h-10 px-5 text-xs"
                    >
                      <Play size={14} fill="currentColor" /> Làm bài ngay
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
          {!loading && !visibleItems.length && !error && (
            <div className="hec-card mt-8 p-10 text-center">
              <p className="text-base font-bold text-[var(--brand-blue-dark)]">
                Chưa có đề luyện tập phù hợp với bộ lọc này.
              </p>
              <p className="mt-1.5 text-sm text-[var(--muted)]">
                Hãy xóa bộ lọc hoặc quay lại sau khi giáo viên đăng thêm đề mới.
              </p>
            </div>
          )}
        </div>
      </section>

      {selected && (
        <Modal
          open
          title={selected.title}
          description={`${gradeLabel(selected.grade)} · ${selected.questions.length} câu · ${selected.durationMinutes} phút`}
          onClose={() => setSelected(null)}
          size="md"
        >
          <p className="text-sm font-semibold leading-7 text-[var(--muted)]">
            {selected.summary ||
              "Luyện tập từng câu trực tiếp trên web, tự động lưu tiến độ và chấm điểm tức thì cùng Bé Cáo HEC."}
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border-2 border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] p-4">
              <Clock3 size={19} className="text-[var(--brand-sky-dark)]" />
              <strong className="mt-2 block font-display text-sm text-[var(--brand-blue-dark)]">
                {selected.durationMinutes} phút làm bài
              </strong>
            </div>
            <div className="rounded-2xl border-2 border-[var(--brand-mango)]/40 bg-[var(--brand-amber-soft)] p-4">
              <FileCheck2 size={19} className="text-[#b86e00]" />
              <strong className="mt-2 block font-display text-sm text-[var(--brand-blue-dark)]">
                {selected.questions.length} câu hỏi
              </strong>
            </div>
          </div>

          {authenticated ? (
            <div className="mt-6">
              <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-[var(--brand-blue-dark)]">
                <History size={18} className="text-[var(--brand-red)]" /> Lịch sử gần nhất của bạn
              </h3>
              <div className="mt-3 space-y-2">
                {selectedHistory.map((attempt) => (
                  <Link
                    key={attempt.id}
                    href={`/luyen-de/${selected.slug}?attemptId=${encodeURIComponent(attempt.id)}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] px-4 py-3 text-sm transition-colors hover:border-[var(--brand-red)] hover:bg-[var(--surface)]/50"
                  >
                    <div>
                      <strong className="font-display text-[var(--brand-blue-dark)]">
                        {attempt.status === "DRAFT"
                          ? "Đang làm"
                          : attempt.status === "SUBMITTED"
                            ? "Chờ giáo viên chấm"
                            : "Đã chấm"}
                      </strong>
                      <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                        {new Date(attempt.updatedAt).toLocaleString("vi-VN")}
                      </p>
                    </div>
                    {attempt.status !== "DRAFT" ? (
                      <span className="font-display font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                        {attempt.pending > 0
                          ? `${attempt.pending} câu chờ chấm`
                          : `${attempt.earned + attempt.manualEarned}/${attempt.possible + attempt.manualPossible} điểm`}
                        <span className="ml-2 text-xs text-[var(--brand-red)]">Xem →</span>
                      </span>
                    ) : (
                      <span className="font-display text-xs font-extrabold text-[var(--brand-red)]">Tiếp tục →</span>
                    )}
                  </Link>
                ))}
                {!selectedHistory.length && (
                  <p className="rounded-2xl bg-[var(--surface)] p-4 text-sm font-semibold text-[var(--muted)]">
                    Bạn chưa làm đề này lần nào.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              {guestDraft && (
                <div className="mt-5 rounded-2xl border-2 border-[var(--brand-sky)]/40 bg-[var(--brand-sky-soft)] p-4 text-sm text-[var(--brand-blue-dark)]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-display font-extrabold">Có một bài làm dở trên máy này</p>
                      <p className="mt-0.5 text-xs font-semibold text-[var(--muted)]">
                        Người làm:{" "}
                        <strong>
                          {guestDraft.participantName || "Khách"}
                        </strong>
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--brand-sky)] px-3 py-1 font-display text-xs font-extrabold text-white">
                      Đang làm
                    </span>
                  </div>
                </div>
              )}
              <div className="mt-5 rounded-2xl border-2 border-[var(--brand-mango)]/45 bg-[var(--brand-amber-soft)] p-4 text-sm font-semibold leading-6 text-[#7c4a00] dark:text-[var(--brand-mango)]">
                <strong className="font-display">Đăng nhập để lưu lịch sử làm bài & tích XP!</strong>
                <p className="mt-1 text-xs">
                  Bạn vẫn có thể làm ngay bằng tên khách, hoặc đăng nhập để mở khóa thẻ Flashcard 3D ôn câu sai.
                </p>
                <Link
                  href={{
                    pathname: "/dang-nhap",
                    query: { returnTo: `/luyen-de?exam=${selected.slug}` },
                  }}
                  className="mt-3 inline-flex items-center gap-2 font-display text-xs font-extrabold text-[var(--brand-red-dark)] underline underline-offset-4"
                >
                  <LogIn size={15} /> Đăng nhập tài khoản
                </Link>
              </div>
            </>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 border-t-2 border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="btn-outline"
            >
              Để sau
            </button>
            {guestDraft ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    window.localStorage.removeItem(
                      `brightpath-attempt-${selected.id}`,
                    );
                    window.sessionStorage.removeItem(
                      `brightpath-attempt-${selected.id}`,
                    );
                    router.push(`/luyen-de/${selected.slug}?start=1`);
                  }}
                  className="btn-outline text-slate-600"
                >
                  Làm bài mới
                </button>
                <button
                  type="button"
                  onClick={() => {
                    router.push(`/luyen-de/${selected.slug}`);
                  }}
                  className="btn-primary"
                >
                  <Play size={17} /> Tiếp tục làm bài
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  router.push(`/luyen-de/${selected.slug}`);
                }}
                className="btn-primary"
              >
                <Play size={17} /> Bắt đầu làm bài
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
