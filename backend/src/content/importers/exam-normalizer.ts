import { QuestionKind, QuestionTaskType } from "@prisma/client";
import type { ImportedQuestion } from "./question-importer";

export type ExamQualitySummary = {
  total: number;
  readyCount: number;
  warningCount: number;
  missingAnswerCount: number;
  missingUnderlineCount: number;
  brokenOptionsCount: number;
  duplicateCount: number;
};

const LEADING_NUM_REGEX =
  /^(?:(?:Câu|Question|Q)\s*)?(\d{1,3})\s*[.):\-]\s+(?=\S)/i;

const CHOICE_PREFIX_REGEX = /^([A-H])\s*[.):\-]\s*/i;

function normalizeWhitespacePreservingLines(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Preserves fill-in-the-blank underscores (4+ underscores -> clean "_____")
 * while NEVER touching double-underscore underline markers "__word__".
 */
export function normalizeBlanksAndSpaces(value: string): string {
  return normalizeWhitespacePreservingLines(value)
    // Normalize numbered blanks like "(28) ________" or "(1)...." into "(28) _____"
    .replace(/(\(\s*\d{1,3}\s*\))\s*(?:_{3,}|\.{4,}|…{2,})/g, "$1 _____")
    // Normalize standalone long blanks (4+ underscores) to consistent 5 underscores
    .replace(/_{4,}/g, "_____")
    // Ensure a space after comma/period when stuck to word, except inside numbers/URLs/markdown
    .replace(/([a-zA-Z0-9])\.([A-Z])/g, "$1. $2");
}

function normalizeOptionItem(raw: string, index: number): string {
  const prefix = String.fromCharCode(65 + index);
  const cleaned = normalizeWhitespacePreservingLines(raw).replace(/\n+/g, " ");
  if (!cleaned) return "";
  const match = cleaned.match(CHOICE_PREFIX_REGEX);
  const body = match ? cleaned.slice(match[0].length).trim() : cleaned;
  return `${prefix}. ${body || cleaned}`;
}

function normalizeChoiceAnswer(
  rawAnswer: string | null | undefined,
  kind: QuestionKind,
  options: string[],
): string | null {
  const trimmed = String(rawAnswer ?? "").trim();
  if (!trimmed) return null;

  if (kind === QuestionKind.SINGLE_CHOICE) {
    const letterMatch = trimmed.match(/^(?:Đáp\s*án\s*[:：-]?\s*)?([A-H])(?:\s*[.):\-]|\s*$)/i);
    if (letterMatch) return letterMatch[1].toUpperCase();
    // If answer text matches one of the option bodies, map back to its letter
    const normAns = trimmed.toLowerCase();
    for (let i = 0; i < options.length; i++) {
      const optBody = options[i].replace(CHOICE_PREFIX_REGEX, "").trim().toLowerCase();
      if (optBody && optBody === normAns) {
        return String.fromCharCode(65 + i);
      }
    }
    return trimmed;
  }

  if (kind === QuestionKind.TRUE_FALSE) {
    const lower = trimmed.toLowerCase();
    if (/^(t|true|đúng|dung|a)$/i.test(lower)) return "True";
    if (/^(f|false|sai|b)$/i.test(lower)) return "False";
    return trimmed;
  }

  return trimmed;
}

function stripLeadingQuestionNumber(content: string, sourceLabel: string): string {
  const trimmed = content.trim();
  if (!trimmed) return "";
  const match = trimmed.match(LEADING_NUM_REGEX);
  if (!match) return trimmed;
  const num = match[1];
  const labelNum = sourceLabel.match(/\d{1,3}/)?.[0];
  // Only strip if the number matches sourceLabel or starts clearly as a question prefix
  if (!labelNum || labelNum === num) {
    const remainder = trimmed.slice(match[0].length).trim();
    if (remainder.length >= 2) return remainder;
  }
  return trimmed;
}

function isClozePassageSection(section: string | null): boolean {
  if (!section) return false;
  return /\(\s*\d{1,3}\s*\)\s*(?:_{2,}|\.{3,}|…+)/.test(section) ||
    /\[\s*\d{1,3}\s*\]\s*(?:_{2,}|\.{3,})/.test(section) ||
    /numbered\s+blanks?|fill\s+in\s+each\s+blank|đục\s*lỗ|chỗ\s*trống/i.test(section);
}

function semanticDedupeKey(q: ImportedQuestion): string {
  const normPrompt = (q.content || "")
    .toLowerCase()
    .replace(LEADING_NUM_REGEX, "")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/[^a-z0-9à-ỹ]+/gi, " ")
    .trim();
  const normOpts = (q.options || [])
    .map((o) =>
      o
        .toLowerCase()
        .replace(CHOICE_PREFIX_REGEX, "")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/[^a-z0-9à-ỹ]+/gi, " ")
        .trim(),
    )
    .join("|");
  return `${normPrompt.slice(0, 140)}||${normOpts.slice(0, 180)}`;
}

