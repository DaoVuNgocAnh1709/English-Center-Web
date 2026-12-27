import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";

export const metadata = { title: "Đăng nhập" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  return (
    <section className="min-h-screen bg-[var(--bg-cream)] lg:grid lg:grid-cols-[.86fr_1.14fr]">
      <div className="flex flex-col bg-gradient-to-br from-[#ff4b5c] via-[#ff5e62] to-[#ff8552] p-8 text-white md:p-12 lg:min-h-screen lg:p-14">
        <Link
          href="/"
          className="mb-10 inline-flex w-fit items-center gap-2 rounded-full border-2 border-white/30 bg-white/15 px-4 py-2 font-display text-sm font-extrabold text-white transition hover:bg-white/25"
        >
          <ArrowLeft size={16} /> Về trang chủ
        </Link>
        <div className="my-auto max-w-lg">
          <div className="mb-4 inline-flex rounded-[30px] bg-white/15 p-3 backdrop-blur-sm">
            <HannahFoxMascot
              mood="wave"
              size={112}
              trackCursor
              interactive
              ariaLabel="Bé Cáo Hannah vẫy tay chào mừng đăng nhập"
            />
          </div>
          <div className="mb-3 leading-none">
            <span className="font-display text-3xl font-extrabold tracking-[-.02em] text-white">
              Hannah
            </span>
            <span className="font-display text-3xl font-extrabold tracking-[-.02em] text-[#ffe27a]">
              Center.
            </span>
            <span className="mt-1 block text-[10px] font-extrabold uppercase tracking-[.18em] text-white/80">
              HANNAH TOOL
            </span>
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight md:text-4xl">
            Chào mừng bạn quay lại cùng Bé Cáo Hannah!
          </h1>
          <p className="mt-4 font-semibold leading-7 text-white/90">
            Đăng nhập để tiếp tục luyện đề từng câu, chơi thẻ Flashcard 3D câu sai và tích lũy XP thăng hạng mỗi ngày.
          </p>
          <div className="mt-8 rounded-2xl border-2 border-white/25 bg-white/15 p-4 text-xs font-semibold leading-6 text-white/90">
            <strong className="block font-display text-sm text-[#ffe27a]">
              Bảo vệ tiến độ học tập
            </strong>
            Mỗi tài khoản duy trì 1 phiên đăng nhập an toàn, luôn tự động lưu bài làm ngay cả khi đổi thiết bị.
          </div>
        </div>
      </div>

      <div className="flex items-center p-6 md:p-12 lg:p-16">
        <div className="hec-card mx-auto w-full max-w-lg p-7 md:p-9">
          <h2 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
            Đăng nhập tài khoản
          </h2>
          <p className="mb-7 mt-2 text-sm font-semibold text-[var(--muted)]">
            Nhập email và mật khẩu HannahCenter của bạn để vào học ngay.
          </p>
          <LoginForm reason={reason} />
          <p className="mt-6 text-center text-sm font-semibold text-[var(--muted)]">
            Chưa có tài khoản học viên?{" "}
            <Link
              href="/dang-ky"
              className="font-display font-extrabold text-[var(--brand-red)] underline underline-offset-4"
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
