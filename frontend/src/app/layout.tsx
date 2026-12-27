import type { Metadata, Viewport } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import "./globals.css";
import { SiteFrame } from "@/components/layout/site-frame";

const baloo2 = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700", "800"],
  display: "swap",
  variable: "--font-display",
});

const nunito = Nunito({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://officestaging.id.vn";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFF9EC" },
    { media: "(prefers-color-scheme: dark)", color: "#18162B" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Hannah Tool · HannahCenter — Học & Luyện đề Tiếng Anh vui nhộn",
    template: "%s | HannahCenter",
  },
  description:
    "Hannah Tool của HannahCenter — công cụ luyện đề từng câu tập trung, ôn thẻ Flashcard 3D, nghe phát âm chuẩn và tương tác cùng Bé Cáo Hannah.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Hannah Tool",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "Hannah Tool · HannahCenter — Học & Luyện đề Tiếng Anh vui nhộn",
    description:
      "Luyện đề từng câu tập trung, chấm điểm tức thì, nghe phát âm chuẩn và thăng hạng cùng Bé Cáo Hannah mỗi ngày.",
    type: "website",
    locale: "vi_VN",
  },
};

const appearanceInitScript = `(function(){try{var t=localStorage.getItem("hec_theme")||"light";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark");var f=localStorage.getItem("hec_font_size")||"md";document.documentElement.dataset.fontSize=f;}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceInitScript }} />
      </head>
      <body className={`${nunito.variable} ${baloo2.variable}`}>
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}
