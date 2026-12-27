"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { SpeakButton } from "@/components/ui/speak-button";
import { renderFormattedText, stripFormattedText } from "@/lib/formatted-text";
import {
  playCardFlip,
  playCelebrationFanfare,
  playSelectPop,
  playStepClick,
} from "@/lib/sound-engine";

export type FlashcardMistake = {
  id: string;
  examSlug: string;
  examTitle: string;
  position: number;
  taskType: string;
  content: string;
  studentAnswer: string;
  correctAnswer: string;
  explanation: string | null;
};

export function MistakeFlashcards({
  items,
  taskTypeLabels,
}: {
  items: FlashcardMistake[];
  taskTypeLabels: Record<string, string>;
}) {
  const [queue, setQueue] = useState<FlashcardMistake[]>(() => items);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);

  const totalUnique = items.length;
  const remaining = queue.filter((item) => !masteredIds.includes(item.id));
  const safeIdx = remaining.length ? index % remaining.length : 0;
  const current = remaining[safeIdx] ?? null;

  const flipCard = () => {
    playCardFlip();
    setFlipped((v) => !v);
  };

  const handleMastered = () => {
    if (!current) return;
    playSelectPop();
    const nextMastered = [...masteredIds, current.id];
    setMasteredIds(nextMastered);
    setFlipped(false);
    setIndex(0);
    if (nextMastered.length === totalUnique) {
      playCelebrationFanfare();
      if (
        typeof window !== "undefined" &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        void confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.6 },
          colors: ["#FF4B5C", "#FFB703", "#1FB5A3", "#2DA8F0", "#8B5CF6"],
        });
      }
    }
  };

  const handleReviewAgain = () => {
    if (!current) return;
    playStepClick();
    setFlipped(false);
    // Rotate card to the back of the remaining queue
    setQueue((prev) => {
      const rest = prev.filter((item) => item.id !== current.id);
      return [...rest, current];
    });
    setIndex(0);
  };

  const resetDeck = () => {
    playStepClick();
    setQueue(items);
    setMasteredIds([]);
    setIndex(0);
    setFlipped(false);
  };

  if (!current) {
    return (
      <div className="mt-5 rounded-[26px] border-2 border-[var(--brand-aqua)]/45 bg-[var(--brand-aqua-soft)]/50 p-8 text-center">
        <div className="mx-auto flex justify-center">
          <HannahFoxMascot
            mood="celebrate"
            size={128}
            trackCursor
            interactive
            ariaLabel="Bé Cáo Hannah chúc mừng hoàn thành bộ thẻ"
          />
        </div>
        <h3 className="mt-4 font-display text-2xl font-extrabold text-[var(--brand-blue-dark)]">
          Siêu đỉnh! Bạn đã thuộc hết {totalUnique} thẻ rồi!
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm font-semibold text-[var(--muted)]">
          Bé Cáo Hannah rất tự hào về bạn. Bạn có thể ôn lại thêm một vòng nữa hoặc vào kho đề chinh phục bài mới!
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={resetDeck} className="btn-mango">
            <RotateCcw size={16} /> Chơi lại bộ thẻ
          </button>
          <Link href="/luyen-de" className="btn-primary">
            Làm đề mới ngay
          </Link>
        </div>
      </div>
    );
  }

  const progressPct = totalUnique
    ? Math.round((masteredIds.length / totalUnique) * 100)
    : 0;

  return (
    <div className="mt-5">
      {/* Progress & Counter */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)]/70 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl bg-[var(--brand-grape)] px-3 py-1 font-display text-xs font-extrabold text-white">
            Thẻ {safeIdx + 1} / {remaining.length} còn lại
          </span>
          <span className="text-xs font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
            Đã thuộc {masteredIds.length}/{totalUnique}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-28 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface-card)]">
            <div
              className="h-full rounded-full bg-[var(--brand-aqua)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {masteredIds.length > 0 && (
            <button
              type="button"
              onClick={resetDeck}
              className="text-xs font-extrabold text-[var(--muted)] hover:text-[var(--brand-red)]"
            >
              Làm mới
            </button>
          )}
        </div>
      </div>

      {/* 3D Flip Card Stage */}
      <div className="perspective-1000 mx-auto max-w-2xl">
        <motion.div
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="preserve-3d relative min-h-[320px] w-full cursor-pointer"
          onClick={flipCard}
          role="button"
          tabIndex={0}
          aria-label={flipped ? "Đang xem đáp án, bấm để lật lại câu hỏi" : "Bấm để lật xem đáp án"}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              flipCard();
            }
          }}
        >
          {/* FRONT FACE — Question */}
          <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-[28px] border-2 border-[var(--brand-grape)]/45 bg-[var(--surface-card)] p-6 shadow-[0_6px_0_var(--surface-strong)] md:p-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-grape-soft)] px-3 py-1 font-display text-xs font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                  <Sparkles size={12} /> {taskTypeLabels[current.taskType] || current.taskType}
                </span>
                <span className="text-xs font-bold text-[var(--muted)]">
                  {current.examTitle} · Câu {current.position}
                </span>
              </div>

              <div className="mt-5 text-base font-bold leading-8 text-[var(--brand-blue-dark)] md:text-lg">
                {renderFormattedText(current.content)}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <SpeakButton
                  text={stripFormattedText(current.content)}
                  label="Nghe câu hỏi"
                  rate={0.88}
                />
                <span className="rounded-full bg-[var(--brand-red-soft)] px-3 py-1 text-xs font-bold text-[var(--brand-red-dark)]">
                  Lần trước chọn: {stripFormattedText(current.studentAnswer)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--line)] bg-[var(--surface)]/60 py-3 font-display text-xs font-extrabold text-[var(--muted)]">
              Chạm vào thẻ (hoặc phím Space) để lật xem đáp án đúng!
            </div>
          </div>

          {/* BACK FACE — Answer & Explanation */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-y-auto rounded-[28px] border-2 border-[var(--brand-aqua)] bg-[var(--surface-card)] p-6 shadow-[0_6px_0_var(--brand-aqua-dark)] md:p-8">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="shrink-0">
                    <HannahFoxMascot
                      mood="detective"
                      size={50}
                      trackCursor={false}
                      interactive={false}
                      ariaLabel="Bé Cáo Thám Tử Hannah"
                    />
                  </div>
                  <div>
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                      Đáp án chính xác
                    </span>
                    <p className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      {stripFormattedText(current.correctAnswer)}
                    </p>
                  </div>
                </div>
                <SpeakButton
                  text={stripFormattedText(current.correctAnswer)}
                  label="Nghe đáp án"
                  rate={0.82}
                />
              </div>

              {current.explanation ? (
                <div className="mt-4 rounded-2xl border-2 border-[var(--brand-grape)]/30 bg-[var(--brand-grape-soft)] p-4 text-xs leading-6 text-[var(--brand-blue-dark)]">
                  <strong className="flex items-center gap-1.5 font-display text-xs font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                    <Lightbulb size={14} /> Giải thích từ Bé Cáo Hannah
                  </strong>
                  <div className="mt-1 whitespace-pre-wrap font-semibold text-[var(--text)]">
                    {renderFormattedText(current.explanation)}
                  </div>
                </div>
              ) : (
                <p className="mt-4 rounded-2xl bg-[var(--surface)] p-4 text-xs font-semibold text-[var(--muted)]">
                  Ghi nhớ kỹ đáp án đúng ở trên rồi bấm nút đánh giá bên dưới nhé!
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 text-xs font-bold text-[var(--muted)]">
              <span>Chạm vào thẻ để lật lại câu hỏi</span>
              <Link
                href={`/luyen-de/${current.examSlug}`}
                onClick={(e) => e.stopPropagation()}
                className="font-display font-extrabold text-[var(--brand-red)] hover:underline"
              >
                Làm lại đề này →
              </Link>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Controls below Flashcard */}
      <div className="mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            playStepClick();
            setFlipped(false);
            setIndex((i) => (i - 1 + remaining.length) % remaining.length);
          }}
          className="btn-outline min-h-11 px-4 text-xs"
        >
          <ChevronLeft size={16} /> Thẻ trước
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleReviewAgain}
            className="btn-mango min-h-11 px-4 text-xs"
          >
            <RotateCcw size={15} /> Chưa nhớ · Ôn lại
          </button>
          <button
            type="button"
            onClick={handleMastered}
            className="btn-aqua min-h-11 px-5 text-xs"
          >
            <CheckCircle2 size={15} /> Đã nhớ rồi!
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            playStepClick();
            setFlipped(false);
            setIndex((i) => (i + 1) % remaining.length);
          }}
          className="btn-outline min-h-11 px-4 text-xs"
        >
          Thẻ sau <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
