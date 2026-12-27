---
name: HECFlash Study Hub — Sunny Strawberry Arcade
description: Playful, tactile cartoon English learning world for Vietnamese students from Primary to High School, anchored by Bé Cáo HEC mascot.
colors:
  cream: "#fff9ec"
  surface: "#fff1d6"
  surface-strong: "#f2dfb9"
  paper: "#ffffff"
  ink: "#2d223c"
  muted: "#6e627e"
  line: "#ebd9b8"
  strawberry: "#ff4b5c"
  strawberry-lip: "#d62839"
  mango: "#ffb703"
  mango-lip: "#d98a00"
  aqua: "#1fb5a3"
  aqua-lip: "#138a7c"
  sky: "#2da8f0"
  sky-lip: "#167ec0"
  grape: "#8b5cf6"
  grape-lip: "#6b3cd9"
  dark-ground: "#18162b"
  dark-card: "#23203d"
typography:
  display:
    fontFamily: "Baloo 2, Nunito, Arial, sans-serif"
    fontWeight: 800
    lineHeight: 1.15
  body:
    fontFamily: "Nunito, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.7
rounded:
  control: "16px"
  card: "26px"
  modal: "28px"
  pill: "999px"
---

# Design System: HECFlash — Sunny Strawberry Arcade

## Visual World
**HECFlash** is a joyful, tactile cartoon study hub designed for elementary, middle, and high-school English learners in Vietnam. Every interactive control feels like a pressable 3D toy block (`border-2` + solid bottom lip shadow that physically depresses on `:active`), framed on warm buttercream (`#FFF9EC`) in light mode and cozy Starry Night plum (`#18162B`) in dark mode.

## Mascot Companion
**Bé Cáo Thông Minh HEC** (`frontend/public/images/mascot/fox-*.jpg`) accompanies learners across 5 consistent flat-cel-shaded expressions:
- `fox-welcome.jpg` — Header emblem, Home Hero, Login & Exam Start greetings
- `fox-cheer.jpg` — Exam Room sidebar milestone encouragement & Register welcome
- `fox-detective.jpg` — Exam explanations, Review Hub & Forgot Password guide
- `fox-celebrate.jpg` — Confetti celebration screen (>= 70%) & completed Flashcard deck
- `fox-encourage.jpg` — Gentle encouragement (< 70%) & empty review states

## Exam Room Principles
1. **One Question Focus by Default:** Single-question stage with smooth directional slide, `← Câu trước` / `Câu sau →` tactile 3D dock, keyboard navigation (`←`/`→`, `A–D`, `F`), mobile swipe, and an optional `[Từng câu | Toàn bộ]` switch.
2. **Lego-Block Question Palette:** Direct jump to any question with 4 distinct states (Active Sky, Answered Aqua, Flagged Mango, Unanswered Cream) plus quick filters.
3. **Smart Split Reading + Interactive Highlighter:** Long passages pin cleanly on the left with a 3-color sentence highlighter while single questions animate independently on the right.
4. **Zero-Server-Cost EdTech Polish:** Web Audio API cartoon SFX (with Sound Toggle), Canvas Confetti celebration, Web Speech API English pronunciation (`SpeakButton`), 3D Mistake Flashcards, and PWA home-screen installability.
