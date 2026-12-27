import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RegisterForm } from "@/components/auth/register-form";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";

export const metadata = { title: "Đăng ký tài khoản" };

export default function RegisterPage() {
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
              mood="happy"
              size={112}
              trackCursor
              interactive
              ariaLabel="Bé Cáo Hannah chào mừng thành viên mới"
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
            Bắt đầu hành trình học tiếng Anh thật vui!
          </h1>
          <p className="mt-4 font-semibold leading-7 text-white/90">
            Tạo tài khoản miễn phí để lưu điểm số, mở khóa huy hiệu Đồng → Hồng Ngọc và ôn tập câu sai bằng thẻ lật 3D.
          </p>
          <div className="mt-8 rounded-2xl border-2 border-white/25 bg-white/15 p-4 text-xs font-semibold leading-6 text-white/90">
            <strong className="block font-display text-sm text-[#ffe27a]">
              Đồng bộ mọi thiết bị
            </strong>
            Làm bài mượt mà trên máy tính, iPad hay điện thoại — bài làm luôn được lưu tự động từng giây.
          </div>
        </div>
      </div>

      <div className="flex items-center p-6 md:p-12 lg:p-16">
        <div className="hec-card mx-auto w-full max-w-lg p-7 md:p-9">
          <h2 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
            Đăng ký tài khoản mới
          </h2>
          <p className="mb-7 mt-2 text-sm font-semibold text-[var(--muted)]">
            Điền vài thông tin đơn giản để vào học cùng Bé Cáo Hannah ngay.
          </p>
          <RegisterForm />
          <p className="mt-6 text-center text-sm font-semibold text-[var(--muted)]">
            Đã có tài khoản rồi?{" "}
            <Link
              href="/dang-nhap"
              className="font-display font-extrabold text-[var(--brand-red)] underline underline-offset-4"
            >
              Đăng nhập ngay
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
