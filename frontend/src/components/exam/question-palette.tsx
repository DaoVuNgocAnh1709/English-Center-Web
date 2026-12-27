"use client";

import { useState } from "react";
import { AlertTriangle, Clock3, Flag, Save, Send } from "lucide-react";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { Question } from "./exam-types";

type PaletteFilter = "all" | "unanswered" | "flagged";

function mascotEncouragement(answered: number, total: number): string {
  if (total <= 0) return "Sẵn sàng chinh phục đề này nhé!";
  const ratio = answered / total;
  if (answered === 0) return "Bắt đầu từ câu đầu tiên thôi nào!";
  if (answered === total) return "Hoàn thành hết rồi! Kiểm tra kỹ rồi nộp bài nhé!";
  if (total - answered <= 3) return `Cố lên! Chỉ còn ${total - answered} câu nữa thôi!`;
  if (ratio >= 0.75) return "Tuyệt vời! Bạn sắp về đích rồi đấy!";
  if (ratio >= 0.5) return "Đã qua nửa chặng đường rồi, tiếp tục nhé!";
  if (ratio >= 0.25) return "Làm tốt lắm! Giữ vững phong độ nha!";
  return "Đọc kỹ đề từng câu, Bé Cáo cổ vũ bạn!";
}

export function QuestionPalette({
  questions,
  answers,
  flaggedPositions,
  activePosition,
  participantName,
  remainingSeconds,
  saveState,
  busy,
  onSelectQuestion,
  onRetrySave,
  onSubmitClick,
  isModal = false,
  fullHeight = false,
  hideTimer = false,
}: {
  questions: Question[];
  answers: Record<string, string>;
  flaggedPositions: number[];
  activePosition: number;
  participantName: string | null;
  remainingSeconds: number | null;
  saveState: "idle" | "saving" | "saved" | "error";
  busy: boolean;
  onSelectQuestion: (position: number) => void;
  onRetrySave: () => void;
  onSubmitClick: () => void;
  isModal?: boolean;
  fullHeight?: boolean;
  hideTimer?: boolean;
}) {
  const [filter, setFilter] = useState<PaletteFilter>("all");

  const answered = questions.filter((q) => Boolean(answers[q.position]?.trim())).length;
  const percent = questions.length ? Math.round((answered / questions.length) * 100) : 0;

  const visibleQuestions = questions.filter((q) => {
    const isDone = Boolean(answers[q.position]?.trim());
    const isFlagged = flaggedPositions.includes(q.position);
    if (filter === "unanswered") return !isDone;
    if (filter === "flagged") return isFlagged;
    return true;
  });

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div
      className={
        isModal
          ? "flex flex-col"
          : fullHeight
            ? "soft-card flex h-full min-h-0 flex-col p-3.5"
            : "soft-card flex max-h-[calc(100vh-6.5rem)] flex-col p-4 lg:sticky lg:top-20"
      }
    >
      {/* Mascot mini interactive cheer banner */}
      {!isModal && (
        <div className="mb-2.5 flex shrink-0 items-center gap-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5">
          <div className="shrink-0">
            <HannahFoxMascot
              mood={answered === questions.length && questions.length > 0 ? "celebrate" : "idle"}
              size={44}
              trackCursor={false}
              interactive
              ariaLabel="Chạm vào Bé Cáo Hannah để nhận cổ vũ"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs font-extrabold text-[var(--brand-red)]">
              Bé Cáo Hannah
            </p>
            <p className="mt-0.5 text-[11px] font-bold leading-4 text-[var(--brand-blue-dark)]">
              {mascotEncouragement(answered, questions.length)}
            </p>
          </div>
        </div>
      )}

      {/* Header & Autosave indicator */}
      {!isModal && (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
              Bảng câu hỏi
            </h2>
            {participantName && (
              <p className="truncate text-[11px] font-bold text-[var(--muted)]">
                {participantName}
              </p>
            )}
          </div>
          {!hideTimer && (
            saveState === "error" ? (
              <button
                type="button"
                onClick={onRetrySave}
                className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand-red-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--brand-red-dark)] hover:brightness-95"
              >
                <AlertTriangle size={12} /> Thử lưu lại
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand-aqua-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                <Save size={11} />
                {saveState === "saving"
                  ? "Đang lưu..."
                  : saveState === "saved"
                    ? "Đã lưu"
                    : "Tự động lưu"}
              </span>
            )
          )}
        </div>
      )}

      {/* Countdown timer (hidden when shown in Focus Exam Topbar) */}
      {!isModal && !hideTimer && remainingSeconds !== null && (
        <div
          className={`mt-2.5 flex shrink-0 items-center justify-between rounded-2xl border-2 px-3 py-2 font-display text-xs font-extrabold tabular-nums transition-colors ${
            remainingSeconds <= 60
              ? "animate-pulse border-[var(--brand-red-dark)] bg-[var(--brand-red)] text-white"
              : remainingSeconds <= 300
                ? "border-[var(--brand-mango-dark)] bg-[var(--brand-amber-soft)] text-[#9e5d00]"
                : "border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] text-[var(--brand-blue-dark)]"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Clock3 size={15} /> Thời gian còn lại
          </span>
          <span className="text-base">{formatTimer(remainingSeconds)}</span>
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-2.5 shrink-0">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-[var(--muted)]">
          <span>
            Đã làm <strong className="text-[var(--brand-blue-dark)]">{answered}/{questions.length}</strong> câu
          </span>
          <span className="text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
            {percent}%
          </span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full border-2 border-[var(--line)] bg-[var(--surface)] p-0.5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--brand-aqua)] to-[#38d9a9] transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Quick Filter Pills */}
      <div className="mt-2.5 grid shrink-0 grid-cols-3 gap-1 rounded-2xl bg-[var(--surface)] p-1 text-[11px] font-extrabold">
        {(
          [
            { id: "all", label: `Tất cả (${questions.length})` },
            { id: "unanswered", label: `Chưa (${questions.length - answered})` },
            { id: "flagged", label: `Cờ (${flaggedPositions.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-xl py-1.5 transition-all ${
              filter === tab.id
                ? "bg-[var(--surface-card)] text-[var(--brand-blue-dark)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--brand-blue-dark)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-2 flex shrink-0 flex-wrap gap-x-3 gap-y-1 border-b-2 border-[var(--line)] pb-2 text-[11px] font-bold text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-[var(--brand-sky)]" /> Đang xem
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-[var(--brand-aqua)]" /> Đã làm
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-[var(--brand-mango)]" /> Cắm cờ
        </span>
      </div>

      {/* Lego-block Question Grid */}
      <div
        className={`mt-2.5 grid min-h-0 flex-1 content-start grid-cols-5 gap-1.5 overflow-y-auto pr-1 pb-1 sm:grid-cols-6 ${
          isModal ? "max-h-[46vh]" : ""
        }`}
      >
        {visibleQuestions.length === 0 ? (
          <p className="col-span-6 py-6 text-center text-xs font-bold text-[var(--muted)]">
            {filter === "flagged"
              ? "Chưa có câu nào được cắm cờ."
              : "Tuyệt vời! Không còn câu nào chưa làm."}
          </p>
        ) : (
          visibleQuestions.map((question) => {
            const isDone = Boolean(answers[question.position]?.trim());
            const isFlagged = flaggedPositions.includes(question.position);
            const isCurrent = activePosition === question.position;

            let toneClass =
              "border-[var(--line)] bg-[var(--surface-card)] text-[var(--muted)] shadow-[0_2px_0_var(--line)] hover:border-[var(--brand-sky)] hover:text-[var(--brand-blue-dark)]";
            if (isDone) {
              toneClass =
                "border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua)] text-white shadow-[0_2px_0_var(--brand-aqua-dark)]";
            }
            if (isFlagged && !isDone) {
              toneClass =
                "border-[var(--brand-mango-dark)] bg-[var(--brand-mango)] text-[#2d223c] shadow-[0_2px_0_var(--brand-mango-dark)]";
            }
            if (isCurrent) {
              toneClass =
                "border-[var(--brand-sky-dark)] bg-[var(--brand-sky)] text-white shadow-[0_3px_0_var(--brand-sky-dark)] ring-2 ring-[var(--brand-red)] ring-offset-1 scale-105";
            }

            return (
              <button
                type="button"
                key={question.position}
                onClick={() => onSelectQuestion(question.position)}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`Câu ${question.position}${isDone ? ", đã trả lời" : ", chưa trả lời"}${isFlagged ? ", đã cắm cờ" : ""}`}
                className={`relative grid h-10 place-items-center rounded-xl border-2 font-display text-xs font-extrabold transition-all active:translate-y-0.5 ${toneClass}`}
              >
                {question.position}
                {isFlagged && (
                  <Flag
                    size={9}
                    className="absolute right-0.5 top-0.5 fill-[#ffb703] text-[#9e5d00]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Submit button */}
      {!isModal && (
        <button
          type="button"
          disabled={busy}
          onClick={onSubmitClick}
          className="btn-primary mt-4 min-h-12 w-full shrink-0"
        >
          <Send size={16} />
          {busy ? "Đang nộp bài..." : "Kiểm tra & Nộp bài"}
        </button>
      )}
    </div>
  );
}
