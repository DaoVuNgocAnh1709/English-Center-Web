"use client";

import { useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  GripVertical,
  Sparkles,
} from "lucide-react";
import {
  cleanQuestionPrompt,
  enrichPronunciationOptions,
  renderFormattedText,
} from "@/lib/formatted-text";
import { playFlagDing, playSelectPop } from "@/lib/sound-engine";
import {
  Question,
  choiceValue,
  matchingAnswers,
  matchingData,
  multipleAnswers,
  orderingItems,
  stripLeadingOptionLetter,
  taskTypeLabels,
} from "./exam-types";

const LETTER_BADGE_PALETTES = [
  "bg-[#FFE8EB] text-[#D62839] border-[#FFB8C0]", // A - Strawberry
  "bg-[#E4F4FF] text-[#167EC0] border-[#A8DBFF]", // B - Sky
  "bg-[#FFF3CC] text-[#B86E00] border-[#FFE082]", // C - Mango
  "bg-[#F1EBFF] text-[#6B3CD9] border-[#D2C2FF]", // D - Grape
  "bg-[#E0FAF6] text-[#138A7C] border-[#99E8DC]", // E - Aqua
  "bg-[#FFEEDB] text-[#C25900] border-[#FFCCA0]", // F - Tangerine
];

export function QuestionCard({
  question,
  totalQuestions,
  sectionInstruction,
  answer,
  flagged = false,
  disabled,
  result,
  onToggleFlag,
  onChange,
  compactHeader = false,
}: {
  question: Question;
  totalQuestions?: number;
  sectionInstruction?: string | null;
  answer: string;
  flagged?: boolean;
  disabled: boolean;
  result?: { status: string; correctAnswer?: string; score?: number };
  onToggleFlag?: () => void;
  onChange: (answer: string) => void;
  compactHeader?: boolean;
}) {
  const rawOptions = Array.isArray(question.options)
    ? question.options.map(String)
    : [];
  const options = enrichPronunciationOptions(rawOptions, question.taskType);
  const promptText = cleanQuestionPrompt(
    question.content,
    question.section,
    question.taskType,
    question.position,
  );

  const handleSelectSingle = (val: string) => {
    if (disabled) return;
    playSelectPop();
    onChange(val);
  };

  const handleToggleMulti = (val: string, currentlySelected: boolean) => {
    if (disabled) return;
    playSelectPop();
    const currentList = multipleAnswers(answer);
    const next = currentlySelected
      ? currentList.filter((item) => item !== val)
      : [...currentList, val];
    onChange(JSON.stringify(next.sort()));
  };

  return (
    <article
      id={`question-${question.position}`}
      className={`soft-card scroll-mt-20 p-4 md:p-5 ${
        result?.status === "CORRECT"
          ? "!border-[var(--brand-aqua)]"
          : result?.status === "INCORRECT"
            ? "!border-[var(--brand-red)]"
            : flagged
              ? "!border-[var(--brand-mango)]"
              : ""
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b-2 border-[var(--line)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-2xl bg-[var(--brand-red)] px-3 py-1 font-display text-sm font-extrabold text-white shadow-[0_3px_0_var(--brand-red-dark)]">
            Câu {question.position}
            {totalQuestions && !compactHeader ? (
              <span className="opacity-75">/ {totalQuestions}</span>
            ) : null}
          </span>
          {question.sourceLabel &&
            question.sourceLabel !== String(question.position) && (
              <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--muted)]">
                Số {question.sourceLabel} trong đề
              </span>
            )}
          {question.taskType && question.taskType !== "GENERAL" && (
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--brand-grape)]/25 bg-[var(--brand-grape-soft)] px-2.5 py-0.5 font-display text-xs font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
              <Sparkles size={12} />
              {taskTypeLabels[question.taskType] || "Dạng khác"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onToggleFlag && !result && (
            <button
              type="button"
              onClick={() => {
                playFlagDing();
                onToggleFlag();
              }}
              aria-pressed={flagged}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border-2 px-3 py-1 font-display text-xs font-extrabold transition-all active:translate-y-0.5 ${
                flagged
                  ? "border-[var(--brand-mango-dark)] bg-[var(--brand-mango)] text-[#2d223c] shadow-[0_3px_0_var(--brand-mango-dark)]"
                  : "border-[var(--line)] bg-[var(--surface-card)] text-[var(--muted)] hover:border-[var(--brand-mango)] hover:text-[#b86e00]"
              }`}
            >
              <Flag size={13} />
              {flagged ? "Đã cắm cờ" : "Xem lại sau"}
            </button>
          )}
          <span className="rounded-full bg-[var(--brand-amber-soft)] px-2.5 py-1 font-display text-xs font-extrabold text-[#b86e00] dark:text-[var(--brand-mango)]">
            {question.points} điểm
          </span>
        </div>
      </div>

      {/* Compact inline section instruction (saves ~64px vs separate card!) */}
      {sectionInstruction && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--brand-sky)]/30 bg-[var(--brand-sky-soft)] px-3 py-2 text-xs font-extrabold leading-5 text-[var(--brand-blue-dark)]">
          <BookOpen size={14} className="mt-0.5 shrink-0 text-[var(--brand-sky-dark)]" />
          <span className="whitespace-pre-wrap">{renderFormattedText(sectionInstruction)}</span>
        </div>
      )}

      {/* Question Prompt */}
      <div className="mt-3.5 whitespace-pre-wrap text-[15.5px] font-bold leading-7 text-[var(--brand-blue-dark)] md:text-[16.5px]">
        {renderFormattedText(promptText)}
      </div>

      {question.sourcePage && (
        <p className="mt-1 text-[11px] font-bold text-[var(--muted)]">
          Trang {question.sourcePage}
        </p>
      )}

      {/* Answer Interaction Area */}
      {question.taskType === "MATCHING" &&
      matchingData(question).left.length > 1 &&
      matchingData(question).right.length > 1 ? (
        <MatchingInteraction
          question={question}
          answer={answer}
          disabled={disabled}
          onChange={(val) => {
            playSelectPop();
            onChange(val);
          }}
        />
      ) : question.taskType === "ORDERING" && orderingItems(question).length > 1 ? (
        <OrderingInteraction
          question={question}
          answer={answer}
          disabled={disabled}
          onChange={(val) => {
            playSelectPop();
            onChange(val);
          }}
        />
      ) : (question.kind === "SINGLE_CHOICE" || question.kind === "TRUE_FALSE") &&
        options.length > 0 ? (
        <div
          className={`mt-4 grid gap-3 ${
            options.some((o) => o.length > 68) ? "grid-cols-1" : "sm:grid-cols-2"
          }`}
          role="radiogroup"
          aria-label={`Đáp án câu ${question.position}`}
        >
          {options.map((option, idx) => {
            const value = choiceValue(option);
            const selected = answer === value;
            const { letter, body } = stripLeadingOptionLetter(option);
            const displayLetter = letter || String.fromCharCode(65 + idx);
            const badgePalette =
              LETTER_BADGE_PALETTES[idx % LETTER_BADGE_PALETTES.length];

            return (
              <button
                key={`${idx}-${option}`}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                data-selected={selected ? "true" : "false"}
                onClick={() => handleSelectSingle(value)}
                className="cartoon-choice group flex w-full cursor-pointer items-center gap-3 p-3.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-2xl border-2 font-display text-sm font-extrabold transition-transform group-hover:scale-105 ${
                    selected
                      ? "border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua)] text-white"
                      : badgePalette
                  }`}
                >
                  {selected ? <Check size={18} strokeWidth={3} /> : displayLetter}
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-bold leading-6 text-[var(--brand-blue-dark)]">
                  {renderFormattedText(body)}
                </span>
              </button>
            );
          })}
        </div>
      ) : question.kind === "MULTIPLE_CHOICE" && options.length > 0 ? (
        <div className="mt-4">
          <p className="mb-2.5 text-xs font-extrabold text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
            Có thể chọn nhiều đáp án đúng:
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map((option, idx) => {
              const value = choiceValue(option);
              const selected = multipleAnswers(answer).includes(value);
              const { letter, body } = stripLeadingOptionLetter(option);
              const displayLetter = letter || String.fromCharCode(65 + idx);
              const badgePalette =
                LETTER_BADGE_PALETTES[idx % LETTER_BADGE_PALETTES.length];

              return (
                <button
                  key={`${idx}-${option}`}
                  type="button"
                  role="checkbox"
                  aria-checked={selected}
                  disabled={disabled}
                  data-selected={selected ? "true" : "false"}
                  onClick={() => handleToggleMulti(value, selected)}
                  className="cartoon-choice group flex w-full cursor-pointer items-center gap-3 p-3.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-xl border-2 font-display text-sm font-extrabold ${
                      selected
                        ? "border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua)] text-white"
                        : badgePalette
                    }`}
                  >
                    {selected ? <Check size={18} strokeWidth={3} /> : displayLetter}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-bold leading-6 text-[var(--brand-blue-dark)]">
                    {renderFormattedText(body)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : question.kind === "ESSAY" ? (
        <textarea
          value={answer}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="field-control mt-6 min-h-40 p-4 text-[15px] font-semibold leading-7"
          placeholder="Nhập bài viết tự luận của bạn vào đây..."
        />
      ) : (
        <input
          value={answer}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="field-control mt-6 px-4 py-3.5 text-[15px] font-bold"
          placeholder="Gõ câu trả lời của bạn..."
        />
      )}

      {result && (
        <p
          className={`mt-5 flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold ${
            result.status === "CORRECT"
              ? "bg-[var(--brand-aqua-soft)] text-[var(--brand-aqua-dark)]"
              : result.status === "PENDING"
                ? "bg-[var(--brand-amber-soft)] text-[#b86e00]"
                : "bg-[var(--brand-red-soft)] text-[var(--brand-red-dark)]"
          }`}
        >
          <CheckCircle2 size={16} />
          {result.status === "CORRECT"
            ? "Chính xác!"
            : result.status === "MANUALLY_GRADED"
              ? `Giáo viên đã chấm: ${result.score} điểm`
              : result.status === "PENDING"
                ? "Chờ giáo viên chấm"
                : result.correctAnswer
                  ? `Chưa đúng · Đáp án đúng: ${result.correctAnswer}`
                  : "Chưa đúng"}
        </p>
      )}
    </article>
  );
}

export function MatchingInteraction({
  question,
  answer,
  disabled,
  onChange,
  compact = false,
}: {
  question: Question;
  answer: string;
  disabled: boolean;
  onChange: (answer: string) => void;
  compact?: boolean;
}) {
  const { left, right } = matchingData(question);
  const assigned = matchingAnswers(answer);
  const [selected, setSelected] = useState<string | null>(null);

  const assign = (index: number, item: string) => {
    if (disabled) return;
    const next = Object.fromEntries(
      Object.entries(assigned).filter(
        ([key, value]) => key === String(index) || value !== item,
      ),
    );
    next[String(index)] = item;
    onChange(JSON.stringify(next));
    setSelected(null);
  };

  const clear = (index: number) => {
    const next = { ...assigned };
    delete next[String(index)];
    onChange(Object.keys(next).length ? JSON.stringify(next) : "");
  };

  return (
    <div className={compact ? "mt-3" : "mt-5"}>
      <p className="text-xs font-bold leading-5 text-[var(--muted)]">
        Kéo một mảnh ghép ở dưới vào ô tương ứng, hoặc chạm mảnh ghép rồi chạm ô cần nối.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="Ngân hàng đáp án">
        {right.map((item, index) => {
          const used = Object.values(assigned).includes(item);
          return (
            <button
              key={`${index}-${item}`}
              type="button"
              draggable={!disabled}
              disabled={disabled}
              aria-pressed={selected === item}
              onDragStart={(event) => event.dataTransfer.setData("text/plain", item)}
              onClick={() => setSelected(selected === item ? null : item)}
              className={`min-h-10 rounded-2xl border-2 px-3.5 py-2 text-left text-sm font-extrabold transition-all active:translate-y-0.5 ${
                selected === item
                  ? "border-[var(--brand-grape-dark)] bg-[var(--brand-grape)] text-white shadow-[0_3px_0_var(--brand-grape-dark)]"
                  : used
                    ? "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"
                    : "border-[var(--line)] bg-[var(--surface-card)] text-[var(--brand-blue-dark)] shadow-[0_3px_0_var(--line)] hover:border-[var(--brand-sky)]"
              }`}
            >
              <span className="mr-2 font-display text-xs opacity-75">
                {String.fromCharCode(65 + index)}
              </span>
              {item}
            </button>
          );
        })}
      </div>
      <div className="mt-4 space-y-2.5">
        {left.map((item, index) => (
          <div
            key={`${index}-${item}`}
            className="grid items-stretch gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.9fr)]"
          >
            <div className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] px-3.5 py-3 text-sm font-bold leading-6 text-[var(--brand-blue-dark)]">
              {index + 1}. {item}
            </div>
            <button
              type="button"
              disabled={disabled}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const itemValue = event.dataTransfer.getData("text/plain");
                if (itemValue) assign(index, itemValue);
              }}
              onClick={() =>
                selected
                  ? assign(index, selected)
                  : assigned[String(index)] && clear(index)
              }
              className={`min-h-12 rounded-2xl border-2 border-dashed px-3.5 py-2 text-left text-sm font-bold transition-colors ${
                assigned[String(index)]
                  ? "border-[var(--brand-aqua-dark)] bg-[var(--brand-aqua-soft)] text-[var(--brand-blue-dark)]"
                  : selected
                    ? "border-[var(--brand-grape)] bg-[var(--brand-grape-soft)] text-[var(--brand-grape-dark)]"
                    : "border-[var(--line)] bg-[var(--surface-card)] text-[var(--muted)]"
              }`}
              aria-label={
                assigned[String(index)]
                  ? `Mục ${index + 1} đã nối với ${assigned[String(index)]}. Nhấn để bỏ nối.`
                  : `Chọn đáp án cho mục ${index + 1}`
              }
            >
              {assigned[String(index)] ||
                (selected ? "Chạm để thả vào đây" : "Thả hoặc chọn đáp án")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrderingInteraction({
  question,
  answer,
  disabled,
  onChange,
  compact = false,
}: {
  question: Question;
  answer: string;
  disabled: boolean;
  onChange: (answer: string) => void;
  compact?: boolean;
}) {
  const initial = orderingItems(question);
  let parsed: string[] = [];
  try {
    const value = JSON.parse(answer || "[]");
    if (Array.isArray(value)) parsed = value.map(String);
  } catch {
    // ignore
  }
  const items = parsed.length === initial.length ? parsed : initial;
  const commit = (next: string[]) => onChange(JSON.stringify(next));
  const move = (from: number, to: number) => {
    if (disabled || from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    commit(next);
  };

  return (
    <div className={compact ? "mt-3" : "mt-5"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold leading-5 text-[var(--muted)]">
          Kéo các khối hoặc bấm mũi tên lên/xuống để xếp đúng thứ tự.
        </p>
        {!answer && !disabled && (
          <button
            type="button"
            onClick={() => commit(items)}
            className="font-display text-xs font-extrabold text-[var(--brand-sky-dark)] underline underline-offset-4"
          >
            Giữ thứ tự hiện tại
          </button>
        )}
      </div>
      <ol className="mt-3 space-y-2.5">
        {items.map((item, index) => (
          <li
            key={`${index}-${item}`}
            draggable={!disabled}
            onDragStart={(event) => event.dataTransfer.setData("text/plain", String(index))}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              move(Number(event.dataTransfer.getData("text/plain")), index);
            }}
            className="flex min-h-13 items-center gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] px-3.5 py-2.5 shadow-[0_3px_0_var(--line)]"
          >
            <GripVertical
              size={18}
              className="shrink-0 text-[var(--muted)]"
              aria-hidden="true"
            />
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--brand-sky-soft)] font-display text-xs font-extrabold text-[var(--brand-sky-dark)]">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 text-sm font-bold leading-6 text-[var(--brand-blue-dark)]">
              {item}
            </span>
            {!disabled && (
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => move(index, index - 1)}
                  disabled={index === 0}
                  className="grid size-9 place-items-center rounded-xl border-2 border-[var(--line)] text-[var(--brand-blue-dark)] hover:border-[var(--brand-sky)] hover:bg-[var(--brand-sky-soft)] disabled:opacity-25"
                  aria-label={`Đưa mục ${index + 1} lên`}
                >
                  <ChevronUp size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, index + 1)}
                  disabled={index === items.length - 1}
                  className="grid size-9 place-items-center rounded-xl border-2 border-[var(--line)] text-[var(--brand-blue-dark)] hover:border-[var(--brand-sky)] hover:bg-[var(--brand-sky-soft)] disabled:opacity-25"
                  aria-label={`Đưa mục ${index + 1} xuống`}
                >
                  <ChevronDown size={17} />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!answer && (
        <p className="mt-2 text-xs font-extrabold text-[#b86e00]">
          Chưa ghi nhận câu trả lời.
        </p>
      )}
    </div>
  );
}
