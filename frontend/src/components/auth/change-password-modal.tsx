"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { apiFetch } from "@/lib/api-client";

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    const confirmPassword = String(data.get("confirmPassword") || "");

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
      const response = await apiFetch(`${api}/auth/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string | string[];
        } | null;
        const msg = Array.isArray(body?.message)
          ? body?.message[0]
          : body?.message || "Không thể đổi mật khẩu.";
        throw new Error(msg);
      }
      form.reset();
      setSuccess("Đổi mật khẩu thành công! Các phiên đăng nhập cũ (nếu có) đã được đăng xuất.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể đổi mật khẩu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      size="md"
      title="Đổi mật khẩu tài khoản"
      description="Cập nhật mật khẩu mới tối thiểu 8 ký tự để bảo vệ tài khoản của bạn."
      onClose={() => {
        setError("");
        setSuccess("");
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="grid gap-4">
        <label className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
          Mật khẩu hiện tại
          <input
            name="currentPassword"
            type="password"
            required
            className="field-control mt-1.5 h-11 px-3.5 font-sans"
            placeholder="Nhập mật khẩu đang dùng"
          />
        </label>
        <label className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
          Mật khẩu mới (tối thiểu 8 ký tự)
          <input
            name="newPassword"
            type="password"
            required
            minLength={8}
            className="field-control mt-1.5 h-11 px-3.5 font-sans"
            placeholder="Nhập mật khẩu mới"
          />
        </label>
        <label className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
          Xác nhận mật khẩu mới
          <input
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            className="field-control mt-1.5 h-11 px-3.5 font-sans"
            placeholder="Nhập lại mật khẩu mới"
          />
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {success}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-outline min-h-10 px-4 text-xs"
          >
            Đóng
          </button>
          <button disabled={busy} className="btn-primary min-h-10 px-5 text-xs">
            {busy ? (
              <>
                <Loader2 size={15} className="animate-spin" /> Đang lưu...
              </>
            ) : (
              <>
                <KeyRound size={15} /> Cập nhật mật khẩu
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
