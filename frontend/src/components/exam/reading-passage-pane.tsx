"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Eraser, Highlighter } from "lucide-react";
import { renderFormattedText } from "@/lib/formatted-text";
import {
  type Question,
  choiceLetter,
  questionOptions,
  stripLeadingOptionLetter,
} from "./exam-types";

type MarkerColor = "yellow" | "aqua" | "pink";

const MARKER_STYLES: Record<MarkerColor, { label: string; dot: string; highlight: string }> = {
  yellow: {
    label: "Vàng",
    dot: "bg-[#FFD166] border-[#D98A00]",
    highlight: "bg-[#FFF0A8] dark:bg-[#FFB703]/30 text-[var(--text)] rounded-md px-1 -mx-1",
  },
  aqua: {
    label: "Xanh ngọc",
    dot: "bg-[#64DFDF] border-[#138A7C]",
    highlight: "bg-[#C7F9F1] dark:bg-[#2DD4BF]/25 text-[var(--text)] rounded-md px-1 -mx-1",
  },
  pink: {
    label: "Hồng dâu",
    dot: "bg-[#FF8FA3] border-[#D62839]",
    highlight: "bg-[#FFD9E0] dark:bg-[#FF5D6C]/28 text-[var(--text)] rounded-md px-1 -mx-1",
  },
};

const BLANK_TOKEN_REGEX =
  /((?:\(\s*\d{1,3}\s*\)|\[\s*\d{1,3}\s*\])\s*(?:_{2,}|\.{3,}|…+))/g;
const BLANK_TOKEN_TEST_REGEX =
  /(?:\(\s*\d{1,3}\s*\)|\[\s*\d{1,3}\s*\])\s*(?:_{2,}|\.{3,}|…+)/;
const BLANK_NUMBER_REGEX = /^[[(]\s*(\d{1,3})\s*[\])]/;

