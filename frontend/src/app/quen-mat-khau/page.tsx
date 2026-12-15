import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata = { title: "Quên mật khẩu" };

export default function ForgotPasswordPage() {
  return (
    <section className="min-h-screen bg-[var(--bg-cream)] lg:grid lg:grid-cols-[.82fr_1.18fr]">
      <div className="flex flex-col bg-[#76111e] p-8 text-white md:p-14 lg:min-h-screen lg:p-16">
        <Link
          href="/dang-nhap"
          className="mb-14 inline-flex items-center gap-2 text-sm font-bold text-white/75 transition hover:text-white"
        >
          <ArrowLeft size={17} /> Quay lại đăng nhập
        </Link>
        <div className="my-auto max-w-xl">
          <div className="mb-5 inline-flex items-baseline">
            <span className="text-3xl font-black tracking-[-.04em] text-white">
              HEC
            </span>
            <span className="text-3xl font-black tracking-[-.04em] text-[#ffbdc2]">
              Flash.
            </span>
          </div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-[-.03em] md:text-4xl">
            Khôi phục mật khẩu nhanh chóng & an toàn.
          </h1>
          <p className="mt-4 leading-7 text-white/80">
            Nhập email tài khoản của bạn để nhận mã xác nhận 6 chữ số có hiệu lực trong 15 phút và tạo mật khẩu mới.
          </p>
          <div className="mt-10 border-t border-white/15 pt-5 text-xs leading-6 text-white/75">
            <strong className="block text-white">Bảo vệ phiên học tập</strong>
            Sau khi đặt lại mật khẩu thành công, hệ thống tự động đăng xuất toàn bộ thiết bị cũ để bảo vệ tài khoản của bạn.
          </div>
        </div>
      </div>

      <div className="flex items-center p-6 md:p-14 lg:p-16">
        <div className="hec-card mx-auto w-full max-w-lg p-7 md:p-9">
          <h2 className="text-2xl font-extrabold text-[var(--brand-blue-dark)]">
            Lấy lại mật khẩu
          </h2>
          <p className="mb-7 mt-2 text-sm text-[var(--muted)]">
            Điền email đã đăng ký tài khoản HECFlash để nhận mã khôi phục.
          </p>
          <ForgotPasswordForm />
          <p className="mt-6 text-center text-sm text-[var(--muted)]">
            Nhớ lại mật khẩu rồi?{" "}
            <Link
              href="/dang-nhap"
              className="font-bold text-[var(--brand-red)] underline underline-offset-4"
            >
              Đăng nhập ngay
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