/**
 * Canonical post-processor & quality validator shared by Excel, Word, PDF/Gemini, and Quick-Text importers.
 * Fixes common extraction flaws (duplicate chunks, stripped blanks, noisy leading numbers,
 * missing spaces after A./B., bare cloze prompts) and attaches clear reviewFlags.
 */
export function normalizeAndValidateQuestions(
  rawQuestions: ImportedQuestion[],
  options: { deduplicate?: boolean } = { deduplicate: true },
): {
  questions: ImportedQuestion[];
  summary: ExamQualitySummary;
  warnings: string[];
} {
  const seenKeys = new Map<string, number>();
  const cleanedList: ImportedQuestion[] = [];
  let duplicateCount = 0;

  for (const raw of rawQuestions) {
    const sourceLabel = String(raw.sourceLabel ?? "").trim() || String(cleanedList.length + 1);
    const labelNumber = sourceLabel.match(/\d{1,3}/)?.[0] || String(cleanedList.length + 1);

    const normalizedSection = raw.section
      ? normalizeBlanksAndSpaces(raw.section)
      : null;

    const normalizedOptions =
      raw.kind === QuestionKind.TRUE_FALSE
        ? (Array.isArray(raw.options) && raw.options.length >= 2
            ? raw.options.map((opt) => normalizeWhitespacePreservingLines(String(opt ?? "")))
            : ["True", "False"])
        : (Array.isArray(raw.options) ? raw.options : [])
            .map((opt, idx) => normalizeOptionItem(String(opt ?? ""), idx))
            .filter(Boolean)
            .slice(0, 8);

    const kind: QuestionKind =
      raw.kind === QuestionKind.TRUE_FALSE
        ? QuestionKind.TRUE_FALSE
        : raw.kind === QuestionKind.MULTIPLE_CHOICE && normalizedOptions.length >= 2
          ? QuestionKind.MULTIPLE_CHOICE
          : normalizedOptions.length >= 2
            ? QuestionKind.SINGLE_CHOICE
            : raw.kind === QuestionKind.ESSAY
              ? QuestionKind.ESSAY
              : QuestionKind.SHORT_TEXT;

    const finalOptions =
      kind === QuestionKind.TRUE_FALSE && normalizedOptions.length < 2
        ? ["True", "False"]
        : normalizedOptions;

    let normalizedContent = normalizeBlanksAndSpaces(String(raw.content ?? ""));
    normalizedContent = stripLeadingQuestionNumber(normalizedContent, sourceLabel);

    const clozeSection = isClozePassageSection(normalizedSection);
    const isBareNumberPrompt = /^(?:(?:Câu|Question|Q)\s*)?\d{1,3}\s*[.):\-]?$/i.test(
      normalizedContent,
    );

    // If prompt is empty or just a bare number (common in Cloze passages like "Question 28: A... B..."),
    // turn it into a clear focused Vietnamese instruction pointing to the exact blank number!
    if (!normalizedContent || isBareNumberPrompt) {
      if (clozeSection || raw.taskType === QuestionTaskType.CLOZE) {
        normalizedContent =
          finalOptions.length >= 2
            ? `Chọn phương án thích hợp cho chỗ trống (${labelNumber}).`
            : `Điền từ thích hợp vào chỗ trống (${labelNumber}).`;
      } else if (raw.taskType === QuestionTaskType.PRONUNCIATION) {
        normalizedContent = "Chọn từ có phần gạch chân được phát âm khác với các từ còn lại.";
      } else if (raw.taskType === QuestionTaskType.STRESS) {
        normalizedContent = "Chọn từ có trọng âm khác với các từ còn lại.";
      } else {
        normalizedContent = `Câu ${labelNumber}`;
      }
    }

    // Infer CLOZE taskType when section has numbered blanks and taskType was left GENERAL
    let taskType = raw.taskType || QuestionTaskType.GENERAL;
    if (taskType === QuestionTaskType.GENERAL && clozeSection) {
      taskType = QuestionTaskType.CLOZE;
    }

    const answer = normalizeChoiceAnswer(raw.answer, kind, finalOptions);
    const explanation = raw.explanation
      ? normalizeWhitespacePreservingLines(String(raw.explanation)).slice(0, 4000) || null
      : null;

    const candidate: ImportedQuestion = {
      ...raw,
      sourceLabel,
      section: normalizedSection,
      content: normalizedContent.slice(0, 8000),
      options: finalOptions,
      kind,
      taskType,
      answer,
      explanation,
      points:
        typeof raw.points === "number" && Number.isFinite(raw.points) && raw.points > 0
          ? Math.min(100, raw.points)
          : 1,
      reviewFlags: Array.isArray(raw.reviewFlags) ? [...raw.reviewFlags] : [],
    };

    // Semantic deduplication across overlapping PDF chunks or repeated answer-key blocks
    if (options.deduplicate !== false) {
      const key = semanticDedupeKey(candidate);
      const existingIndex = seenKeys.get(key);
      if (existingIndex !== undefined && key.length > 14) {
        duplicateCount += 1;
        // Merge: keep whichever version has more options, an answer, an explanation, or longer section
        const existing = cleanedList[existingIndex];
        if (
          (candidate.options.length > existing.options.length) ||
          (!existing.answer && candidate.answer) ||
          (!existing.explanation && candidate.explanation) ||
          ((candidate.section?.length || 0) > (existing.section?.length || 0))
        ) {
          cleanedList[existingIndex] = {
            ...existing,
            section:
              (candidate.section?.length || 0) >= (existing.section?.length || 0)
                ? candidate.section
                : existing.section,
            options:
              candidate.options.length >= existing.options.length
                ? candidate.options
                : existing.options,
            kind:
              candidate.options.length > existing.options.length
                ? candidate.kind
                : existing.kind,
            answer: existing.answer || candidate.answer || null,
            explanation: existing.explanation || candidate.explanation || null,
          };
        }
        continue;
      }
      seenKeys.set(key, cleanedList.length);
    }

    cleanedList.push(candidate);
  }

  // Quality Validation Pass — attach crisp, actionable flags
  let missingAnswerCount = 0;
  let missingUnderlineCount = 0;
  let brokenOptionsCount = 0;
  let warningCount = 0;

  const finalQuestions = cleanedList.slice(0, 500).map((q, index) => {
    const flags = new Set(
      (q.reviewFlags || []).filter(
        (f) =>
          f !== "MISSING_ANSWER" &&
          f !== "MISSING_UNDERLINE" &&
          f !== "BROKEN_OPTIONS",
      ),
    );

    const isChoice =
      q.kind === QuestionKind.SINGLE_CHOICE ||
      q.kind === QuestionKind.MULTIPLE_CHOICE ||
      q.kind === QuestionKind.TRUE_FALSE;

    if (q.kind !== QuestionKind.ESSAY && !q.answer?.trim()) {
      flags.add("MISSING_ANSWER");
      missingAnswerCount += 1;
    }

    if (isChoice && q.options.length < 2) {
      flags.add("BROKEN_OPTIONS");
      brokenOptionsCount += 1;
    }

    const joinedForUnderline = `${q.content} ${q.options.join(" ")}`;
    if (
      q.taskType === QuestionTaskType.PRONUNCIATION &&
      !/__[^_\s][^_]*__/.test(joinedForUnderline)
    ) {
      flags.add("MISSING_UNDERLINE");
      missingUnderlineCount += 1;
    }

    const hasWarning =
      flags.has("MISSING_ANSWER") ||
      flags.has("MISSING_UNDERLINE") ||
      flags.has("BROKEN_OPTIONS") ||
      flags.has("NO_OPTIONS") ||
      flags.has("LOW_CONFIDENCE") ||
      flags.has("INTERACTION_INCOMPLETE");

    if (hasWarning) warningCount += 1;

    return {
      ...q,
      position: index + 1,
      reviewFlags: [...flags],
    };
  });

  const warnings: string[] = [];
  if (duplicateCount > 0) {
    warnings.push(`Đã tự động khử ${duplicateCount} câu bị lặp khi ghép dữ liệu.`);
  }
  if (missingAnswerCount > 0) {
    warnings.push(
      `Có ${missingAnswerCount} câu chưa có đáp án đúng — giáo viên hãy dán bảng đáp án hoặc bổ sung trước khi xuất bản.`,
    );
  }
  if (missingUnderlineCount > 0) {
    warnings.push(
      `Có ${missingUnderlineCount} câu Phát âm chưa có dấu gạch chân __chữ__ — hãy kiểm tra lại trong màn sửa nhanh.`,
    );
  }
  if (brokenOptionsCount > 0) {
    warnings.push(
      `Có ${brokenOptionsCount} câu trắc nghiệm bị thiếu lựa chọn A–D.`,
    );
  }

  return {
    questions: finalQuestions,
    summary: {
      total: finalQuestions.length,
      readyCount: finalQuestions.length - warningCount,
      warningCount,
      missingAnswerCount,
      missingUnderlineCount,
      brokenOptionsCount,
      duplicateCount,
    },
    warnings,
  };
}
