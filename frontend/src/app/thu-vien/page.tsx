"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, RotateCcw, Search } from "lucide-react";
import { PageHero } from "@/components/layout/page-hero";
import {
  gradesForLevel,
  gradeLabel,
  materialCategories,
  materialTypes,
  schoolLevels,
} from "@/lib/content-options";

type Material = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  schoolLevel: string | null;
  grade: number | null;
  type: string;
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function LibraryPage() {
  const [items, setItems] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [grade, setGrade] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`${api}/public-content/materials`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = (await response.json()) as Material[];
        if (active) setItems(data);
      })
      .catch(() => active && setError("Chưa tải được thư viện tài liệu."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const categoryChoices = useMemo(
    () =>
      Array.from(
        new Set([...materialCategories, ...items.map((item) => item.category)]),
      ).filter(Boolean),
    [items],
  );
  const filtered = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi");
    return items.filter(
      (item) =>
        (!keyword ||
          `${item.title} ${item.summary} ${item.category}`
            .toLocaleLowerCase("vi")
            .includes(keyword)) &&
        (!level || item.schoolLevel === level) &&
        (!grade || item.grade === Number(grade)) &&
        (!category || item.category === category) &&
        (!type || item.type === type),
    );
  }, [items, search, level, grade, category, type]);

  const activeFilters = [search, level, grade, category, type].filter(
    Boolean,
  ).length;
  const reset = () => {
    setSearch("");
    setLevel("");
    setGrade("");
    setCategory("");
    setType("");
  };

  return (
    <>
      <PageHero
        kicker="Kho học liệu"
        title="Thư viện tài liệu dễ tìm, dễ tải"
        description="Tra cứu nhanh tài liệu PDF, bài giảng Video và chuyên đề ôn tập theo cấp học, lớp và danh mục."
      />
      <section className="py-8 md:py-12">
        <div className="container-shell">
          {/* ForumFlash /hoc-lieu single-row pill filter toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative min-w-[240px] flex-1 sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm tài liệu..."
                aria-label="Tìm kiếm tài liệu"
                className="h-11 w-full rounded-full border border-[var(--line)] bg-[var(--surface-card)] pl-10 pr-4 text-sm font-medium text-[var(--text)] outline-none transition focus:border-[var(--brand-red)]"
              />
            </label>

            <select
              aria-label="Lọc theo cấp học"
              value={level}
              onChange={(event) => {
                setLevel(event.target.value);
                setGrade("");
              }}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
            >
              <option value="">Cấp học: Tất cả</option>
              {schoolLevels.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            {level && (
              <select
                aria-label="Lọc theo lớp"
                value={grade}
                onChange={(event) => setGrade(event.target.value)}
                className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
              >
                <option value="">Lớp: Tất cả</option>
                {gradesForLevel(level).map((item) => (
                  <option key={item} value={String(item)}>
                    {gradeLabel(item)}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Lọc theo danh mục"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
            >
              <option value="">Nhóm: Tất cả</option>
              {categoryChoices.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo định dạng"
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 py-2.5 text-sm font-bold leading-snug text-[var(--brand-blue-dark)] outline-none transition focus:border-[var(--brand-red)]"
            >
              <option value="">Định dạng: Tất cả</option>
              {materialTypes.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            {activeFilters > 0 && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-4 text-xs font-bold text-[var(--muted)] transition hover:border-[var(--brand-red)] hover:text-[var(--brand-red)]"
              >
                <RotateCcw size={13} /> Xóa lọc ({activeFilters})
              </button>
            )}

            <span className="ml-auto text-sm font-extrabold tabular-nums text-[var(--muted)]">
              {loading ? "Đang tải..." : `${filtered.length} tài liệu`}
            </span>
          </div>

          {error && (
            <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-red-700">
              {error}
            </p>
          )}

          {loading ? (
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {[1, 2, 3, 4, 5, 6].map((skeleton) => (
                <div
                  key={skeleton}
                  className="hec-card flex flex-col animate-pulse p-6"
                >
                  <div className="flex gap-2">
                    <div className="h-6 w-20 rounded-full bg-[var(--surface)]" />
                    <div className="h-6 w-16 rounded-full bg-[var(--surface)]" />
                  </div>
                  <div className="mt-4 h-6 w-3/4 rounded bg-[var(--surface)]" />
                  <div className="mt-3 h-4 w-full rounded bg-[var(--surface)]" />
                  <div className="mt-6 h-10 w-32 rounded-xl bg-[var(--surface)]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <Link
                  key={item.id}
                  href={`/thu-vien/${item.slug}`}
                  className="hec-card hec-card-hover group flex flex-col p-6"
                >
                  <div className="flex flex-wrap gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                    <span className="rounded-full bg-[var(--brand-red-soft)] px-3 py-1 text-[var(--brand-red)]">
                      {item.category}
                    </span>
                    <span className="rounded-full bg-[var(--surface)] px-3 py-1 text-[var(--brand-blue-dark)]">
                      {item.grade !== null
                        ? gradeLabel(item.grade)
                        : typeLabel(item.type)}
                    </span>
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-[var(--brand-blue-dark)] transition-colors group-hover:text-[var(--brand-red)]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 flex-1 text-sm leading-6 text-[var(--muted)]">
                    {item.summary}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--brand-red)]">
                    Xem tài liệu
                    <ArrowRight
                      size={14}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </span>
                </Link>
              ))}
            </div>
          )}

          {!loading && !filtered.length && !error && (
            <div className="hec-card mt-8 p-10 text-center">
              <h3 className="text-lg font-extrabold text-[var(--brand-blue-dark)]">
                Không có tài liệu phù hợp
              </h3>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Hãy bỏ bớt điều kiện hoặc thử một từ khóa khác.
              </p>
              <button onClick={reset} className="btn-outline mt-5">
                Xóa toàn bộ bộ lọc
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function typeLabel(type: string) {
  return materialTypes.find((item) => item.value === type)?.label || type;
}
