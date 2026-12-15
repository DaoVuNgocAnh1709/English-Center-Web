"use client";

export type ThemeMode = "light" | "dark" | "system";
export type FontSizeMode = "sm" | "md" | "lg";

const THEME_KEY = "hec_theme";
const FONT_KEY = "hec_font_size";

export function readThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const raw = window.localStorage.getItem(THEME_KEY);
  return raw === "dark" || raw === "system" || raw === "light" ? raw : "light";
}

export function readFontSizeMode(): FontSizeMode {
  if (typeof window === "undefined") return "md";
  const raw = window.localStorage.getItem(FONT_KEY);
  return raw === "sm" || raw === "md" || raw === "lg" ? raw : "md";
}

export function applyThemeMode(mode: ThemeMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(THEME_KEY, mode);
  const prefersDark =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
}

export function applyFontSizeMode(size: FontSizeMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(FONT_KEY, size);
  document.documentElement.dataset.fontSize = size;
}
