import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";

export const metadata = { title: "Quên mật khẩu" };

export default function ForgotPasswordPage() {
  return (
    <section className="min-h-screen bg-[var(--bg-cream)] lg:grid lg:grid-cols-[.86fr_1.14fr]">
      <div className="flex flex-col bg-gradient-to-br from-[#ff4b5c] via-[#ff5e62] to-[#ff8552] p-8 text-white md:p-12 lg:min-h-screen lg:p-14">
        <Link
          href="/dang-nhap"
          className="mb-10 inline-flex w-fit items-center gap-2 rounded-full border-2 border-white/30 bg-white/15 px-4 py-2 font-display text-sm font-extrabold text-white transition hover:bg-white/25"
        >
          <ArrowLeft size={16} /> Quay lại đăng nhập
        </Link>
        <div className="my-auto max-w-lg">
          <div className="mb-4 inline-flex rounded-[30px] bg-white/15 p-3 backdrop-blur-sm">
            <HannahFoxMascot
              mood="detective"
              size={112}
              trackCursor
              interactive
              ariaLabel="Bé Cáo Hannah Thám Tử giúp khôi phục mật khẩu"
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
            Bé Cáo Hannah giúp bạn lấy lại mật khẩu nhanh chóng!
          </h1>
          <p className="mt-4 font-semibold leading-7 text-white/90">
            Nhập email tài khoản để nhận mã xác nhận 6 chữ số có hiệu lực 15 phút và đặt mật khẩu mới thật an toàn.
          </p>
        </div>
      </div>

      <div className="flex items-center p-6 md:p-12 lg:p-16">
        <div className="hec-card mx-auto w-full max-w-lg p-7 md:p-9">
          <h2 className="font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
            Lấy lại mật khẩu
          </h2>
          <p className="mb-7 mt-2 text-sm font-semibold text-[var(--muted)]">
            Điền email đã đăng ký tài khoản HannahCenter để nhận mã khôi phục.
          </p>
          <ForgotPasswordForm />
          <p className="mt-6 text-center text-sm font-semibold text-[var(--muted)]">
            Nhớ lại mật khẩu rồi?{" "}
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
