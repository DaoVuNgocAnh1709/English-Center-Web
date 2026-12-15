import { LoginForm } from "@/components/auth/login-form";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Đăng nhập" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  return (
    <section className="min-h-screen bg-[var(--bg-cream)] lg:grid lg:grid-cols-[.82fr_1.18fr]">
      <div className="flex flex-col bg-[#76111e] p-8 text-white md:p-14 lg:min-h-screen lg:p-16">
        <Link
          href="/"
          className="mb-14 inline-flex items-center gap-2 text-sm font-bold text-white/70 transition hover:text-white"
        >
          <ArrowLeft size={17} /> Về trang chủ
        </Link>
        <div className="my-auto max-w-xl">
          <div className="mb-5 inline-flex items-baseline">
            <span className="text-3xl font-black tracking-[-.04em] text-white">
              HEC
            </span>
            <span className="text-3xl font-black tracking-[-.04em] text-[#ef4444]">
              Flash.
            </span>
          </div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-[-.03em] md:text-4xl">
            Chào mừng bạn quay lại không gian học tập.
          </h1>
          <p className="mt-4 leading-7 text-white/78">
            Đăng nhập để tiếp tục luyện đề, đồng bộ biểu đồ tiến bộ và xem lại sổ tay các câu đã làm sai.
          </p>
          <div className="mt-10 border-t border-white/15 pt-5 text-xs leading-6 text-white/70">
            <strong className="block text-white">Bảo mật 1 phiên đăng nhập</strong>
            Mỗi tài khoản chỉ duy trì đăng nhập trên 1 thiết bị tại một thời điểm để đảm bảo an toàn tiến độ bài thi.
          </div>
        </div>
      </div>

      <div className="flex items-center p-6 md:p-14 lg:p-16">
        <div className="hec-card mx-auto w-full max-w-lg p-7 md:p-9">
          <h2 className="text-2xl font-extrabold text-[var(--brand-blue-dark)]">
            Đăng nhập hệ thống
          </h2>
          <p className="mb-7 mt-2 text-sm text-[var(--muted)]">
            Nhập email và mật khẩu tài khoản HECFlash của bạn.
          </p>
          <LoginForm reason={reason} />
          <p className="mt-6 text-center text-sm text-[var(--muted)]">
            Chưa có tài khoản học viên?{" "}
            <Link
              href="/dang-ky"
              className="font-bold text-[var(--brand-red)] underline underline-offset-4"
            >
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
