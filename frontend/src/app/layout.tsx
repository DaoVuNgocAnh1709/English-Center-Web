import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { SiteFrame } from "@/components/layout/site-frame";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-be-vietnam-pro",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://officestaging.id.vn";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "HECFlash · Luyện đề & Học tiếng Anh", template: "%s | HECFlash" },
  description:
    "Nền tảng luyện đề, ôn tập câu sai và thư viện học liệu tiếng Anh trực tuyến gọn gàng, tập trung và theo sát tiến độ.",
  openGraph: {
    title: "HECFlash · Luyện đề & Học tiếng Anh",
    description: "Luyện đề thông minh, chấm điểm tức thì, giải thích chi tiết và theo dõi tiến bộ mỗi ngày.",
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
      <body className={beVietnamPro.variable}>
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}
