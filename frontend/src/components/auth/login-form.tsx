"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole } from "lucide-react";

export function LoginForm({ reason }: { reason?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const notice =
    reason === "session_replaced"
      ? "Tài khoản của bạn đã được đăng nhập ở một thiết bị khác nên phiên này đã tự động đăng xuất. Nếu bạn đang làm đề thi, tiến độ bài làm vẫn được giữ nguyên (thời gian làm bài vẫn tiếp tục tính)."
      : "";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "/api"}/auth/login`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.get("email"),
            password: data.get("password"),
          }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(body?.message || "Email hoặc mật khẩu không đúng.");
      }
      const me = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "/api"}/auth/me`,
        { credentials: "include" },
      ).then((r) => r.json());
      const requestedPath = new URLSearchParams(window.location.search).get(
        "returnTo",
      );
      const safeReturnPath =
        requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
          ? requestedPath
          : null;
      router.push(
        me.role === "ADMIN"
          ? "/admin"
          : me.role === "TEACHER"
            ? "/giao-vien/dashboard"
            : safeReturnPath || "/hoc-vien",
      );
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể đăng nhập.",
      );
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold leading-6 text-amber-900"
        >
          {notice}
        </p>
      )}
      <label className="text-sm font-bold text-[var(--brand-blue-dark)]">
        Email
        <input
          name="email"
          type="email"
          required
          className="field-control mt-2 h-12 px-4"
          placeholder="email@example.com"
        />
      </label>
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="login-password"
            className="text-sm font-bold text-[var(--brand-blue-dark)]"
          >
            Mật khẩu
          </label>
          <Link
            href="/quen-mat-khau"
            className="text-xs font-bold text-[var(--brand-red)] hover:underline underline-offset-4"
          >
            Quên mật khẩu?
          </Link>
        </div>
        <input
          id="login-password"
          name="password"
          type="password"
          required
          minLength={8}
          className="field-control mt-2 h-12 px-4"
          placeholder="••••••••"
        />
      </div>
      {error && (
        <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
      <button disabled={loading} className="btn-primary w-full disabled:opacity-60">
        {loading ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            Đang đăng nhập...
          </>
        ) : (
          <>
            <LockKeyhole size={18} />
            Đăng nhập
          </>
        )}
      </button>
    </form>
  );
}
