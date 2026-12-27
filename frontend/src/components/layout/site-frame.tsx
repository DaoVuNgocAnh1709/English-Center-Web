"use client";

import { usePathname } from "next/navigation";
import { Header } from "./header";
import { Footer } from "./footer";
import { RouteMotion } from "./route-motion";

export function SiteFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStaff =
    pathname === "/admin" || pathname.startsWith("/giao-vien/dashboard");
  const isExamRoom =
    pathname.startsWith("/luyen-de/") && pathname !== "/luyen-de";
  const hideSiteChrome =
    isStaff ||
    isExamRoom ||
    pathname === "/dang-nhap" ||
    pathname === "/dang-ky" ||
    pathname === "/quen-mat-khau";

  return (
    <div className="flex min-h-screen flex-col">
      {!hideSiteChrome && <Header />}
      <main className="flex-1">
        <RouteMotion key={pathname}>{children}</RouteMotion>
      </main>
      {!hideSiteChrome && <Footer />}
    </div>
  );
}
