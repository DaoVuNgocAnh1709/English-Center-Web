import { BadRequestException } from "@nestjs/common";
import { Prisma, QuestionKind, QuestionTaskType } from "@prisma/client";

export function cleanAnswers(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Phiếu trả lời không hợp lệ.");
  const entries = Object.entries(value);
  if (entries.length > 500)
    throw new BadRequestException("Phiếu trả lời không hợp lệ.");
  const answers: Record<string, string> = {};
  for (const [key, answer] of entries) {
    const position = Number(key);
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > 500 ||
      typeof answer !== "string" ||
      answer.length > 10000
    )
      throw new BadRequestException("Phiếu trả lời không hợp lệ.");
    answers[String(position)] = answer.trim();
  }
  return answers;
}

export function manualScoresRecord(value: Prisma.JsonValue | null | undefined) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, score]) => Number.isFinite(Number(score))),
  ) as Record<string, number>;
}

export function cleanInteractionData(
  value: unknown,
): Prisma.InputJsonObject | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const item = value as Record<string, unknown>;
  const list = (candidate: unknown) =>
    Array.isArray(candidate)
      ? candidate
          .map(String)
          .map((entry) => entry.trim().slice(0, 1_000))
          .filter(Boolean)
          .slice(0, 40)
      : [];
  return {
    matchingLeft: list(item.matchingLeft),
    matchingRight: list(item.matchingRight),
    orderingItems: list(item.orderingItems),
  };
}

export function normalizeShortTextPhrase(value: string) {
  return value
    .normalize("NFC")
    .replace(/<\/?(?:u|b|strong|i|em)>/gi, "")
    .replace(/__(?![_\s])([^_\n]+?)(?<![_\s])__/g, "$1")
    .replace(/\*\*([^*]+?)\*\*/g, "$1")
    .replace(/[’‘`]/g, "'")
    .toLocaleLowerCase("vi")
    .replace(/\bcannot\b/g, "can not")
    .replace(/\bwon't\b/g, "will not")
    .replace(/\bshan't\b/g, "shall not")
    .replace(/\bcan't\b/g, "can not")
    .replace(/n't\b/g, " not")
    .replace(/\bi'm\b/g, "i am")
    .replace(/\b(you|we|they)'re\b/g, "$1 are")
    .replace(/\b(i|you|we|they)'ve\b/g, "$1 have")
    .replace(/\b(i|you|he|she|it|we|they)'ll\b/g, "$1 will")
    .replace(/\blet's\b/g, "let us")
    .replace(/\s+/g, " ")
    .replace(/\s*([,?:;])\s*/g, "$1 ")
    .replace(/[.!;]+$/g, "")
    .trim();
}

export function normalizedScoringAnswer(
  value: string,
  kind: QuestionKind,
  taskType: QuestionTaskType = QuestionTaskType.GENERAL,
) {
  const normalized = value.trim().normalize("NFC");
  if (taskType === QuestionTaskType.MATCHING) {
    try {
      const parsed = JSON.parse(normalized) as unknown;
      if (Array.isArray(parsed))
        return parsed
          .map((item) => String(item).trim().toLocaleLowerCase("vi"))
          .join("|");
      if (parsed && typeof parsed === "object")
        return Object.entries(parsed as Record<string, unknown>)
          .sort(([left], [right]) => Number(left) - Number(right))
          .map(([, item]) => String(item).trim().toLocaleLowerCase("vi"))
          .join("|");
    } catch {
      // ignore invalid JSON
    }
  }
  if (taskType === QuestionTaskType.ORDERING) {
    try {
      const parsed = JSON.parse(normalized) as unknown;
      if (Array.isArray(parsed))
        return parsed
          .map((item) => String(item).trim().toLocaleLowerCase("vi"))
          .join("|");
    } catch {
      // ignore invalid JSON
    }
  }
  if (kind === QuestionKind.SINGLE_CHOICE) {
    const letter = normalized.match(/^([A-H])(?:[.)]|\s|$)/i)?.[1];
    if (letter) return letter.toUpperCase();
  }
  if (kind === QuestionKind.TRUE_FALSE) {
    if (/^(true|t|đúng|yes|y)$/i.test(normalized)) return "TRUE";
    if (/^(false|f|sai|no|n)$/i.test(normalized)) return "FALSE";
  }
  if (kind === QuestionKind.MULTIPLE_CHOICE) {
    let values: string[] = [];
    try {
      const parsed = JSON.parse(normalized) as unknown;
      if (Array.isArray(parsed)) values = parsed.map(String);
    } catch {
      values = normalized.split(/[;,|]+/);
    }
    return values
      .map((item) => {
        const clean = item.trim();
        return (
          clean.match(/^([A-H])(?:[.)]|\s|$)/i)?.[1]?.toUpperCase() ||
          clean.toLocaleLowerCase()
        );
      })
      .filter(Boolean)
      .sort()
      .join("|");
  }
  if (kind === QuestionKind.SHORT_TEXT) {
    return normalizeShortTextPhrase(normalized);
  }
  return normalized.toLocaleLowerCase();
}

export function isScoringAnswerMatch(
  response: string,
  expectedAnswer: string,
  kind: QuestionKind,
  taskType: QuestionTaskType = QuestionTaskType.GENERAL,
): boolean {
  const normalizedResponse = normalizedScoringAnswer(response, kind, taskType);
  if (!normalizedResponse) return false;
  const normalizedExpected = normalizedScoringAnswer(
    expectedAnswer,
    kind,
    taskType,
  );
  if (normalizedResponse === normalizedExpected) return true;
  if (
    kind === QuestionKind.SHORT_TEXT &&
    taskType !== QuestionTaskType.MATCHING &&
    taskType !== QuestionTaskType.ORDERING &&
    /[|/]/.test(expectedAnswer)
  ) {
    const variants = expectedAnswer
      .split(/\s*[|/]\s*/)
      .map((variant) => normalizeShortTextPhrase(variant))
      .filter(Boolean);
    return variants.includes(normalizedResponse);
  }
  return false;
}

export function parseKeys(text: string) {
  const result = new Map<number, string>();
  if (!text.trim()) return result;
  for (const entry of text.split(/[\n;,]+/)) {
    if (!entry.trim()) continue;
    const match = entry.trim().match(/^(\d{1,3})\s*[:.-]\s*(.{1,200})$/);
    if (!match)
      throw new BadRequestException(
        `Đáp án không đúng định dạng: ${entry.trim()}`,
      );
    const index = Number(match[1]);
    if (index < 1 || result.has(index))
      throw new BadRequestException("Số câu trùng hoặc không hợp lệ.");
    result.set(index, match[2].trim());
  }
  if (result.size > 500) throw new BadRequestException("Tối đa 500 câu/đề.");
  return result;
}
