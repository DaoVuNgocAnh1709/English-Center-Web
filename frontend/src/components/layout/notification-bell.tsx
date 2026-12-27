"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, FileCheck2, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

export type NotificationItem = {
  id: string;
  type: "NEW_EXAM" | "EXAM_GRADED" | "NEW_MATERIAL" | "SYSTEM";
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Vừa xong";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return new Date(iso).toLocaleDateString("vi-VN");
}

export function NotificationBell({
  onSessionRevoked,
}: {
  onSessionRevoked?: () => void;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch(`${api}/notifications`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: NotificationItem[];
        unreadCount?: number;
      };
      setItems(Array.isArray(data.items) ? data.items : []);
      setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch(`${api}/notifications`)
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as {
          items?: NotificationItem[];
          unreadCount?: number;
        };
        if (!active) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Connect personal Realtime SSE stream for instant single-session kickout, graded attempts, and notifications
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    let source: EventSource | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      source = new EventSource(`${api}/realtime/me`, { withCredentials: true });
      source.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as {
            type?: string;
            payload?: Record<string, unknown>;
          };
          if (parsed.type === "SESSION_REVOKED") {
            source?.close();
            if (onSessionRevoked) {
              onSessionRevoked();
            }
            window.location.href = "/dang-nhap?reason=session_replaced";
            return;
          }
          if (parsed.type === "NOTIFICATION_NEW") {
            const notif = parsed.payload?.notification as NotificationItem | undefined;
            if (notif) {
              setItems((prev) => [notif, ...prev.filter((i) => i.id !== notif.id)].slice(0, 25));
              setUnreadCount((prev) => prev + 1);
            } else {
              void loadNotifications();
            }
            window.dispatchEvent(new CustomEvent("bp:realtime:notification"));
            return;
          }
          if (parsed.type === "ATTEMPT_GRADED") {
            window.dispatchEvent(
              new CustomEvent("bp:realtime:attempt-graded", { detail: parsed.payload }),
            );
          }
        } catch {
          // ignore heartbeat or malformed event
        }
      };
    };

    connect();
    return () => {
      closed = true;
      source?.close();
    };
  }, [loadNotifications, onSessionRevoked]);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  async function handleSelect(item: NotificationItem) {
    if (!item.isRead && !item.id.startsWith("rt-")) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      void apiFetch(`${api}/notifications/${encodeURIComponent(item.id)}/read`, {
        method: "PATCH",
      });
    } else if (!item.isRead) {
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    setOpen(false);
    if (item.link) {
      router.push(item.link);
    }
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await apiFetch(`${api}/notifications/read-all`, { method: "PATCH" }).catch(() => {});
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) void loadNotifications();
            return next;
          });
        }}
        aria-label="Mở thông báo"
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-[var(--line)] bg-[var(--surface-card)] text-[var(--brand-blue-dark)] shadow-[0_3px_0_var(--line)] transition-all hover:border-[var(--brand-red)] hover:text-[var(--brand-red)] active:translate-y-0.5"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--brand-red)] px-1 font-display text-[10px] font-extrabold text-white shadow">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Hộp thông báo"
          className="absolute right-0 top-[calc(100%+12px)] z-50 w-[340px] max-w-[92vw] overflow-hidden rounded-[24px] border-2 border-[var(--line)] bg-[var(--surface-card)] shadow-[var(--shadow-float)] sm:w-[370px]"
        >
          <div className="flex items-center justify-between border-b-2 border-[var(--line)] bg-[var(--surface)]/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <strong className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
                Thông báo
              </strong>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--brand-red-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-red-dark)]">
                  {unreadCount} mới
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 font-display text-xs font-extrabold text-[var(--brand-sky-dark)] hover:underline"
              >
                <CheckCheck size={14} /> Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-[380px] divide-y-2 divide-[var(--line)]/60 overflow-y-auto">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleSelect(item)}
                className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--surface)]/60 ${
                  item.isRead ? "bg-[var(--surface-card)]" : "bg-[var(--brand-sky-soft)]/55"
                }`}
              >
                <span
                  className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                    item.type === "EXAM_GRADED"
                      ? "bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)]"
                      : "bg-[var(--brand-amber-soft)] text-[#b86e00]"
                  }`}
                >
                  {item.type === "EXAM_GRADED" ? (
                    <FileCheck2 size={15} />
                  ) : (
                    <Sparkles size={15} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <strong className="truncate font-display text-xs font-extrabold text-[var(--brand-blue-dark)]">
                      {item.title}
                    </strong>
                    {!item.isRead && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--brand-red)]" />
                    )}
                  </span>
                  <span className="mt-1 block line-clamp-2 text-xs font-semibold leading-5 text-[var(--muted)]">
                    {item.message}
                  </span>
                  <span className="mt-1 block text-[11px] font-bold text-[var(--muted)]/80">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </span>
              </button>
            ))}

            {!loading && items.length === 0 && (
              <div className="px-5 py-10 text-center">
                <Bell size={24} className="mx-auto text-[var(--muted)]/50" />
                <p className="mt-2 text-xs font-bold text-[var(--muted)]">
                  Chưa có thông báo mới nào.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
