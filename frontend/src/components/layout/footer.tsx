import Link from "next/link";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";

export function Footer() {
  return (
    <footer className="mt-auto border-t-2 border-[var(--line)] bg-[var(--surface-card)]">
      <div className="container-shell grid gap-10 py-10 md:grid-cols-[1.3fr_1fr_1fr] md:py-12">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="relative grid size-10 shrink-0 place-items-center rounded-2xl border-2 border-[var(--brand-mango)] bg-[#fff9ec]">
              <HannahFoxMascot
                size={34}
                trackCursor={false}
                interactive={false}
                ariaLabel="Logo Bé Cáo Hannah"
              />
            </span>
            <span className="leading-none">
              <span className="inline-flex items-baseline">
                <span className="font-display text-2xl font-extrabold tracking-[-.02em] text-[var(--brand-blue-dark)]">
                  Hannah
                </span>
                <span className="font-display text-2xl font-extrabold tracking-[-.02em] text-[var(--brand-red)]">
                  Center
                </span>
                <span className="font-display text-2xl font-extrabold text-[var(--brand-mango)]">
                  .
                </span>
              </span>
              <span className="mt-0.5 block text-[9.5px] font-extrabold uppercase tracking-[.16em] text-[var(--muted)]">
                HANNAH TOOL
              </span>
            </span>
          </Link>
          <p className="mt-3 max-w-md text-sm font-semibold leading-6 text-[var(--muted)]">
            Công cụ luyện đề từng câu, ôn thẻ Flashcard 3D và học tiếng Anh vui nhộn cùng Bé Cáo Hannah cho học sinh Tiểu học – THCS – THPT.
          </p>
        </div>

        <div>
          <h3 className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
            Học tập & Luyện đề
          </h3>
          <div className="mt-3.5 grid gap-2.5 text-sm font-bold text-[var(--muted)]">
            <Link href="/luyen-de" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Kho đề luyện trực tuyến
            </Link>
            <Link href="/on-tap" className="w-fit transition-colors hover:text-[var(--brand-red)]">
              Ôn tập & Thẻ Flashcard 3D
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
          <h3 className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
            Giáo viên & Liên hệ
          </h3>
          <div className="mt-3.5 grid gap-2.5 text-sm font-bold text-[var(--muted)]">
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

      <div className="border-t-2 border-[var(--line)] bg-[var(--surface)]/50">
        <div className="container-shell flex flex-col gap-2 py-4 text-xs font-bold text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 HannahCenter · Hannah Tool</span>
          <span>Luyện đề từng câu · Thẻ Flashcard 3D · Đồng hành cùng Bé Cáo Hannah</span>
        </div>
      </div>
    </footer>
  );
}
