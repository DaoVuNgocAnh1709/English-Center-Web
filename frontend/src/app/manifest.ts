import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hannah Tool · HannahCenter — Học & Luyện đề Tiếng Anh",
    short_name: "Hannah Tool",
    description:
      "Ứng dụng luyện đề tiếng Anh từng câu, ôn thẻ Flashcard 3D, nghe phát âm chuẩn và thăng hạng cùng Bé Cáo Hannah.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFF9EC",
    theme_color: "#FF4B5C",
    lang: "vi",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/images/mascot/fox-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
