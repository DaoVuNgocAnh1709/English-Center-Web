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
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { SoundToggle } from "@/components/ui/sound-toggle";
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
const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};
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
          ? "border-b-2 border-[var(--line)] shadow-[0_6px_24px_rgba(45,34,60,.08)]"
          : "border-b-2 border-transparent"
      }`}
    >
      {isNavigating && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 overflow-hidden bg-[var(--brand-red)]/15">
          <div className="h-full w-1/2 animate-pulse rounded-r-full bg-[var(--brand-red)]" />
        </div>
      )}

      {/* Row 1: Playful Cartoon Header */}
      <div className="mx-auto flex h-[60px] w-full items-center justify-between gap-4 px-[clamp(16px,3.2vw,52px)] md:h-[78px]">
        <Link
          href="/"
          onClick={(event) => trackNavigation(event, "/")}
          className="group flex shrink-0 items-center gap-2.5"
          aria-label="Trang chủ HannahCenter · Hannah Tool"
        >
          <span className="relative grid size-10 shrink-0 place-items-center rounded-2xl border-2 border-[var(--brand-mango)] bg-[#fff9ec] shadow-[0_3px_0_var(--brand-mango-dark)] transition-transform group-hover:scale-105 md:size-11">
            <HannahFoxMascot
              size={38}
              trackCursor={false}
              interactive={false}
              ariaLabel="Logo Bé Cáo Hannah"
            />
          </span>
          <span className="leading-none">
            <span className="font-display text-[20px] font-extrabold tracking-[-.02em] text-[var(--brand-blue-dark)] md:text-[24px]">
              Hannah
            </span>
            <span className="font-display text-[20px] font-extrabold tracking-[-.02em] text-[var(--brand-red)] md:text-[24px]">
              Center
            </span>
            <span className="font-display text-[22px] font-extrabold text-[var(--brand-mango)] md:text-[26px]">
              .
            </span>
            <span className="mt-0.5 block text-[9.5px] font-extrabold uppercase tracking-[.16em] text-[var(--muted)]">
              HANNAH TOOL
            </span>
          </span>
        </Link>

        {/* Desktop Centered 4 Clean Study Tabs */}
        <nav
          className="hidden items-center gap-2 md:flex lg:gap-3"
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
                className={`relative whitespace-nowrap rounded-2xl border-2 px-4 py-2 font-display text-[15px] font-extrabold transition-all ${
                  active
                    ? "border-[var(--brand-red-dark)] bg-[var(--brand-red)] text-white shadow-[0_3px_0_var(--brand-red-dark)]"
                    : "border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-[var(--surface-card)] hover:text-[var(--brand-blue-dark)]"
                }`}
              >
                {label}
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
              className="hidden items-center gap-1.5 rounded-full border-2 border-[#4f1022] bg-[#7d1930] px-4 py-2 font-display text-xs font-extrabold text-white shadow-[0_3px_0_#4f1022] transition hover:opacity-95 sm:inline-flex"
            >
              <ArrowLeft size={14} /> Quản trị
            </Link>
          )}

          <SoundToggle compact />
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
              className="flex h-11 items-center gap-2 rounded-full border-2 border-[var(--line)] bg-[var(--surface-card)] px-2 pr-3.5 font-display text-sm font-extrabold text-[var(--brand-blue-dark)] shadow-[0_3px_0_var(--line)] transition-all hover:border-[var(--brand-red)] active:translate-y-0.5"
            >
              {user ? (
                <>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--brand-red)] font-display text-xs font-extrabold text-white">
                    {initials(user.fullName)}
                  </span>
                  <span className="hidden max-w-[130px] truncate sm:inline">
                    {user.fullName}
                  </span>
                </>
              ) : (
                <>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--brand-amber-soft)] text-[var(--brand-blue-dark)]">
                    <UserRound size={15} />
                  </span>
                  <span className="hidden sm:inline">Tài khoản</span>
                </>
              )}
              <ChevronDown size={14} className="text-[var(--muted)]" />
            </button>

            {accountOpen && (
              <div className="absolute right-0 mt-2.5 w-80 rounded-[24px] border-2 border-[var(--line)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-float)]">
                {user ? (
                  <>
                    <div className="border-b-2 border-[var(--line)] pb-3">
                      <span className="inline-flex rounded-full bg-[var(--brand-aqua-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                        Tiến độ đã đồng bộ
                      </span>
                      <strong className="mt-1.5 block truncate font-display text-base text-[var(--brand-blue-dark)]">
                        {user.fullName}
                      </strong>
                      <p className="truncate text-xs font-semibold text-[var(--muted)]">
                        {user.email}
                      </p>
                    </div>
                    <div className="mt-2.5 grid gap-1.5 border-b-2 border-[var(--line)] pb-3">
                      <Link
                        href={accountPath(user.role)}
                        onClick={() => setAccountOpen(false)}
                        className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-extrabold text-[var(--brand-blue-dark)] transition hover:bg-[var(--surface)]"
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
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-extrabold text-[var(--brand-red)] transition hover:bg-[var(--brand-red-soft)]"
                      >
                        <LogOut size={15} /> Đăng xuất
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="border-b-2 border-[var(--line)] pb-3.5">
                    <p className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--brand-red)]">
                      Chế độ học thử
                    </p>
                    <p className="mt-1 text-xs font-semibold leading-5 text-[var(--muted)]">
                      Đăng nhập để lưu điểm số, huy hiệu Rank XP và thẻ Flashcard câu sai cùng Bé Cáo Hannah.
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
                    <span className="block font-display text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Cỡ chữ (rất hợp cho các bé!)
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-[var(--surface)] p-1">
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
                          className={`rounded-xl py-1.5 font-display text-xs font-extrabold transition ${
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
                    <span className="block font-display text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Giao diện
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-[var(--surface)] p-1">
                      {(
                        [
                          ["light", "Sáng", Sun],
                          ["dark", "Sao đêm", Moon],
                          ["system", "Máy", Monitor],
                        ] as const
                      ).map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleTheme(value)}
                          className={`flex items-center justify-center gap-1 rounded-xl py-1.5 font-display text-xs font-extrabold transition ${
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
        className="no-scrollbar flex items-center justify-around gap-1 overflow-x-auto border-t-2 border-[var(--line)] bg-[var(--bg-cream)] px-3 py-1.5 md:hidden"
      >
        {links.map(([label, href]) => {
          const active = isActiveLink(href);
          return (
            <Link
              key={label}
              href={href}
              onClick={(event) => trackNavigation(event, href)}
              className={`shrink-0 rounded-xl px-3 py-1.5 font-display text-xs font-extrabold transition ${
                active
                  ? "bg-[var(--brand-red)] text-white"
                  : "text-[var(--muted)]"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
