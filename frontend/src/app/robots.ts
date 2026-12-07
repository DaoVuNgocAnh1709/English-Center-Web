import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://officestaging.id.vn").replace(/\/+$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/giao-vien", "/hoc-vien", "/api"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}

