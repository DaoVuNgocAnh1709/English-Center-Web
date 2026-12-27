import { enrichPronunciationOptions } from "@/lib/formatted-text";

export type Question = {
  position: number;
  sourceLabel: string | null;
  section: string | null;
  content: string | null;
  options: unknown;
  interactionData: unknown;
  sourcePage: number | null;
  kind: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_TEXT" | "ESSAY";
  taskType: string;
  points: number;
};

export type Exam = {
  id: string;
  title: string;
  summary: string;
  grade: number;
  durationMinutes: number;
  showAnswers?: boolean;
  questions: Question[];
  source?: { fileName: string; mimeType: string };
};

export type ResultDetail = {
  position: number;
  status: string;
  correctAnswer?: string;
  explanation?: string | null;
  score?: number;
};

export type Result = {
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  pending: number;
  provisional: boolean;
  showAnswers?: boolean;
  details: ResultDetail[];
};

export type Attempt = {
  attemptId: string;
  guestToken?: string;
  participantName: string | null;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  startedAt?: string;
};

export type StartResponse = Attempt & {
  answers: Record<string, string>;
  startedAt?: string;
  savedAt: string;
  remainingSeconds?: number;
  autoSubmittedExpired?: boolean;
  teacherFeedback?: string | null;
  result?: Result | null;
};

export type QuestionGroup = {
  section: string | null;
  isLongPassage: boolean;
  questions: Question[];
};

export const taskTypeLabels: Record<string, string> = {
  PRONUNCIATION: "Phát âm",
  STRESS: "Trọng âm",
  VOCABULARY: "Từ vựng",
  SYNONYM: "Từ đồng nghĩa",
  ANTONYM: "Từ trái nghĩa",
  PHRASAL_VERB: "Cụm động từ",
  GRAMMAR: "Ngữ pháp",
  GAP_FILL: "Điền chỗ trống",
  FUNCTIONAL_COMMUNICATION: "Giao tiếp",
  PASSIVE_VOICE: "Câu bị động",
  REPORTED_SPEECH: "Câu tường thuật",
  CONDITIONAL_SENTENCE: "Câu điều kiện",
  RELATIVE_CLAUSE: "Mệnh đề quan hệ",
  TAG_QUESTION: "Câu hỏi đuôi",
  WORD_FORM: "Dạng từ",
  VERB_FORM: "Dạng động từ",
  CLOZE: "Điền vào đoạn văn",
  READING_COMPREHENSION: "Đọc hiểu",
  MULTIPLE_SELECT: "Chọn nhiều",
  TRUE_FALSE: "Đúng / Sai",
  MATCHING: "Nối cặp",
  ORDERING: "Sắp xếp",
  ERROR_CORRECTION: "Tìm / sửa lỗi",
  SENTENCE_COMBINATION: "Nối câu",
  SENTENCE_REWRITE: "Viết lại câu",
  SENTENCE_BUILDING: "Xây dựng câu",
  TRANSLATION: "Dịch",
  LISTENING: "Nghe hiểu",
  DICTATION: "Nghe chép",
  WRITING: "Viết",
  OTHER: "Dạng khác",
  GENERAL: "Câu hỏi chung",
};

