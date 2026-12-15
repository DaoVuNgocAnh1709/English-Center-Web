"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Mail, RotateCcw } from "lucide-react";

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

export function ForgotPasswordForm() {
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [devCode, setDevCode] = useState("");

  async function requestCode(event?: React.FormEvent) {
    event?.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const response = await fetch(`${api}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string | string[];
        devCode?: string;
      } | null;
      if (!response.ok) {
        const msg = Array.isArray(body?.message)
          ? body.message[0]
          : body?.message || "Không thể gửi mã xác nhận.";
        throw new Error(msg);
      }
      setNotice(
        (typeof body?.message === "string" && body.message) ||
          "Nếu email tồn tại trong hệ thống, mã xác nhận 6 chữ số đã được gửi.",
      );
      setDevCode(body?.devCode || "");
      setStep("verify");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể gửi yêu cầu.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Mã xác nhận phải gồm đúng 6 chữ số.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Mật khẩu mới cần tối thiểu 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`${api}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      if (!response.ok) {
        const msg = Array.isArray(body?.message)
          ? body.message[0]
          : body?.message || "Không thể đặt lại mật khẩu.";
        throw new Error(msg);
      }
      setStep("done");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể đặt lại mật khẩu.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-600 text-white">
          <CheckCircle2 size={24} />
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-emerald-950">
          Đặt lại mật khẩu thành công!
        </h3>
        <p className="mt-2 text-sm leading-6 text-emerald-800">
          Mật khẩu mới đã được cập nhật và toàn bộ phiên đăng nhập cũ đã được đăng xuất an toàn.
        </p>
        <Link href="/dang-nhap" className="btn-primary mt-6 w-full">
          Đăng nhập ngay →
        </Link>
      </div>
    );
  }

  if (step === "request") {
    return (
      <form onSubmit={requestCode} className="grid gap-5">
        <label className="text-sm font-bold text-[var(--brand-blue-dark)]">
          Email tài khoản
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field-control mt-2 h-12 px-4"
            placeholder="email@example.com"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3.5 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        <button disabled={busy} className="btn-primary w-full disabled:opacity-60">
          {busy ? (
            <>
              <Loader2 className="animate-spin" size={18} /> Đang gửi mã...
            </>
          ) : (
            <>
              <Mail size={18} /> Gửi mã xác nhận 6 số
            </>
          )}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submitReset} className="grid gap-4">
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold leading-5 text-emerald-900">
          {notice}
        </p>
      )}
      {devCode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <span>
            <strong>Chế độ nội bộ (chưa gắn SMTP):</strong> Mã xác nhận là{" "}
            <code className="rounded bg-white px-2 py-0.5 font-mono text-sm font-black text-[var(--brand-red)]">
              {devCode}
            </code>
          </span>
          <button
            type="button"
            onClick={() => setCode(devCode)}
            className="rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
          >
            Điền tự động
          </button>
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl bg-[var(--surface)] px-4 py-2.5 text-xs">
        <span className="truncate font-bold text-[var(--brand-blue-dark)]">
          {email}
        </span>
        <button
          type="button"
          onClick={() => {
            setStep("request");
            setError("");
            setDevCode("");
          }}
          className="shrink-0 font-bold text-[var(--brand-red)] hover:underline"
        >
          Đổi email
        </button>
      </div>

      <label className="text-sm font-bold text-[var(--brand-blue-dark)]">
        Mã xác nhận (6 chữ số)
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="field-control mt-2 h-12 px-4 text-center font-mono text-lg font-extrabold tracking-[0.4em]"
          placeholder="000000"
        />
      </label>

      <label className="text-sm font-bold text-[var(--brand-blue-dark)]">
        Mật khẩu mới (tối thiểu 8 ký tự)
        <input
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="field-control mt-2 h-12 px-4"
          placeholder="Nhập mật khẩu mới"
        />
      </label>

      <label className="text-sm font-bold text-[var(--brand-blue-dark)]">
        Xác nhận mật khẩu mới
        <input
          type="password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="field-control mt-2 h-12 px-4"
          placeholder="Nhập lại mật khẩu mới"
        />
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3.5 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}

      <button disabled={busy} className="btn-primary w-full disabled:opacity-60">
        {busy ? (
          <>
            <Loader2 className="animate-spin" size={18} /> Đang cập nhật...
          </>
        ) : (
          <>
            <KeyRound size={18} /> Đặt lại mật khẩu
          </>
        )}
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => void requestCode()}
        className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[var(--muted)] hover:text-[var(--brand-red)]"
      >
        <RotateCcw size={13} /> Gửi lại mã xác nhận
      </button>
    </form>
  );
}
