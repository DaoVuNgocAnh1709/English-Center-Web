"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isSpeechSupported, speakEnglish, stopSpeaking } from "@/lib/speech-engine";

export function SpeakButton({
  text,
  label = "Nghe đọc",
  rate = 0.9,
  compact = false,
  className = "",
}: {
  text: string;
  label?: string;
  rate?: number;
  compact?: boolean;
  className?: string;
}) {
  const [speaking, setSpeaking] = useState(false);

  if (!text.trim()) return null;

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!isSpeechSupported()) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    speakEnglish(text, {
      rate,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={speaking ? "Dừng đọc tiếng Anh" : `${label} tiếng Anh`}
      title={speaking ? "Dừng đọc" : `${label} (${rate < 0.85 ? "chậm" : "chuẩn"})`}
      className={`inline-flex items-center gap-1.5 rounded-full border-2 font-display text-xs font-extrabold transition-all active:translate-y-0.5 ${
        speaking
          ? "border-[var(--brand-sky-dark)] bg-[var(--brand-sky)] text-white"
          : "border-[var(--line)] bg-[var(--brand-sky-soft)] text-[var(--brand-sky-dark)] hover:border-[var(--brand-sky)]"
      } ${compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5"} ${className}`}
    >
      {speaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
      <span>{speaking ? "Đang đọc..." : label}</span>
    </button>
  );
}
