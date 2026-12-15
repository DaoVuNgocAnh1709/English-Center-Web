import Link from "next/link";

type PageHeroProps = { kicker: string; title: string; description: string };

export function PageHero({ kicker, title, description }: PageHeroProps) {
  return (
    <section className="border-b border-[var(--line)] bg-[var(--surface-card)]">
      <div className="container-shell py-8 md:py-11">
        <nav
          aria-label="Đường dẫn"
          className="mb-3 flex items-center gap-2 text-xs font-bold text-[var(--muted)]"
        >
          <Link href="/" className="transition-colors hover:text-[var(--brand-red)]">
            Trang chủ
          </Link>
          <span aria-hidden="true" className="text-[var(--brand-red)]">
            /
          </span>
          <span aria-current="page" className="text-[var(--brand-blue-dark)]">
            {kicker}
          </span>
        </nav>
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h1 className="max-w-3xl text-2xl font-extrabold leading-tight tracking-[-.03em] text-[var(--brand-blue-dark)] md:text-4xl">
            {title}
          </h1>
          <p className="max-w-lg text-sm leading-6 text-[var(--muted)]">
            {description}
          </p>
        </div>
      </div>
    </section>
  );
}
