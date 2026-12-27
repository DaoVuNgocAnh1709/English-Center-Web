"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";

export type RankTierKey =
  | "bronze"
  | "silver"
  | "gold"
  | "platinum"
  | "diamond"
  | "ruby";

export type RankTierConfig = {
  key: RankTierKey;
  code: string;
  name: string;
  minXp: number;
  accent: string;
  accentDark: string;
  softBg: string;
  tagline: string;
};

export const RANK_TIERS: readonly RankTierConfig[] = [
  {
    key: "bronze",
    code: "01",
    name: "Đồng",
    minXp: 0,
    accent: "#C27132",
    accentDark: "#8A4716",
    softBg: "rgba(194, 113, 50, 0.14)",
    tagline: "Khởi đầu vững chắc cho những bước chân đầu tiên",
  },
  {
    key: "silver",
    code: "02",
    name: "Bạc",
    minXp: 300,
    accent: "#7C8FA6",
    accentDark: "#4B5D73",
    softBg: "rgba(124, 143, 166, 0.16)",
    tagline: "Tạo thói quen luyện đề đều đặn mỗi tuần",
  },
  {
    key: "gold",
    code: "03",
    name: "Vàng",
    minXp: 800,
    accent: "#E09A00",
    accentDark: "#A66A00",
    softBg: "rgba(255, 183, 3, 0.18)",
    tagline: "Nắm chắc ngữ pháp và vượt mốc điểm cao",
  },
  {
    key: "platinum",
    code: "04",
    name: "Bạch Kim",
    minXp: 1600,
    accent: "#1FB5A3",
    accentDark: "#117A6D",
    softBg: "rgba(31, 181, 163, 0.16)",
    tagline: "Thành thạo luyện đề và xử lý nhanh các câu khó",
  },
  {
    key: "diamond",
    code: "05",
    name: "Kim Cương",
    minXp: 2800,
    accent: "#2DA8F0",
    accentDark: "#156CB3",
    softBg: "rgba(45, 168, 240, 0.16)",
    tagline: "Top học viên bền bỉ với độ chính xác ấn tượng",
  },
  {
    key: "ruby",
    code: "06",
    name: "Hồng Ngọc",
    minXp: 4500,
    accent: "#FF4B5C",
    accentDark: "#B91C2C",
    softBg: "rgba(255, 75, 92, 0.16)",
    tagline: "Danh hiệu tối thượng tại HannahCenter",
  },
] as const;

const PALETTE: Record<
  RankTierKey,
  {
    rimLight: string;
    rimMid: string;
    rimDark: string;
    coreLight: string;
    coreDark: string;
    gem: string;
    gemHighlight: string;
    glow: string;
  }
> = {
  bronze: {
    rimLight: "#F2B680",
    rimMid: "#C97A3E",
    rimDark: "#7C3F14",
    coreLight: "#B6642A",
    coreDark: "#6E3510",
    gem: "#FFD59E",
    gemHighlight: "#FFF5E6",
    glow: "rgba(194, 113, 50, 0.25)",
  },
  silver: {
    rimLight: "#F4F8FC",
    rimMid: "#B2C1D1",
    rimDark: "#5A6C80",
    coreLight: "#8FA2B8",
    coreDark: "#4B5D73",
    gem: "#E8F1FA",
    gemHighlight: "#FFFFFF",
    glow: "rgba(124, 143, 166, 0.26)",
  },
  gold: {
    rimLight: "#FFF099",
    rimMid: "#FFB703",
    rimDark: "#B57100",
    coreLight: "#F59E0B",
    coreDark: "#9A5B00",
    gem: "#FFF4B8",
    gemHighlight: "#FFFFFF",
    glow: "rgba(255, 183, 3, 0.3)",
  },
  platinum: {
    rimLight: "#BFF8F0",
    rimMid: "#2DD4BF",
    rimDark: "#0F766E",
    coreLight: "#1FB5A3",
    coreDark: "#0D5F58",
    gem: "#D4FFF9",
    gemHighlight: "#FFFFFF",
    glow: "rgba(31, 181, 163, 0.28)",
  },
  diamond: {
    rimLight: "#CBE9FF",
    rimMid: "#38BDF8",
    rimDark: "#1D4ED8",
    coreLight: "#2DA8F0",
    coreDark: "#1E40AF",
    gem: "#E0F2FE",
    gemHighlight: "#FFFFFF",
    glow: "rgba(45, 168, 240, 0.3)",
  },
  ruby: {
    rimLight: "#FFD166",
    rimMid: "#FF4B5C",
    rimDark: "#9F1239",
    coreLight: "#F43F5E",
    coreDark: "#881337",
    gem: "#FFE4E6",
    gemHighlight: "#FFFFFF",
    glow: "rgba(255, 75, 92, 0.32)",
  },
};

