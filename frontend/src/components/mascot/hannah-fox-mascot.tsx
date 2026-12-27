"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { playFlagDing, playSelectPop } from "@/lib/sound-engine";

export type MascotMood =
  | "idle"
  | "happy"
  | "wave"
  | "detective"
  | "celebrate"
  | "encourage";

type BurstParticle = {
  id: number;
  x: number;
  y: number;
  kind: "star" | "heart";
  color: string;
};

type HannahFoxMascotProps = {
  mood?: MascotMood;
  size?: number;
  trackCursor?: boolean;
  interactive?: boolean;
  onPet?: () => void;
  ariaLabel?: string;
  className?: string;
};

export function HannahFoxMascot({
  mood = "idle",
  size = 180,
  trackCursor = true,
  interactive = true,
  onPet,
  ariaLabel = "Linh vật Bé Cáo Hannah tương tác",
  className = "",
}: HannahFoxMascotProps) {
  const uid = useId().replace(/:/g, "");
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [headTilt, setHeadTilt] = useState(0);
  const [petBounceKey, setPetBounceKey] = useState(0);
  const [isPetted, setIsPetted] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const petTimerRef = useRef<number | null>(null);
  const particleIdRef = useRef(0);

  // Periodic natural eye blinking
  useEffect(() => {
    if (prefersReduced) return;
    let closeTimeout: number | null = null;
    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2600;
      return window.setTimeout(() => {
        setBlinking(true);
        closeTimeout = window.setTimeout(() => {
          setBlinking(false);
          blinkTimer = scheduleBlink();
        }, 145);
      }, delay);
    };
    let blinkTimer = scheduleBlink();
    return () => {
      window.clearTimeout(blinkTimer);
      if (closeTimeout) window.clearTimeout(closeTimeout);
    };
  }, [prefersReduced]);

  // Smooth real-time pointer eye-tracking
  useEffect(() => {
    if (!trackCursor || prefersReduced) return;
    const onMove = (event: PointerEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      const dx = event.clientX - cx;
      const dy = event.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const maxEye = 3.4;
      const factor = Math.min(1, dist / 240);
      setEyeOffset({
        x: (dx / dist) * maxEye * factor,
        y: (dy / dist) * (maxEye * 0.72) * factor,
      });
      setHeadTilt(Math.max(-5, Math.min(5, (dx / 380) * 5)));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [trackCursor, prefersReduced]);

  useEffect(() => {
    return () => {
      if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
    };
  }, []);

  const triggerPet = () => {
    if (!interactive) return;
    setPetBounceKey((k) => k + 1);
    setIsPetted(true);
    if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
    petTimerRef.current = window.setTimeout(() => setIsPetted(false), 1400);

    if (mood === "celebrate") {
      playFlagDing();
    } else {
      playSelectPop();
    }

    if (!prefersReduced) {
      const colors = ["#FF4B5C", "#FFB703", "#1FB5A3", "#FF7A2F"];
      const burst: BurstParticle[] = Array.from({ length: 5 }, (_, idx) => {
        particleIdRef.current += 1;
        const angle = -150 + idx * 32 + (Math.random() * 14 - 7);
        const rad = (angle * Math.PI) / 180;
        const radius = 56 + Math.random() * 24;
        return {
          id: particleIdRef.current,
          x: Math.cos(rad) * radius,
          y: Math.sin(rad) * radius - 18,
          kind: idx % 2 === 0 ? "heart" : "star",
          color: colors[idx % colors.length],
        };
      });
      setParticles((prev) => [...prev.slice(-8), ...burst]);
      window.setTimeout(() => {
        const ids = new Set(burst.map((b) => b.id));
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, 900);
    }

    onPet?.();
  };

  const activeMood: MascotMood = isPetted ? "happy" : mood;
  const joyfulEyes =
    activeMood === "happy" || activeMood === "celebrate" || isPetted;
  const isWaving =
    activeMood === "wave" || activeMood === "celebrate" || isPetted;
  const fastTail =
    isHovered || isPetted || activeMood === "happy" || activeMood === "celebrate";

  const Wrapper = interactive ? "button" : "div";

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex select-none items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Floating interactive hearts & stars */}
      <AnimatePresence>
        {particles.map((p) => (
          <motion.span
            key={p.id}
            initial={{ opacity: 0, scale: 0.3, x: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], scale: [0.5, 1.15, 0.7], x: p.x, y: p.y }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute left-1/2 top-1/3 z-20"
            aria-hidden="true"
          >
            {p.kind === "heart" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill={p.color}>
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill={p.color}>
                <path d="M12 2l2.6 6.7L21.5 9.5l-5.3 4.5 1.7 6.8L12 17.1l-5.9 3.7 1.7-6.8-5.3-4.5 6.9-.8L12 2z" />
              </svg>
            )}
          </motion.span>
        ))}
      </AnimatePresence>

      <Wrapper
        {...(interactive
          ? {
              type: "button" as const,
              onClick: triggerPet,
              onMouseEnter: () => setIsHovered(true),
              onMouseLeave: () => setIsHovered(false),
              "aria-label": ariaLabel,
              title: "Chạm để tương tác với Bé Cáo Hannah!",
            }
          : {})}
        className={`relative block h-full w-full bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-red)] focus-visible:ring-offset-2 rounded-full ${
          interactive ? "cursor-pointer" : ""
        }`}
      >
        <svg
          viewBox="0 0 220 220"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={ariaLabel}
        >
          <defs>
            <linearGradient id={`fur-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FF9642" />
              <stop offset="55%" stopColor="#FF7230" />
              <stop offset="100%" stopColor="#EC551E" />
            </linearGradient>
            <linearGradient id={`cream-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFDF8" />
              <stop offset="100%" stopColor="#FFEED5" />
            </linearGradient>
            <linearGradient id={`scarf-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF5B6B" />
              <stop offset="100%" stopColor="#D62839" />
            </linearGradient>
            <radialGradient id={`blush-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FF5B7F" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#FF5B7F" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`lens-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#C4F1FF" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#60C5F1" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* Soft ground contact shadow */}
          <motion.ellipse
            cx="110"
            cy="202"
            rx="46"
            ry="8.5"
            fill="#2D223C"
            opacity="0.12"
            animate={
              prefersReduced
                ? undefined
                : isPetted || activeMood === "celebrate"
                  ? { rx: [46, 36, 46], opacity: [0.12, 0.07, 0.12] }
                  : { rx: [46, 44, 46] }
            }
            transition={{
              duration: isPetted ? 0.55 : 2.8,
              repeat: activeMood === "celebrate" ? Infinity : 0,
              ease: "easeInOut",
            }}
          />

          {/* Main character rig with squash-and-stretch jump */}
          <motion.g
            key={petBounceKey}
            style={{ transformBox: "view-box", transformOrigin: "50% 88.6%" }}
            initial={
              petBounceKey > 0 && !prefersReduced
                ? { y: 0, scaleX: 1.09, scaleY: 0.9 }
                : false
            }
            animate={
              prefersReduced
                ? undefined
                : petBounceKey > 0
                  ? {
                      y: [0, -16, 2, 0],
                      scaleX: [1.09, 0.94, 1.03, 1],
                      scaleY: [0.9, 1.07, 0.97, 1],
                    }
                  : activeMood === "celebrate"
                    ? { y: [0, -10, 0] }
                    : { y: [0, -2.5, 0] }
            }
            transition={
              petBounceKey > 0
                ? { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
                : {
                    duration: activeMood === "celebrate" ? 0.9 : 3.2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
            }
          >
            {/* LAYER 1: Fluffy Tail */}
            <motion.g
              style={{ transformBox: "view-box", transformOrigin: "62.7% 76.4%" }}
              animate={
                prefersReduced
                  ? undefined
                  : { rotate: fastTail ? [-14, 18, -14] : [-7, 10, -7] }
              }
              transition={{
                duration: fastTail ? 0.55 : 2.2,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <path
                d="M135 170 C168 174 198 152 195 124 C192 104 172 104 164 118 C158 128 153 144 134 152 Z"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              {/* Fluffy cream tail tip */}
              <path
                d="M175 109 C187 108 196 116 195 126 C194 137 183 144 176 138 C178 130 173 125 167 125 C168 117 170 110 175 109 Z"
                fill={`url(#cream-${uid})`}
                stroke="#2D223C"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </motion.g>

            {/* LAYER 2: Torso, Belly & Feet */}
            <motion.g
              style={{ transformBox: "view-box", transformOrigin: "50% 84.5%" }}
              animate={
                prefersReduced ? undefined : { scaleY: [1, 1.022, 1], scaleX: [1, 0.99, 1] }
              }
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            >
              {/* Feet */}
              <ellipse
                cx="89"
                cy="192"
                rx="14"
                ry="9.5"
                fill="#472830"
                stroke="#2D223C"
                strokeWidth="3.2"
              />
              <ellipse
                cx="131"
                cy="192"
                rx="14"
                ry="9.5"
                fill="#472830"
                stroke="#2D223C"
                strokeWidth="3.2"
              />
              {/* Main chubby body */}
              <path
                d="M72 162 C72 136 86 126 110 126 C134 126 148 136 148 162 C148 184 135 194 110 194 C85 194 72 184 72 162 Z"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              {/* Soft cream belly patch */}
              <ellipse cx="110" cy="166" rx="22" ry="23" fill={`url(#cream-${uid})`} />
            </motion.g>

            {/* LAYER 3: Signature Candy Strawberry Scarf */}
            <g>
              {/* Fluttering scarf tail */}
              <motion.path
                style={{ transformBox: "view-box", transformOrigin: "58.2% 61.8%" }}
                d="M126 135 C140 139 148 153 145 168 L131 164 C133 153 128 145 121 140 Z"
                fill={`url(#scarf-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.2"
                strokeLinejoin="round"
                animate={prefersReduced ? undefined : { rotate: [-4, 6, -4] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              />
              {/* Scarf neck wrap */}
              <path
                d="M77 128 C92 140 128 140 143 128 C145 136 140 145 128 148 C114 151 106 151 92 148 C80 145 75 136 77 128 Z"
                fill={`url(#scarf-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.4"
                strokeLinejoin="round"
              />
              {/* Mango gold stripe accent */}
              <path
                d="M91 141 C104 145 116 145 129 141"
                fill="none"
                stroke="#FFE27A"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
            </g>

            {/* LAYER 4: Left Paw */}
            <motion.g
              style={{ transformBox: "view-box", transformOrigin: "34.5% 67.3%" }}
              animate={
                prefersReduced
                  ? undefined
                  : activeMood === "celebrate"
                    ? { rotate: [0, 22, -6, 20, 0] }
                    : { rotate: [0, 3, 0] }
              }
              transition={{
                duration: activeMood === "celebrate" ? 0.9 : 3,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <path
                d="M78 144 C64 149 58 164 65 172 C71 178 82 173 86 162"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="67" cy="168" r="6" fill="#472830" stroke="#2D223C" strokeWidth="2.5" />
            </motion.g>

            {/* LAYER 5: Right Paw (waves enthusiastically!) */}
            <motion.g
              style={{ transformBox: "view-box", transformOrigin: "64.5% 66.4%" }}
              animate={
                prefersReduced
                  ? undefined
                  : isWaving
                    ? { rotate: [-28, -56, -24, -54, -28] }
                    : isHovered
                      ? { rotate: [-14, -34, -14] }
                      : { rotate: [0, -4, 0] }
              }
              transition={{
                duration: isWaving ? 0.75 : isHovered ? 0.85 : 3.1,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <path
                d="M140 144 C156 145 166 156 161 166 C156 174 143 171 137 161"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="158" cy="162" r="6" fill="#472830" stroke="#2D223C" strokeWidth="2.5" />
            </motion.g>

            {/* LAYER 6: Expressive Head */}
            <motion.g
              style={{ transformBox: "view-box", transformOrigin: "50% 58.2%" }}
              animate={{
                rotate: prefersReduced
                  ? 0
                  : activeMood === "detective"
                    ? -6
                    : activeMood === "encourage"
                      ? 4
                      : headTilt,
              }}
              transition={{ type: "spring", stiffness: 160, damping: 18 }}
            >
              {/* Left Ear */}
              <motion.g
                style={{ transformBox: "view-box", transformOrigin: "33.6% 30%" }}
                animate={
                  prefersReduced
                    ? undefined
                    : isHovered || isPetted
                      ? { rotate: [-6, 4, -4, 0] }
                      : { rotate: [0, -3.5, 0, 0, 0] }
                }
                transition={{
                  duration: isHovered ? 0.65 : 4.2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <path
                  d="M66 78 C54 48 56 26 70 22 C84 19 95 42 96 62 Z"
                  fill={`url(#fur-${uid})`}
                  stroke="#2D223C"
                  strokeWidth="3.5"
                  strokeLinejoin="round"
                />
                {/* Dark ear tip */}
                <path
                  d="M61 42 C60 30 64 23 70 22 C76 21 82 28 85 38 C78 35 68 37 61 42 Z"
                  fill="#472830"
                />
                {/* Inner peach ear */}
                <path
                  d="M70 67 C65 51 67 39 73 37 C79 36 85 48 86 60 Z"
                  fill="#FFD5B3"
                />
              </motion.g>

              {/* Right Ear */}
              <motion.g
                style={{ transformBox: "view-box", transformOrigin: "66.4% 30%" }}
                animate={
                  prefersReduced
                    ? undefined
                    : isHovered || isPetted
                      ? { rotate: [6, -4, 4, 0] }
                      : { rotate: [0, 0, 0, 3.5, 0] }
                }
                transition={{
                  duration: isHovered ? 0.65 : 4.6,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <path
                  d="M154 78 C166 48 164 26 150 22 C136 19 125 42 124 62 Z"
                  fill={`url(#fur-${uid})`}
                  stroke="#2D223C"
                  strokeWidth="3.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M159 42 C160 30 156 23 150 22 C144 21 138 28 135 38 C142 35 152 37 159 42 Z"
                  fill="#472830"
                />
                <path
                  d="M150 67 C155 51 153 39 147 37 C141 36 135 48 134 60 Z"
                  fill="#FFD5B3"
                />
              </motion.g>

              {/* Head base shape with adorable fluffy cheek tufts */}
              <path
                d="M110 47 C140 47 161 65 162 91 C166 96 168 104 160 110 C154 127 135 137 110 137 C85 137 66 127 60 110 C52 104 54 96 58 91 C59 65 80 47 110 47 Z"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />

              {/* Playful top fur tuft */}
              <path
                d="M102 48 C105 38 111 36 112 45 C115 39 121 40 119 48"
                fill={`url(#fur-${uid})`}
                stroke="#2D223C"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Snowy cream cheek mask */}
              <path
                d="M61 106 C65 92 84 89 97 101 C104 107 107 105 110 103 C113 105 116 107 123 101 C136 89 155 92 159 106 C153 125 134 135 110 135 C86 135 67 125 61 106 Z"
                fill={`url(#cream-${uid})`}
              />

              {/* Rosy cheeks */}
              <motion.ellipse
                cx="74"
                cy="108"
                rx="10"
                ry="6"
                fill={`url(#blush-${uid})`}
                animate={{ opacity: joyfulEyes || isHovered ? 1 : 0.55 }}
                transition={{ duration: 0.25 }}
              />
              <motion.ellipse
                cx="146"
                cy="108"
                rx="10"
                ry="6"
                fill={`url(#blush-${uid})`}
                animate={{ opacity: joyfulEyes || isHovered ? 1 : 0.55 }}
                transition={{ duration: 0.25 }}
              />

              {/* EYES: Joyful happy arcs vs. live cursor-tracking glossy eyes */}
              {joyfulEyes ? (
                <g fill="none" stroke="#2D223C" strokeWidth="4" strokeLinecap="round">
                  <path d="M80 93 Q89 82 98 93" />
                  <path d="M122 93 Q131 82 140 93" />
                </g>
              ) : (
                <g>
                  {/* Left Eye */}
                  <motion.g
                    style={{ transformBox: "view-box", transformOrigin: "40.5% 41.4%" }}
                    animate={{ scaleY: blinking ? 0.08 : 1 }}
                    transition={{ duration: 0.09 }}
                  >
                    <circle
                      cx="89"
                      cy="91"
                      r="11.5"
                      fill="#FFFFFF"
                      stroke="#2D223C"
                      strokeWidth="2.8"
                    />
                    <motion.g
                      animate={{ x: eyeOffset.x, y: eyeOffset.y }}
                      transition={{ type: "spring", stiffness: 260, damping: 22 }}
                    >
                      <circle cx="89" cy="91" r="7" fill="#2D223C" />
                      <circle cx="86.5" cy="88" r="2.7" fill="#FFFFFF" />
                      <circle cx="92" cy="93.5" r="1.2" fill="#FFFFFF" />
                    </motion.g>
                  </motion.g>

                  {/* Right Eye */}
                  <motion.g
                    style={{ transformBox: "view-box", transformOrigin: "59.5% 41.4%" }}
                    animate={{ scaleY: blinking ? 0.08 : 1 }}
                    transition={{ duration: 0.09 }}
                  >
                    <circle
                      cx="131"
                      cy="91"
                      r="11.5"
                      fill="#FFFFFF"
                      stroke="#2D223C"
                      strokeWidth="2.8"
                    />
                    <motion.g
                      animate={{ x: eyeOffset.x, y: eyeOffset.y }}
                      transition={{ type: "spring", stiffness: 260, damping: 22 }}
                    >
                      <circle cx="131" cy="91" r="7" fill="#2D223C" />
                      <circle cx="128.5" cy="88" r="2.7" fill="#FFFFFF" />
                      <circle cx="134" cy="93.5" r="1.2" fill="#FFFFFF" />
                    </motion.g>
                  </motion.g>
                </g>
              )}

              {/* Cute Glossy Nose */}
              <path
                d="M104 103 C104 100 116 100 116 103 C116 107 112 110 110 110 C108 110 104 107 104 103 Z"
                fill="#2D223C"
              />
              <ellipse cx="108.5" cy="103" rx="2.2" ry="1.1" fill="#FFFFFF" opacity="0.65" />

              {/* Dynamic Mouth */}
              {joyfulEyes || activeMood === "wave" ? (
                <g>
                  <path
                    d="M99 113 Q110 127 121 113 Z"
                    fill="#FF4B5C"
                    stroke="#2D223C"
                    strokeWidth="2.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M104 120 Q110 116 116 120"
                    fill="none"
                    stroke="#FF9AA6"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <path
                  d="M101 114 Q105.5 119 110 113 Q114.5 119 119 114"
                  fill="none"
                  stroke="#2D223C"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Detective Mood Magnifying Glass */}
              {activeMood === "detective" && (
                <motion.g
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18 }}
                >
                  <line
                    x1="149"
                    y1="108"
                    x2="168"
                    y2="128"
                    stroke="#FFB703"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="149"
                    y1="108"
                    x2="168"
                    y2="128"
                    stroke="#2D223C"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="134"
                    cy="92"
                    r="18"
                    fill={`url(#lens-${uid})`}
                    stroke="#FFB703"
                    strokeWidth="4.2"
                  />
                  <circle
                    cx="134"
                    cy="92"
                    r="19.5"
                    fill="none"
                    stroke="#2D223C"
                    strokeWidth="2"
                  />
                  <path
                    d="M124 83 A12 12 0 0 1 138 80"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </motion.g>
              )}

              {/* Celebrate Golden Sparkles */}
              {activeMood === "celebrate" && (
                <motion.g
                  animate={prefersReduced ? undefined : { opacity: [0.6, 1, 0.6], y: [0, -4, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <path
                    d="M44 46 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 Z"
                    fill="#FFB703"
                  />
                  <path
                    d="M178 38 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5 Z"
                    fill="#FF4B5C"
                  />
                  <circle cx="164" cy="24" r="3.5" fill="#1FB5A3" />
                </motion.g>
              )}
            </motion.g>
          </motion.g>
        </svg>
      </Wrapper>
    </div>
  );
}
