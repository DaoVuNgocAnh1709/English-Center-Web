import Link from "next/link";

type PageHeroProps = { kicker: string; title: string; description: string };

export function PageHero({ kicker, title, description }: PageHeroProps) {
  return (
    <section className="border-b-2 border-[var(--line)] bg-gradient-to-b from-[var(--surface)]/75 to-[var(--surface-card)]">
      <div className="container-shell py-8 md:py-10">
        <nav
          aria-label="Đường dẫn"
          className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[var(--muted)]"
        >
          <Link href="/" className="transition-colors hover:text-[var(--brand-red)]">
            Trang chủ
          </Link>
          <span aria-hidden="true" className="text-[var(--brand-mango-dark)]">
            /
          </span>
          <span aria-current="page" className="rounded-full bg-[var(--brand-red-soft)] px-2.5 py-0.5 text-[var(--brand-red-dark)]">
            {kicker}
          </span>
        </nav>
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h1 className="max-w-3xl font-display text-3xl font-extrabold leading-tight tracking-[-.02em] text-[var(--brand-blue-dark)] md:text-4xl">
            {title}
          </h1>
          <p className="max-w-lg text-sm font-semibold leading-6 text-[var(--muted)]">
            {description}
          </p>
        </div>
      </div>
    </section>
  );
}