export function RankEmblem({
  tier,
  size = 132,
  locked = false,
  className = "",
}: {
  tier: RankTierKey;
  size?: number;
  locked?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const prefersReduced = useReducedMotion();
  const colors = PALETTE[tier];

  return (
    <motion.div
      key={tier}
      initial={prefersReduced ? false : { scale: 0.86, rotate: -6, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 20 }}
      whileHover={prefersReduced ? undefined : { scale: 1.05, rotate: 2 }}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Ambient hue-matched soft glow behind shield */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-full blur-xl transition-colors duration-300"
        style={{ background: colors.glow, opacity: locked ? 0.45 : 0.9 }}
      />

      <svg
        viewBox="0 0 180 180"
        className={`relative z-10 h-full w-full overflow-visible drop-shadow-[0_10px_14px_rgba(45,34,60,0.16)] ${
          locked ? "saturate-[0.75]" : ""
        }`}
        role="img"
        aria-label={`Huy hiệu Hạng ${RANK_TIERS.find((t) => t.key === tier)?.name ?? tier}`}
      >
        <defs>
          <linearGradient id={`rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors.rimLight} />
            <stop offset="52%" stopColor={colors.rimMid} />
            <stop offset="100%" stopColor={colors.rimDark} />
          </linearGradient>
          <linearGradient id={`core-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={colors.coreLight} />
            <stop offset="100%" stopColor={colors.coreDark} />
          </linearGradient>
          <linearGradient id={`gold-crown-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF099" />
            <stop offset="55%" stopColor="#FFB703" />
            <stop offset="100%" stopColor="#B57100" />
          </linearGradient>
          <clipPath id={`shield-clip-${uid}`}>
            <path d="M90 24 L144 46 L138 112 C135 135 113 151 90 160 C67 151 45 135 42 112 L36 46 Z" />
          </clipPath>
        </defs>

        {/* TIER-SPECIFIC BACK ORNAMENTS */}
        {/* Silver / Platinum / Diamond / Ruby Wings */}
        {(tier === "silver" ||
          tier === "platinum" ||
          tier === "diamond" ||
          tier === "ruby") && (
          <g stroke="#2D223C" strokeWidth="2.6" strokeLinejoin="round">
            {/* Left wing */}
            <path
              d="M42 74 L14 60 L24 82 L12 90 L38 102 Z"
              fill={`url(#rim-${uid})`}
            />
            {/* Right wing */}
            <path
              d="M138 74 L166 60 L156 82 L168 90 L142 102 Z"
              fill={`url(#rim-${uid})`}
            />
          </g>
        )}

        {/* Gold & Ruby Laurel Wreath */}
        {(tier === "gold" || tier === "ruby") && (
          <g fill="none" stroke={`url(#gold-crown-${uid})`} strokeWidth="4.2" strokeLinecap="round">
            <path d="M40 132 C22 112 22 76 34 54" />
            <path d="M140 132 C158 112 158 76 146 54" />
            <circle cx="24" cy="96" r="4" fill="#FFE27A" stroke="#2D223C" strokeWidth="1.8" />
            <circle cx="28" cy="74" r="3.5" fill="#FFE27A" stroke="#2D223C" strokeWidth="1.8" />
            <circle cx="156" cy="96" r="4" fill="#FFE27A" stroke="#2D223C" strokeWidth="1.8" />
            <circle cx="152" cy="74" r="3.5" fill="#FFE27A" stroke="#2D223C" strokeWidth="1.8" />
          </g>
        )}

        {/* Royal Crown for Ruby & Diamond Gem Topper */}
        {tier === "ruby" && (
          <path
            d="M66 32 L72 12 L84 22 L90 8 L96 22 L108 12 L114 32 Z"
            fill={`url(#gold-crown-${uid})`}
            stroke="#2D223C"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
        )}
        {tier === "diamond" && (
          <polygon
            points="90,8 106,22 90,34 74,22"
            fill="#E0F2FE"
            stroke="#2D223C"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        )}

        {/* OUTER METALLIC SHIELD */}
        <path
          d="M90 22 L147 45 L140 113 C137 137 114 154 90 163 C66 154 43 137 40 113 L33 45 Z"
          fill={`url(#rim-${uid})`}
          stroke="#2D223C"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* INNER SHIELD CORE */}
        <path
          d="M90 33 L136 52 L131 110 C128 129 109 143 90 151 C71 143 52 129 49 110 L44 52 Z"
          fill={`url(#core-${uid})`}
          stroke="#2D223C"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Subtle vertical ridge highlight for 3D bevel */}
        <path
          d="M90 35 L134 53 L129 109 C126 127 109 140 90 148 Z"
          fill="#FFFFFF"
          opacity="0.14"
        />

        {/* TIER-SPECIFIC CENTER ICONOGRAPHY */}
        {tier === "bronze" && (
          <g>
            {/* Classic Bronze single chevron + warm emblem star */}
            <path
              d="M68 106 L90 122 L112 106"
              fill="none"
              stroke={colors.gem}
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon
              points="90,56 96,72 113,73 100,83 104,99 90,90 76,99 80,83 67,73 84,72"
              fill={colors.gem}
              stroke="#2D223C"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {tier === "silver" && (
          <g>
            {/* Dual polished Silver chevrons + diamond center */}
            <path
              d="M66 96 L90 112 L114 96"
              fill="none"
              stroke={colors.gem}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M70 112 L90 126 L110 112"
              fill="none"
              stroke={colors.rimLight}
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon
              points="90,52 106,72 90,92 74,72"
              fill={colors.gem}
              stroke="#2D223C"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <polygon points="90,58 98,72 90,85 82,72" fill="#FFFFFF" opacity="0.6" />
          </g>
        )}

        {tier === "gold" && (
          <g>
            {/* Radiant Golden Starburst Medal */}
            <circle
              cx="90"
              cy="88"
              r="28"
              fill="#FFF4B8"
              opacity="0.22"
            />
            <polygon
              points="90,50 99,72 123,74 104,89 110,112 90,99 70,112 76,89 57,74 81,72"
              fill="#FFE27A"
              stroke="#2D223C"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <circle cx="90" cy="84" r="9" fill="#FFFFFF" opacity="0.6" />
          </g>
        )}

        {tier === "platinum" && (
          <g>
            {/* Crystalline Platinum Hex-Prism + 3 mini stars */}
            <polygon
              points="90,50 116,66 116,98 90,114 64,98 64,66"
              fill={colors.gem}
              stroke="#2D223C"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <polygon
              points="90,62 105,72 105,92 90,102 75,92 75,72"
              fill="#1FB5A3"
            />
            <polygon points="90,62 105,72 90,82 75,72" fill="#FFFFFF" opacity="0.55" />
            <circle cx="72" cy="126" r="3.5" fill={colors.gem} />
            <circle cx="90" cy="132" r="4.5" fill={colors.gem} />
            <circle cx="108" cy="126" r="3.5" fill={colors.gem} />
          </g>
        )}

        {tier === "diamond" && (
          <g>
            {/* Prismatic Cut Diamond Core */}
            <polygon
              points="70,68 110,68 122,84 90,124 58,84"
              fill="#E0F2FE"
              stroke="#2D223C"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon points="70,68 90,84 58,84" fill="#BAE6FD" />
            <polygon points="110,68 122,84 90,84" fill="#7DD3FC" />
            <polygon points="90,84 122,84 90,124" fill="#38BDF8" opacity="0.7" />
            <polygon points="70,68 110,68 90,84" fill="#FFFFFF" opacity="0.85" />
          </g>
        )}

        {tier === "ruby" && (
          <g>
            {/* Royal Crimson Ruby Hexagon Core with Golden Winged Frame */}
            <polygon
              points="90,52 114,68 114,100 90,118 66,100 66,68"
              fill="#FFE27A"
              stroke="#2D223C"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <polygon
              points="90,60 106,72 106,96 90,109 74,96 74,72"
              fill="#FF4B5C"
              stroke="#2D223C"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <polygon points="90,60 106,72 90,84 74,72" fill="#FF9AA6" opacity="0.8" />
            <circle cx="84" cy="76" r="3.5" fill="#FFFFFF" opacity="0.9" />
            <path
              d="M69 124 L90 136 L111 124"
              fill="none"
              stroke="#FFE27A"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Animated diagonal metallic light sheen clipped inside shield */}
        {!prefersReduced && (
          <g clipPath={`url(#shield-clip-${uid})`}>
            <motion.rect
              x="-60"
              y="0"
              width="34"
              height="200"
              fill="#FFFFFF"
              opacity="0.22"
              transform="rotate(24 90 90)"
              animate={{ x: [-60, 220] }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                repeatDelay: 3.4,
                ease: "easeInOut",
              }}
            />
          </g>
        )}

        {/* Floating sparkle dots for Gold+ */}
        {(tier === "gold" ||
          tier === "platinum" ||
          tier === "diamond" ||
          tier === "ruby") && (
          <motion.g
            animate={prefersReduced ? undefined : { opacity: [0.5, 1, 0.5], scale: [0.92, 1.08, 0.92] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}
          >
            <path
              d="M150 32 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5 Z"
              fill={colors.rimLight}
            />
            <path
              d="M28 40 l2 4 4 2 -4 2 -2 4 -2 -4 -4 -2 4 -2 Z"
              fill={colors.rimLight}
            />
          </motion.g>
        )}
      </svg>
    </motion.div>
  );
}
