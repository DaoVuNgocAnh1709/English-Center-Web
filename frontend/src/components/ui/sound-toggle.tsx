"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isSoundEnabled, playSelectPop, setSoundEnabled } from "@/lib/sound-engine";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot() {
  return isSoundEnabled();
}

function getServerSnapshot() {
  return true;
}

export function SoundToggle({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggle = () => {
    const next = !enabled;
    setSoundEnabled(next);
    listeners.forEach((cb) => cb());
    if (next) playSelectPop();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={enabled ? "Tắt hiệu ứng âm thanh" : "Bật hiệu ứng âm thanh"}
      title={enabled ? "Âm thanh đang bật — bấm để tắt" : "Âm thanh đang tắt — bấm để bật"}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border-2 font-display text-xs font-extrabold transition-all active:translate-y-0.5 ${
        compact ? "h-11 w-11 shrink-0 p-0 shadow-[0_3px_0_var(--line)]" : "h-10 px-3"
      } ${
        enabled
          ? compact
            ? "border-[var(--line)] bg-[var(--surface-card)] text-[var(--brand-blue-dark)] hover:border-[var(--brand-mango-dark)] hover:bg-[var(--brand-amber-soft)]"
            : "border-[var(--brand-mango-dark)] bg-[var(--brand-amber-soft)] text-[var(--brand-blue-dark)]"
          : "border-[var(--line)] bg-[var(--surface-card)] text-[var(--muted)]"
      } ${className}`}
    >
      {enabled ? (
        <Volume2 size={compact ? 17 : 15} className="text-[var(--brand-mango-dark)]" />
      ) : (
        <VolumeX size={compact ? 17 : 15} />
      )}
      {!compact && <span className="hidden sm:inline">{enabled ? "Âm thanh" : "Đã tắt"}</span>}
    </button>
  );
}