function splitIntoHighlightableUnits(body: string): { paragraphIdx: number; segments: string[] }[] {
  return body.split(/\n+/).map((para, paragraphIdx) => {
    const trimmedPara = para.trim();
    if (!trimmedPara) return { paragraphIdx, segments: [] };
    // Lossless split on whitespace after sentence-ending punctuation (including closing quotes/brackets).
    const parts = trimmedPara
      .split(/(?<=[.!?]["”’')\]»]*)\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      paragraphIdx,
      segments: parts.length > 0 ? parts : [trimmedPara],
    };
  });
}

function readStoredMarks(storageKey: string | null): Record<string, MarkerColor> {
  if (!storageKey || typeof window === "undefined") return {};
  try {
    const saved = window.sessionStorage.getItem(storageKey);
    return saved ? (JSON.parse(saved) as Record<string, MarkerColor>) : {};
  } catch {
    return {};
  }
}

function resolveFilledAnswerText(question: Question, rawAnswer: string): string {
  const trimmed = rawAnswer.trim();
  if (!trimmed) return "";
  const opts = questionOptions(question);
  if (opts.length > 0) {
    const letter = choiceLetter(trimmed);
    if (letter) {
      const matched = opts.find((opt) => choiceLetter(opt) === letter);
      if (matched) {
        return stripLeadingOptionLetter(matched).body;
      }
    }
  }
  return trimmed;
}

export function ReadingPassagePane({
  text,
  passageKey,
  questionCount,
  enableHighlighter = false,
  groupQuestions = [],
  activeQuestionPosition,
  answers = {},
  onSelectQuestion,
}: {
  text: string;
  passageKey?: string;
  questionCount?: number;
  enableHighlighter?: boolean;
  groupQuestions?: Question[];
  activeQuestionPosition?: number;
  answers?: Record<string, string>;
  onSelectQuestion?: (position: number) => void;
}) {
  const trimmed = text.trim();
  const isPassage =
    trimmed.length > 160 ||
    trimmed.includes("\n") ||
    /(?:\(\s*\d{1,3}\s*\)|\[\s*\d{1,3}\s*\])\s*(?:_{2,}|\.{3,}|…+)/.test(trimmed);
  const storageKey = passageKey ? `hec-highlights-${passageKey}` : null;

  const [activeColor, setActiveColor] = useState<MarkerColor | null>(null);
  const [marksByKey, setMarksByKey] = useState<Record<string, Record<string, MarkerColor>>>({});
  const activeBlankRef = useRef<HTMLButtonElement | null>(null);

  // Map blank numbers (e.g. "28", "1") -> Question inside this passage group
  const blankQuestionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of groupQuestions) {
      const labelDigits = q.sourceLabel?.match(/\d{1,3}/)?.[0];
      if (labelDigits && !map.has(labelDigits)) map.set(labelDigits, q);
      if (!map.has(String(q.position))) map.set(String(q.position), q);
    }
    // Also map 1-based offset within the group if passage uses (1), (2), (3)...
    groupQuestions.forEach((q, idx) => {
      const relKey = String(idx + 1);
      if (!map.has(relKey)) map.set(relKey, q);
    });
    return map;
  }, [groupQuestions]);

  // Auto-scroll active blank pill smoothly into view when switching Cloze questions
  useEffect(() => {
    if (!activeQuestionPosition) return;
    activeBlankRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeQuestionPosition]);

  const marks =
    storageKey && marksByKey[storageKey]
      ? marksByKey[storageKey]
      : readStoredMarks(storageKey);

  const persistMarks = (next: Record<string, MarkerColor>) => {
    const bucketKey = storageKey || "__default__";
    setMarksByKey((prev) => ({ ...prev, [bucketKey]: next }));
    if (!storageKey) return;
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore quota
    }
  };

  if (!isPassage) {
    return (
      <div className="mb-3 flex items-center gap-2.5 rounded-2xl border-2 border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] px-4 py-2.5 text-sm font-extrabold leading-6 text-[var(--brand-blue-dark)]">
        <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-[var(--brand-sky)] text-white">
          <BookOpen size={15} />
        </span>
        <span className="whitespace-pre-wrap">{renderFormattedText(trimmed)}</span>
      </div>
    );
  }

  const newline = trimmed.indexOf("\n");
  const heading = newline > 0 && newline <= 220 ? trimmed.slice(0, newline).trim() : "";
  const body = heading ? trimmed.slice(newline + 1).trim() : trimmed;
  const paragraphs = splitIntoHighlightableUnits(body);
  const hasInteractiveBlanks =
    groupQuestions.length > 0 && BLANK_TOKEN_TEST_REGEX.test(trimmed);

  const toggleSegment = (id: string) => {
    if (!activeColor) return;
    const next = { ...marks };
    if (next[id] === activeColor) {
      delete next[id];
    } else {
      next[id] = activeColor;
    }
    persistMarks(next);
  };

  const renderTextWithBlanks = (segment: string) => {
    if (!groupQuestions.length) return renderFormattedText(segment);
    const parts = segment.split(BLANK_TOKEN_REGEX);
    if (parts.length === 1) return renderFormattedText(segment);

    return parts.map((part, idx) => {
      const blankMatch = part.match(BLANK_NUMBER_REGEX);
      if (!blankMatch) {
        return <span key={idx}>{renderFormattedText(part)}</span>;
      }
      const numStr = blankMatch[1];
      const linkedQuestion = blankQuestionMap.get(numStr);
      if (!linkedQuestion) {
        return (
          <span
            key={idx}
            className="mx-0.5 inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 font-display text-xs font-extrabold text-[var(--brand-blue-dark)]"
          >
            ({numStr}) _____
          </span>
        );
      }

      const isActive = linkedQuestion.position === activeQuestionPosition;
      const rawAns = answers[linkedQuestion.position] || "";
      const filledWord = resolveFilledAnswerText(linkedQuestion, rawAns);
      const isFilled = Boolean(filledWord);

      return (
        <button
          key={idx}
          ref={isActive ? activeBlankRef : undefined}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSelectQuestion?.(linkedQuestion.position);
          }}
          title={
            isFilled
              ? `Câu ${linkedQuestion.position}: đã chọn "${filledWord}" — bấm để mở câu này`
              : `Bấm để làm chỗ trống (${numStr}) — Câu ${linkedQuestion.position}`
          }
          className={`mx-1 inline-flex items-center gap-1 rounded-xl border-2 px-2.5 py-0.5 align-baseline font-display text-[13px] font-extrabold transition-all ${
            isActive
              ? isFilled
                ? "border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua)] text-white ring-2 ring-[var(--brand-red)] ring-offset-1"
                : "border-[var(--brand-red-dark)] bg-[var(--brand-red)] text-white shadow-sm ring-2 ring-[var(--brand-mango)] ring-offset-1"
              : isFilled
                ? "border-[var(--brand-aqua)]/60 bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)] hover:border-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]"
                : "border-[var(--brand-sky)]/50 bg-[var(--brand-sky-soft)] text-[var(--brand-blue-dark)] hover:border-[var(--brand-red)]"
          }`}
        >
          <span className="opacity-85">({numStr})</span>
          <span className="max-w-[160px] truncate">
            {isFilled ? filledWord : "_____"}
          </span>
        </button>
      );
    });
  };

  const markCount = Object.keys(marks).length;

  return (
    <div className="rounded-[22px] border-2 border-[var(--line)] bg-[var(--surface-card)] p-4 shadow-[0_4px_0_var(--surface-strong)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--line)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-xl bg-[var(--brand-sky)] text-white shadow-[0_2px_0_var(--brand-sky-dark)]">
            <BookOpen size={16} />
          </span>
          <div>
            <p className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
              {hasInteractiveBlanks ? "Đoạn văn điền từ" : "Bài đọc"}
              {questionCount && questionCount > 1 ? ` · ${questionCount} câu hỏi` : ""}
            </p>
            {hasInteractiveBlanks ? (
              <p className="text-[11px] font-bold text-[var(--muted)]">
                Ô nổi đỏ là câu đang chọn — bấm trực tiếp vào ô số trong bài để chuyển câu nhanh!
              </p>
            ) : enableHighlighter && activeColor ? (
              <p className="text-[11px] font-bold text-[var(--brand-sky-dark)]">
                Chạm vào từng câu bên dưới để tô màu dạ quang
              </p>
            ) : null}
          </div>
        </div>

        {enableHighlighter && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--muted)]">
              <Highlighter size={13} /> Bút tô:
            </span>
            {(Object.keys(MARKER_STYLES) as MarkerColor[]).map((color) => {
              const selected = activeColor === color;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setActiveColor(selected ? null : color)}
                  aria-pressed={selected}
                  title={`Bút dạ quang màu ${MARKER_STYLES[color].label}`}
                  className={`inline-flex size-6 items-center justify-center rounded-full border-2 transition-transform ${
                    MARKER_STYLES[color].dot
                  } ${selected ? "scale-110 ring-2 ring-[var(--brand-blue-dark)] ring-offset-2" : "opacity-80 hover:scale-105 hover:opacity-100"}`}
                />
              );
            })}
            {markCount > 0 && (
              <button
                type="button"
                onClick={() => persistMarks({})}
                title="Xóa hết đánh dấu"
                className="inline-flex h-6 items-center gap-1 rounded-full border-2 border-[var(--line)] bg-[var(--surface)] px-2 text-[11px] font-extrabold text-[var(--muted)] hover:border-[var(--brand-red)] hover:text-[var(--brand-red)]"
              >
                <Eraser size={11} /> Xóa ({markCount})
              </button>
            )}
          </div>
        )}
      </div>

      {heading && (
        <p className="mt-3 font-display text-sm font-extrabold leading-6 text-[var(--brand-blue-dark)] sm:text-[15px]">
          {renderTextWithBlanks(heading)}
        </p>
      )}

      <div className="mt-2.5 space-y-2.5 text-[14.5px] font-medium leading-7 text-[var(--text)] sm:text-[15px]">
        {enableHighlighter
          ? paragraphs.map(({ paragraphIdx, segments }) => (
              <p key={paragraphIdx} className="leading-8">
                {segments.map((seg, segIdx) => {
                  const segId = `${paragraphIdx}-${segIdx}`;
                  const markColor = marks[segId];
                  return (
                    <span
                      key={segId}
                      onClick={() => toggleSegment(segId)}
                      className={`transition-colors ${
                        markColor ? MARKER_STYLES[markColor].highlight : ""
                      } ${
                        activeColor
                          ? "cursor-pointer hover:underline hover:decoration-dashed hover:decoration-[var(--brand-sky)] hover:underline-offset-4"
                          : ""
                      }`}
                    >
                      {renderTextWithBlanks(seg)}{" "}
                    </span>
                  );
                })}
              </p>
            ))
          : paragraphs.map(({ paragraphIdx, segments }) => (
              <p key={paragraphIdx} className="leading-8">
                {segments.map((seg, segIdx) => (
                  <span key={segIdx}>{renderTextWithBlanks(seg)} </span>
                ))}
              </p>
            ))}
      </div>
    </div>
  );
}
