import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[var(--line)] bg-[var(--surface-card)]">
      <div className="container-shell grid gap-10 py-10 md:grid-cols-[1.3fr_1fr_1fr] md:py-12">
        <div>
          <Link href="/" className="inline-flex items-baseline gap-0.5">
            <span className="text-2xl font-black tracking-[-.04em] text-[var(--brand-blue-dark)]">
              HEC
            </span>
            <span className="text-2xl font-black tracking-[-.04em] text-[var(--brand-red)]">
              Flash.
            </span>
          </Link>
          <p className="mt-3 max-w-md text-sm leading-6 text-[var(--muted)]">
            Không gian luyện đề, ôn tập câu sai và tra cứu học liệu tiếng Anh trực tuyến — gọn gàng, tập trung và đồng bộ tiến độ.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-[.12em] text-[var(--brand-blue-dark)]">
            Học tập & Luyện đề
          </h3>
          <div className="mt-3.5 grid gap-2.5 text-sm font-semibold text-[var(--muted)]">
            <Link href="/luyen-de" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Kho đề luyện trực tuyến
            </Link>
            <Link href="/on-tap" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Ôn tập & Sổ tay câu sai
            </Link>
            <Link href="/thu-vien" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Thư viện học liệu
            </Link>
            <Link href="/khoa-hoc" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Chương trình & Khóa học
            </Link>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-[.12em] text-[var(--brand-blue-dark)]">
            Giáo viên & Liên hệ
          </h3>
          <div className="mt-3.5 grid gap-2.5 text-sm font-semibold text-[var(--muted)]">
            <Link href="/dao-tao-giao-vien" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Đào tạo & Tuyển giáo viên
            </Link>
            <Link href="/lien-he" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Liên hệ & Đăng ký tư vấn
            </Link>
            <Link href="/gioi-thieu" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Giới thiệu hệ thống
            </Link>
            <Link href="/tin-tuc" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Kinh nghiệm học tập
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-[var(--line)]">
        <div className="container-shell flex flex-col gap-2 py-4 text-xs font-medium text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 HECFlash Study Hub</span>
          <span>Luyện đề thông minh · Ôn tập tập trung · Đồng bộ đa thiết bị</span>
        </div>
      </div>
    </footer>
  );
}
