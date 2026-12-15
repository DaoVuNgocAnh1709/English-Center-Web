"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Sun,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import {
  type FontSizeMode,
  type ThemeMode,
  applyFontSizeMode,
  applyThemeMode,
  readFontSizeMode,
  readThemeMode,
} from "@/lib/appearance";
import { NotificationBell } from "./notification-bell";

const links = [
  ["Trang chủ", "/"],
  ["Luyện đề", "/luyen-de"],
  ["Ôn tập", "/on-tap"],
  ["Học liệu", "/thu-vien"],
] as const;

type CurrentUser = {
  fullName: string;
  email: string;
  role: "ADMIN" | "TEACHER" | "STUDENT";
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "HV";
const accountPath = (role: CurrentUser["role"]) =>
  role === "ADMIN"
    ? "/admin"
    : role === "TEACHER"
      ? "/giao-vien/dashboard"
      : "/hoc-vien";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const accountRef = useRef<HTMLDivElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [navState, setNavState] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [fontSize, setFontSize] = useState<FontSizeMode>("md");

  const isNavigating =
    navState !== null && navState.from === pathname && navState.to !== pathname;

  const trackNavigation = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (pathname !== href) setNavState({ from: pathname, to: href });
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const syncSession = useCallback(async () => {
    try {
      const response = await apiFetch(`${api}/auth/session`);
      if (!response.ok) return null;
      const data = (await response.json()) as {
        authenticated: boolean;
        user: CurrentUser | null;
      };
      return data.authenticated ? data.user : null;
    } catch {
      return null;
    }
  }, []);

  // Strict-Mode-safe session fetch on mount and every route change
  useEffect(() => {
    let active = true;
    syncSession().then((currentUser) => {
      if (!active) return;
      setAccountOpen(false);
      setUser(currentUser);
      if (
        currentUser &&
        (currentUser.role === "TEACHER" || currentUser.role === "ADMIN")
      ) {
        const allowPublic =
          typeof window !== "undefined" &&
          window.sessionStorage.getItem("bp_allow_public_view") === "true";
        if (!allowPublic) {
          router.replace(accountPath(currentUser.role));
        }
      }
    });
    return () => {
      active = false;
    };
  }, [pathname, router, syncSession]);

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node))
        setAccountOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  async function logout() {
    await fetch(`${api}/auth/logout`, { method: "POST", credentials: "include" });
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("bp_allow_public_view");
      }
      for (const storage of [window.localStorage, window.sessionStorage]) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const key = storage.key(i);
          if (key?.startsWith("brightpath-attempt-")) keysToRemove.push(key);
        }
        keysToRemove.forEach((key) => storage.removeItem(key));
      }
    } catch {}
    setUser(null);
    setAccountOpen(false);
    router.push("/");
    router.refresh();
  }

  function handleTheme(next: ThemeMode) {
    setTheme(next);
    applyThemeMode(next);
  }

  function handleFontSize(next: FontSizeMode) {
    setFontSize(next);
    applyFontSizeMode(next);
  }

  const isActiveLink = (href: string) => {
    if (href === "/") return pathname === "/";
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`) ||
      (isNavigating && navState?.to === href)
    );
  };

  return (
    <header
      className={`sticky top-0 z-50 bg-[var(--bg-cream)]/95 backdrop-blur transition-shadow duration-200 ${
        scrolled
          ? "border-b border-[var(--line)] shadow-[0_6px_24px_rgba(16,32,48,.06)]"
          : "border-b border-transparent"
      }`}
    >
      {isNavigating && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-[var(--brand-red)]/15">
          <div className="h-full w-1/2 animate-pulse rounded-r-full bg-[var(--brand-red)]" />
        </div>
      )}

      {/* Row 1: ForumFlash-style airy 78px header */}
      <div className="mx-auto flex h-[58px] w-full items-center justify-between gap-4 px-[clamp(16px,3.2vw,52px)] md:h-[78px]">
        <Link
          href="/"
          onClick={(event) => trackNavigation(event, "/")}
          className="flex shrink-0 items-center"
          aria-label="Trang chủ HECFlash"
        >
          <span className="leading-none">
            <span className="text-[22px] font-black tracking-[-.045em] text-[var(--brand-blue-dark)] md:text-[26px]">
              HEC
            </span>
            <span className="text-[22px] font-black tracking-[-.045em] text-[var(--brand-red)] md:text-[26px]">
              Flash
            </span>
            <span className="text-[24px] font-black text-[var(--brand-red)] md:text-[28px]">
              .
            </span>
            <span className="mt-0.5 block text-[9.5px] font-extrabold uppercase tracking-[.18em] text-[var(--muted)]">
              STUDY HUB
            </span>
          </span>
        </Link>

        {/* Desktop Centered 4 Clean Study Tabs */}
        <nav
          className="hidden items-center gap-3 md:flex lg:gap-6"
          aria-label="Điều hướng chính"
        >
          {links.map(([label, href]) => {
            const active = isActiveLink(href);
            return (
              <Link
                key={label}
                href={href}
                onClick={(event) => trackNavigation(event, href)}
                aria-current={active ? "page" : undefined}
                className={`relative whitespace-nowrap rounded-xl px-3.5 py-2.5 text-[15px] font-bold transition-colors ${
                  active
                    ? "text-[var(--brand-red)]"
                    : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
                }`}
              >
                {label}
                <span
                  className={`absolute inset-x-3 -bottom-1 h-[2.5px] rounded-full bg-[var(--brand-red)] transition-transform duration-200 ${
                    active ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {user && (user.role === "TEACHER" || user.role === "ADMIN") && (
            <Link
              href={accountPath(user.role)}
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.sessionStorage.removeItem("bp_allow_public_view");
                }
              }}
              className="hidden items-center gap-1.5 rounded-full bg-[var(--brand-red-deep)] px-4 py-2 text-xs font-extrabold text-white transition hover:opacity-90 sm:inline-flex"
            >
              <ArrowLeft size={14} /> Quản trị
            </Link>
          )}

          {user && <NotificationBell />}

          <div className="relative" ref={accountRef}>
            <button
              type="button"
              onClick={() => {
                setTheme(readThemeMode());
                setFontSize(readFontSizeMode());
                setAccountOpen((v) => !v);
                if (!user) {
                  void syncSession().then((u) => u && setUser(u));
                }
              }}
              aria-expanded={accountOpen}
              aria-label="Mở khu vực tài khoản và hiển thị"
              className="flex h-10 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-2 pr-3 text-sm font-bold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-red)]/50"
            >
              {user ? (
                <>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--brand-red)] text-xs font-black text-white">
                    {initials(user.fullName)}
                  </span>
                  <span className="hidden max-w-[130px] truncate sm:inline">
                    {user.fullName}
                  </span>
                </>
              ) : (
                <>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--surface)] text-[var(--brand-blue-dark)]">
                    <UserRound size={15} />
                  </span>
                  <span className="hidden sm:inline">Tài khoản</span>
                </>
              )}
              <ChevronDown size={14} className="text-[var(--muted)]" />
            </button>

            {accountOpen && (
              <div className="absolute right-0 mt-2.5 w-80 rounded-2xl border border-[var(--line)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-float)]">
                {user ? (
                  <>
                    <div className="border-b border-[var(--line)] pb-3">
                      <span className="inline-flex rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                        Tiến độ đã đồng bộ
                      </span>
                      <strong className="mt-1.5 block truncate text-sm text-[var(--brand-blue-dark)]">
                        {user.fullName}
                      </strong>
                      <p className="truncate text-xs text-[var(--muted)]">
                        {user.email}
                      </p>
                    </div>
                    <div className="mt-2.5 grid gap-1.5 border-b border-[var(--line)] pb-3">
                      <Link
                        href={accountPath(user.role)}
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-[var(--brand-blue-dark)] transition hover:bg-[var(--surface)]"
                      >
                        <span className="flex items-center gap-2">
                          <UserRound size={15} />
                          {user.role === "STUDENT"
                            ? "Trang cá nhân"
                            : "Không gian quản trị"}
                        </span>
                        <span>→</span>
                      </Link>
                      <button
                        type="button"
                        onClick={logout}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[var(--brand-red)] transition hover:bg-[var(--brand-red-soft)]"
                      >
                        <LogOut size={15} /> Đăng xuất
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="border-b border-[var(--line)] pb-3.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-red)]">
                      Chế độ học thử
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                      Đăng nhập để lưu điểm số, thứ hạng Rank XP và sổ tay câu làm sai.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Link
                        href="/dang-nhap"
                        onClick={() => setAccountOpen(false)}
                        className="btn-primary min-h-10 whitespace-nowrap px-3 text-xs"
                      >
                        <LogIn size={14} /> Đăng nhập
                      </Link>
                      <Link
                        href="/dang-ky"
                        onClick={() => setAccountOpen(false)}
                        className="btn-outline min-h-10 whitespace-nowrap px-3 text-xs"
                      >
                        <UserPlus size={14} /> Đăng ký
                      </Link>
                    </div>
                  </div>
                )}

                {/* Display Settings */}
                <div className="mt-3 space-y-3">
                  <div>
                    <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Cỡ chữ
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--surface)] p-1">
                      {(
                        [
                          ["sm", "Nhỏ"],
                          ["md", "Vừa"],
                          ["lg", "Lớn"],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleFontSize(value)}
                          className={`rounded-lg py-1.5 text-xs font-bold transition ${
                            fontSize === value
                              ? "bg-[var(--surface-card)] text-[var(--brand-red)] shadow-sm"
                              : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Giao diện
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--surface)] p-1">
                      {(
                        [
                          ["light", "Sáng", Sun],
                          ["dark", "Tối", Moon],
                          ["system", "Máy", Monitor],
                        ] as const
                      ).map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleTheme(value)}
                          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold transition ${
                            theme === value
                              ? "bg-[var(--surface-card)] text-[var(--brand-red)] shadow-sm"
                              : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
                          }`}
                        >
                          <Icon size={13} /> {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2 on Mobile: Clean 4 Study Tabs */}
      <nav
        aria-label="Điều hướng di động"
        className="no-scrollbar flex items-center justify-around gap-1 overflow-x-auto border-t border-[var(--line)] bg-[var(--bg-cream)] px-3 md:hidden"
      >
        {links.map(([label, href]) => {
          const active = isActiveLink(href);
          return (
            <Link
              key={label}
              href={href}
              onClick={(event) => trackNavigation(event, href)}
              className={`relative shrink-0 px-2.5 py-2.5 text-xs font-bold transition ${
                active ? "text-[var(--brand-red)]" : "text-[var(--muted)]"
              }`}
            >
              {label}
              {active && (
                <span className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-[var(--brand-red)]" />
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
