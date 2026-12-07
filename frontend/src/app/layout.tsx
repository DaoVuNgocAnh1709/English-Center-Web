import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { SiteFrame } from "@/components/site-frame";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-be-vietnam-pro",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://officestaging.id.vn";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Bright Path English | Trung tâm tiếng Anh", template: "%s | Bright Path English" },
  description: "Hệ thống học tập, luyện đề tiếng Anh trực tuyến và đào tạo học sinh theo lộ trình bài bản tại Hà Nội và Hưng Yên.",
  openGraph: {
    title: "Bright Path English | Trung tâm tiếng Anh",
    description: "Học chắc nền tảng, luyện đề thông minh và tự tin giao tiếp tiếng Anh.",
    type: "website",
    locale: "vi_VN",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body className={beVietnamPro.variable}>
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}