export function parseExamSummaryMeta(rawSummary: string | null | undefined): {
  cleanSummary: string;
  audioUrl: string | null;
  transcript: string | null;
} {
  let text = (rawSummary || "").trim();
  let audioUrl: string | null = null;
  let transcript: string | null = null;

  const audioMatch = text.match(/!?\[Audio\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/i);
  if (audioMatch) {
    audioUrl = audioMatch[1];
    text = text.replace(audioMatch[0], "").trim();
  }

  const tagTranscript = text.match(/\[TRANSCRIPT\]([\s\S]*?)(?:\[\/TRANSCRIPT\]|$)/i);
  if (tagTranscript) {
    transcript = tagTranscript[1].trim();
    text = text.replace(tagTranscript[0], "").trim();
  } else {
    const labelTranscript = text.match(/(?:^|\n)(?:Transcript|Lời thoại bài nghe)\s*:\s*([\s\S]+)$/i);
    if (labelTranscript) {
      transcript = labelTranscript[1].trim();
      text = text.slice(0, labelTranscript.index).trim();
    }
  }

  return { cleanSummary: text, audioUrl, transcript };
}

export function isSectionLongPassage(sec: string | null | undefined): boolean {
  const trimmed = sec?.trim() || "";
  if (!trimmed) return false;
  const lineCount = trimmed.match(/\n/g)?.length ?? 0;
  const blankMatches = trimmed.match(/(?:\(\s*\d{1,3}\s*\)|\[\s*\d{1,3}\s*\])\s*(?:_{2,}|\.{3,}|…+)/g);
  const hasMultipleClozeBlanks = (blankMatches?.length ?? 0) >= 2;
  return (
    hasMultipleClozeBlanks ||
    trimmed.length > 260 ||
    (trimmed.length > 180 && lineCount >= 2)
  );
}

export function groupExamQuestions(questions: Question[]): QuestionGroup[] {
  const groups: QuestionGroup[] = [];
  for (const question of questions) {
    const sec = question.section?.trim() || null;
    const prev = groups[groups.length - 1];
    if (prev && prev.section === sec) {
      prev.questions.push(question);
    } else {
      groups.push({
        section: sec,
        isLongPassage: isSectionLongPassage(sec),
        questions: [question],
      });
    }
  }
  return groups;
}

export function questionOptions(question: Question) {
  const raw = Array.isArray(question.options) ? question.options.map(String) : [];
  return enrichPronunciationOptions(raw, question.taskType);
}

export function choiceLetter(value: string) {
  return value
    .trim()
    .match(/^([A-H])(?:[.)]|\s|$)/i)?.[1]
    ?.toUpperCase();
}

export function choiceValue(option: string) {
  return choiceLetter(option) || option.trim();
}

export function stripLeadingOptionLetter(option: string): { letter: string | null; body: string } {
  const match = option.trim().match(/^([A-H])[.)]\s*([\s\S]*)$/i);
  if (match) {
    return { letter: match[1].toUpperCase(), body: match[2].trim() || option.trim() };
  }
  return { letter: choiceLetter(option) || null, body: option.trim() };
}

export function multipleAnswers(value: string) {
  if (!value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // fallback
  }
  return value
    .split(/[,;|]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function interactionRecord(question: Question) {
  return question.interactionData &&
    typeof question.interactionData === "object" &&
    !Array.isArray(question.interactionData)
    ? (question.interactionData as Record<string, unknown>)
    : {};
}

function interactionList(value: unknown) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

export function matchingData(question: Question) {
  const data = interactionRecord(question);
  return {
    left: interactionList(data.matchingLeft),
    right: interactionList(data.matchingRight),
  };
}

export function orderingItems(question: Question) {
  return interactionList(interactionRecord(question).orderingItems);
}

export function matchingAnswers(value: string) {
  if (!value.trim()) return {} as Record<string, string>;
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed).map(([key, item]) => [key, String(item)]),
      );
    }
  } catch {
    // ignore
  }
  return {} as Record<string, string>;
}

export function answerText(question: Question, answer: string) {
  const normalized = answer.trim();
  if (question.taskType === "MATCHING") {
    const assigned = matchingAnswers(answer);
    const { left } = matchingData(question);
    if (!Object.keys(assigned).length) return "Chưa trả lời";
    return left.map((item, index) => `${item} → ${assigned[String(index)] || "—"}`).join("; ");
  }
  if (question.taskType === "ORDERING") {
    try {
      const parsed = JSON.parse(answer);
      if (Array.isArray(parsed) && parsed.length) return parsed.map(String).join(" → ");
    } catch {
      // ignore
    }
    return "Chưa trả lời";
  }
  if (question.kind === "MULTIPLE_CHOICE") {
    const selected = multipleAnswers(answer);
    if (!selected.length) return "Chưa trả lời";
    return selected
      .map(
        (value) =>
          questionOptions(question).find((option) => choiceValue(option) === value) || value,
      )
      .join("; ");
  }
  const answerLetter = choiceLetter(normalized);
  return (
    questionOptions(question).find(
      (option) =>
        option.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase() ||
        (!!answerLetter && choiceLetter(option) === answerLetter),
    ) ||
    answer ||
    "Chưa trả lời"
  );
}
