import { RegisterForm } from "@/components/register-form";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Đăng ký tài khoản" };

export default function RegisterPage() {
  return (
    <section className="min-h-screen bg-white lg:grid lg:grid-cols-[.8fr_1.2fr]">
      <div className="flex flex-col bg-[#082f55] p-8 text-white md:p-14 lg:min-h-screen lg:p-16">
        <Link
          href="/"
          className="mb-16 inline-flex items-center gap-2 text-sm font-bold text-white/70 transition hover:text-white"
        >
          <ArrowLeft size={17} /> Về trang chủ
        </Link>
        <div className="my-auto max-w-xl">
          <h1 className="text-4xl font-extrabold leading-tight tracking-[-.04em]">
            Tạo tài khoản học viên Bright Path.
          </h1>
          <p className="mt-5 leading-8 text-white/80">
            Đăng ký tài khoản để lưu lịch sử luyện đề, nhận thông báo khi có đề mới và theo dõi điểm số chi tiết cùng giáo viên.
          </p>
          <div className="mt-10 border-t border-white/20 pt-5 text-xs leading-6 text-white/75">
            <strong className="block text-white">Bảo mật 1 phiên đăng nhập</strong>
            Mỗi tài khoản chỉ duy trì đăng nhập trên 1 thiết bị tại một thời điểm. Khi đăng nhập trên thiết bị mới, thiết bị cũ sẽ tự động đăng xuất an toàn.
          </div>
        </div>
      </div>
      <div className="flex items-center p-8 md:p-14 lg:p-16">
        <div className="mx-auto w-full max-w-xl">
          <h2 className="text-2xl font-extrabold text-[#092b4c]">
            Đăng ký tài khoản mới
          </h2>
          <p className="mb-8 mt-2 text-sm text-slate-500">
            Nhập thông tin bên dưới để bắt đầu luyện đề và học tập ngay.
          </p>
          <RegisterForm />
          <p className="mt-6 text-center text-sm text-slate-600">
            Đã có tài khoản?{" "}
            <Link href="/dang-nhap" className="font-bold text-[#123d68] underline underline-offset-4">
              Đăng nhập ngay
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
