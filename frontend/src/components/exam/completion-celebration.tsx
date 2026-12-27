"use client";

import Link from "next/link";
import { useEffect } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { ArrowLeft, BookOpenCheck, Eye, RotateCcw, Sparkles, Star } from "lucide-react";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { playCelebrationFanfare, playGentleFinish } from "@/lib/sound-engine";
import { Attempt, Exam, Result } from "./exam-types";

export function CompletionCelebration({
  exam,
  attempt,
  answers,
  result,
  teacherFeedback,
  autoSubmittedNotice,
  busy = false,
  onDetails,
  onRestart,
}: {
  exam: Exam;
  attempt: Attempt;
  answers: Record<string, string>;
  result: Result;
  teacherFeedback?: string;
  autoSubmittedNotice?: string;
  busy?: boolean;
  onDetails: () => void;
  onRestart: () => void;
}) {
  const totalEarned = result.earned + result.manualEarned;
  const totalPossible = result.possible + result.manualPossible;
  const scorePercent =
    totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 100;
  const isGreatScore = result.pending > 0 ? true : scorePercent >= 70;
  const starCount =
    result.pending > 0
      ? 2
      : scorePercent >= 85
        ? 3
        : scorePercent >= 55
          ? 2
          : 1;
  const answered = Object.values(answers).filter((value) => value.trim()).length;
  const earnedXp = Math.max(25, Math.round(scorePercent * 1.2 + answered * 3));

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (isGreatScore) {
      playCelebrationFanfare();
      if (!prefersReduced) {
        const colors = ["#FF4B5C", "#FFB703", "#1FB5A3", "#2DA8F0", "#8B5CF6"];
        void confetti({
          particleCount: 80,
          spread: 75,
          origin: { y: 0.55 },
          colors,
        });
        const t = window.setTimeout(() => {
          void confetti({
            particleCount: 45,
            angle: 60,
            spread: 55,
            origin: { x: 0.1, y: 0.65 },
            colors,
          });
          void confetti({
            particleCount: 45,
            angle: 120,
            spread: 55,
            origin: { x: 0.9, y: 0.65 },
            colors,
          });
        }, 280);
        return () => window.clearTimeout(t);
      }
    } else {
      playGentleFinish();
    }
  }, [isGreatScore]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="soft-card mx-auto mt-6 max-w-4xl overflow-hidden"
      role="status"
    >
      {/* Hero Banner with interactive Bé Cáo Hannah */}
      <div
        className={`relative px-6 py-6 text-center md:px-10 md:py-7 ${
          isGreatScore
            ? "bg-gradient-to-b from-[#FFF3CC] via-[#FFF9EC] to-[var(--surface-card)] dark:from-[#362E54] dark:via-[#262142] dark:to-[var(--surface-card)]"
            : "bg-gradient-to-b from-[#FFE8EB] via-[#FFF9EC] to-[var(--surface-card)] dark:from-[#3A2238] dark:via-[#262142] dark:to-[var(--surface-card)]"
        }`}
      >
        <div className="mx-auto flex justify-center">
          <HannahFoxMascot
            mood={isGreatScore ? "celebrate" : "encourage"}
            size={124}
            trackCursor
            interactive
            ariaLabel={
              isGreatScore
                ? "Bé Cáo Hannah ăn mừng chiến thắng"
                : "Bé Cáo Hannah cổ vũ bạn"
            }
          />
        </div>

        {/* 1-3 Animated Golden Stars */}
        <div className="mt-4 flex items-center justify-center gap-2.5" aria-label={`Đạt ${starCount} trên 3 sao`}>
          {[1, 2, 3].map((idx) => {
            const lit = idx <= starCount;
            return (
              <motion.span
                key={idx}
                initial={{ scale: 0, rotate: -25 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.12 * idx, type: "spring", stiffness: 320, damping: 16 }}
                className={`grid place-items-center rounded-2xl border-2 ${
                  idx === 2 ? "size-12 -translate-y-1" : "size-10"
                } ${
                  lit
                    ? "border-[var(--brand-mango-dark)] bg-[var(--brand-mango)] text-white shadow-[0_3px_0_var(--brand-mango-dark)]"
                    : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]/40"
                }`}
              >
                <Star size={idx === 2 ? 23 : 18} className={lit ? "fill-white" : ""} />
              </motion.span>
            );
          })}
        </div>

        <h2 className="mt-3 font-display text-2xl font-extrabold text-[var(--brand-blue-dark)] md:text-3xl">
          {result.pending > 0
            ? "Tuyệt vời! Đã nộp bài thành công!"
            : scorePercent >= 85
              ? "Xuất sắc quá đi thôi!"
              : scorePercent >= 70
                ? "Làm rất tốt luôn!"
                : "Cố lên nhé, bạn làm rất chăm chỉ!"}
        </h2>

        <p className="mt-1.5 font-display text-base font-extrabold text-[var(--brand-red)]">
          {exam.title}
        </p>
        <p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-6 text-[var(--muted)]">
          Bài làm của <strong className="text-[var(--brand-blue-dark)]">{attempt.participantName || "bạn"}</strong> đã được lưu an toàn.
          Cùng Bé Cáo Hannah xem giải thích từng câu và luyện nghe phát âm ngay nhé!
        </p>

        {/* Reward XP Pill */}
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border-2 border-[var(--brand-grape)]/40 bg-[var(--brand-grape-soft)] px-4 py-1.5 font-display text-sm font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
          <Sparkles size={15} /> +{earnedXp} XP kinh nghiệm tích lũy
        </div>
      </div>

      {/* Stat Strip */}
      <div className="grid gap-3 border-y-2 border-[var(--line)] bg-[var(--surface)]/50 p-5 sm:grid-cols-3 md:p-6">
        <ResultStat
          label="Đã trả lời"
          value={`${answered}/${exam.questions.length} câu`}
          tone="sky"
        />
        <ResultStat
          label={result.pending ? "Điểm phần tự động" : "Tổng điểm đạt được"}
          value={
            result.pending
              ? result.possible > 0
                ? `${result.earned}/${result.possible}`
                : "Chờ chấm"
              : `${totalEarned}/${totalPossible} (${scorePercent}%)`
          }
          tone="aqua"
        />
        <ResultStat
          label="Trạng thái"
          value={result.pending ? `${result.pending} câu chờ giáo viên` : "Đã chấm xong"}
          tone="mango"
        />
      </div>

      {/* Notices & Actions */}
      <div className="p-5 md:p-6">
        {autoSubmittedNotice && (
          <p className="mb-3 rounded-2xl border-2 border-[var(--brand-sky)]/30 bg-[var(--brand-sky-soft)] p-4 text-sm font-semibold leading-6 text-[var(--brand-blue-dark)]">
            <strong>Thông báo thời gian:</strong> {autoSubmittedNotice}
          </p>
        )}
        {result.pending > 0 && (
          <p className="rounded-2xl border-2 border-[var(--brand-mango)]/40 bg-[var(--brand-amber-soft)] p-4 text-sm font-semibold leading-6 text-[#7c4a00] dark:text-[var(--brand-mango)]">
            <strong>Điểm trên mới là phần tự động chấm.</strong> Có {result.pending} câu tự luận cần giáo viên chấm thêm.
          </p>
        )}
        {(result.showAnswers === false || exam.showAnswers === false) && (
          <p className="mt-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-4 text-sm font-semibold leading-6 text-[var(--brand-blue-dark)]">
            <strong>Bảo mật đáp án:</strong> Giáo viên đang tạm ẩn đáp án chi tiết trong thời gian thi. Bạn vẫn xem được các lựa chọn của mình và kết quả đúng/sai.
          </p>
        )}
        {teacherFeedback && (
          <p className="mt-3 rounded-2xl border-2 border-[var(--brand-aqua)]/40 bg-[var(--brand-aqua-soft)] p-4 text-sm font-semibold text-[var(--brand-blue-dark)]">
            <strong>Nhận xét từ giáo viên:</strong> {teacherFeedback}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <button type="button" onClick={onDetails} className="btn-primary">
            <Eye size={17} /> Xem giải thích & Nghe đọc
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onRestart}
            className="btn-aqua"
          >
            <RotateCcw size={17} /> {busy ? "Đang tạo lượt mới..." : "Làm lại đề"}
          </button>
          <Link href="/on-tap" className="btn-mango">
            <BookOpenCheck size={17} /> Sổ tay Flashcard
          </Link>
          <Link href="/luyen-de" className="btn-outline">
            <ArrowLeft size={17} /> Kho đề luyện tập
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

function ResultStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "sky" | "aqua" | "mango";
}) {
  const styles =
    tone === "aqua"
      ? "border-[var(--brand-aqua)]/35 bg-[var(--brand-aqua-soft)]"
      : tone === "mango"
        ? "border-[var(--brand-mango)]/40 bg-[var(--brand-amber-soft)]"
        : "border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)]";

  return (
    <div className={`rounded-2xl border-2 p-4 text-center ${styles}`}>
      <strong className="block font-display text-xl font-extrabold text-[var(--brand-blue-dark)]">
        {value}
      </strong>
      <span className="mt-1 block text-xs font-bold text-[var(--muted)]">{label}</span>
    </div>
  );
}
