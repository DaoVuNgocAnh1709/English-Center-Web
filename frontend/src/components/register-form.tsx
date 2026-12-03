"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";

export function RegisterForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const confirmPassword = String(data.get("confirmPassword") || "");

    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "/api"}/auth/register`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName, email, password }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
        const msg = Array.isArray(body?.message)
          ? body?.message[0]
          : body?.message || "Không thể đăng ký tài khoản.";
        throw new Error(msg);
      }
      router.push("/hoc-vien");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể đăng ký tài khoản.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <label className="text-sm font-bold">
        Họ và tên
        <input
          name="fullName"
          type="text"
          required
          minLength={2}
          maxLength={80}
          className="field-control mt-2 h-12 px-4"
          placeholder="Nguyễn Văn A"
        />
      </label>
      <label className="text-sm font-bold">
        Email
        <input
          name="email"
          type="email"
          required
          className="field-control mt-2 h-12 px-4"
          placeholder="hocvien@example.com"
        />
      </label>
      <label className="text-sm font-bold">
        Mật khẩu (tối thiểu 8 ký tự)
        <input
          name="password"
          type="password"
          required
          minLength={8}
          className="field-control mt-2 h-12 px-4"
          placeholder="••••••••"
        />
      </label>
      <label className="text-sm font-bold">
        Xác nhận mật khẩu
        <input
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          className="field-control mt-2 h-12 px-4"
          placeholder="••••••••"
        />
      </label>
      {error && (
        <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <button disabled={loading} className="btn-primary w-full disabled:opacity-60">
        {loading ? (
          <>
            <Loader2 className="animate-spin" size={18} /> Đang tạo tài khoản...
          </>
        ) : (
          <>
            <UserPlus size={18} /> Đăng ký tài khoản học viên
          </>
        )}
      </button>
    </form>
  );
}
