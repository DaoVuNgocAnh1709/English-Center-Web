"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, History } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

type Attempt = {
  id: string;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  pending: number;
  teacherFeedback: string | null;
  submittedAt: string | null;
  updatedAt: string;
  createdAt: string;
  exam: { title: string; slug: string };
};

export function StudentExamHistory() {
  const [items, setItems] = useState<Attempt[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const fetchHistory = () => {
      apiFetch(`${process.env.NEXT_PUBLIC_API_URL || "/api"}/student/content/history`)
        .then((response) => (response.ok ? response.json() : []))
        .then((data) => setItems(Array.isArray(data) ? data : []))
        .catch(() => {})
        .finally(() => setLoaded(true));
    };
    fetchHistory();
    window.addEventListener("bp:realtime:attempt-graded", fetchHistory);
    return () => {
      window.removeEventListener("bp:realtime:attempt-graded", fetchHistory);
    };
  }, []);

  if (!loaded) return null;

  return (
    <section id="lich-su" className="scroll-mt-28 bg-[var(--bg-cream)] pb-16">
      <div className="container-shell">
        <div className="hec-card p-6 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
              <History size={20} className="text-[var(--brand-red)]" />
              Lịch sử luyện đề
            </h2>
            <Link
              href="/luyen-de"
              className="inline-flex items-center gap-1 font-display text-sm font-extrabold text-[var(--brand-red)] hover:underline"
            >
              Làm đề mới <ArrowRight size={15} />
            </Link>
          </div>

          <div className="mt-5">
            {items.map((item) => {
              const earned = item.earned + item.manualEarned;
              const possible = item.possible + item.manualPossible;
              return (
                <div key={item.id} className="list-row text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/luyen-de/${item.exam.slug}?attemptId=${encodeURIComponent(item.id)}`}
                          className="font-display text-base font-extrabold text-[var(--brand-blue-dark)] hover:text-[var(--brand-red)]"
                        >
                          {item.exam.title}
                        </Link>
                        <span
                          className={`rounded-full px-3 py-0.5 font-display text-[11px] font-extrabold uppercase ${
                            item.status === "GRADED"
                              ? "bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]"
                              : item.status === "SUBMITTED"
                                ? "bg-[var(--brand-amber-soft)] text-[#9e5d00] dark:text-[var(--brand-mango)]"
                                : "bg-[var(--brand-sky-soft)] text-[var(--brand-sky-dark)] dark:text-[var(--brand-sky)]"
                          }`}
                        >
                          {item.status === "GRADED"
                            ? "Đã chấm"
                            : item.status === "SUBMITTED"
                              ? "Chờ giáo viên chấm"
                              : "Đang làm"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                        Cập nhật {new Date(item.updatedAt).toLocaleString("vi-VN")}
                        {item.status === "SUBMITTED" && item.pending
                          ? " · Còn câu chờ chấm tay"
                          : ""}
                      </p>
                    </div>
                    {item.status === "DRAFT" ? (
                      <Link
                        href={`/luyen-de/${item.exam.slug}?attemptId=${encodeURIComponent(item.id)}`}
                        className="btn-primary min-h-9 px-4 text-xs"
                      >
                        Tiếp tục làm →
                      </Link>
                    ) : (
                      <div className="text-right">
                        <strong className="font-display text-base font-extrabold tabular-nums text-[var(--brand-blue-dark)]">
                          {earned}/{possible} điểm
                        </strong>
                        <Link
                          href={`/luyen-de/${item.exam.slug}?attemptId=${encodeURIComponent(item.id)}`}
                          className="mt-1 block font-display text-xs font-extrabold text-[var(--brand-red)] hover:underline"
                        >
                          Xem chi tiết →
                        </Link>
                      </div>
                    )}
                  </div>
                  {item.teacherFeedback && (
                    <p className="mt-3 rounded-2xl border-2 border-[var(--brand-aqua)]/35 bg-[var(--brand-aqua-soft)] px-4 py-2.5 text-xs font-semibold leading-5 text-[var(--brand-blue-dark)]">
                      <strong>Nhận xét của giáo viên:</strong> {item.teacherFeedback}
                    </p>
                  )}
                </div>
              );
            })}
            {!items.length && (
              <p className="text-sm font-semibold text-[var(--muted)]">
                Bạn chưa nộp bài luyện đề nào khi đăng nhập.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
