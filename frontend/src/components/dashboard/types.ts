export type Role = "ADMIN" | "TEACHER";
export type User = { fullName: string; email: string; role: Role | "STUDENT" };
export type Source = {
  id: string;
  fileName: string;
  pageCount: number;
  mimeType: string;
  importWarnings: unknown;
  status: "QUEUED" | "SCANNING" | "PROCESSING" | "READY" | "FAILED" | "QUARANTINED";
  progress: number;
  statusMessage: string | null;
  lastError: string | null;
  sizeBytes: number;
  _count: { exams: number };
};
export type StorageStats = { usedBytes: number; quotaBytes: number; sources: number; materials: number };
export type RecognitionLearningStats = {
  corrections: number;
  updated: number;
  deleted: number;
  sourceFiles: number;
  reviewedQuestions: number;
  totalQuestions: number;
  lastCorrectionAt: string | null;
};
export type Question = {
  position: number;
  answer: string | null;
  explanation?: string | null;
  kind: string;
  taskType: string;
  recognitionProvider: "LOCAL" | "GEMINI" | "LOCAL_FALLBACK" | "MANUAL";
  recognitionModel: string | null;
  extractionBatch: number | null;
  points: number;
  sourceLabel: string | null;
  section: string | null;
  content: string | null;
  options: unknown;
  interactionData: unknown;
  sourcePage: number | null;
  recognitionConfidence: number;
  reviewFlags: unknown;
  sourceBounds: unknown;
  reviewedAt: string | null;
};
export type Exam = {
  id: string;
  slug: string;
  title: string;
  summary?: string;
  schoolLevel: string;
  grade: number;
  durationMinutes?: number;
  status: string;
  showAnswers: boolean;
  startPage: number;
  endPage: number;
  extractedAt: string | null;
  extractionWarnings: unknown;
  extractionStatus: "QUEUED" | "PROCESSING" | "READY" | "FAILED";
  extractionProgress: number;
  extractionError: string | null;
  extractionProvider: "LOCAL" | "GEMINI" | "LOCAL_FALLBACK";
  aiModel: string | null;
  aiInputTokens: number | null;
  aiOutputTokens: number | null;
  aiFallbackReason: string | null;
  questions: Question[];
  source: { fileName: string; mimeType: string };
};
export type Material = {
  id: string;
  title: string;
  category: string;
  grade: number | null;
  status: string;
  fileName: string | null;
  driveUrl: string | null;
};
export type Application = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  area: string;
  experience: string;
  message: string | null;
  status: string;
  createdAt: string;
};
export type Lead = {
  id: string;
  parentName: string;
  studentName: string;
  studentGrade?: string | null;
  phone: string;
  interestedCourse: string;
  note?: string | null;
  status: string;
};
export type AdminLesson = {
  id: string;
  title: string;
  summary: string;
  sortOrder: number;
};
export type AdminCourse = {
  id: string;
  slug: string;
  title: string;
  ageRange: string;
  level: string;
  duration: string;
  summary: string;
  status: "DRAFT" | "REVIEW" | "PUBLISHED";
  lessons: AdminLesson[];
  _count: { enrollments: number; materials: number };
};
export type AdminUser = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: "STUDENT" | "TEACHER" | "ADMIN";
  gradeLevel: string | null;
  enrollments: {
    id: string;
    progress: number;
    course: { id: string; title: string };
  }[];
};
export type AttemptQuestion = {
  position: number;
  content: string | null;
  options: unknown;
  interactionData: unknown;
  kind: string;
  taskType: string;
  answer: string | null;
  points: number;
  sourcePage: number | null;
  section: string | null;
};
export type StaffAttempt = {
  id: string;
  userId?: string | null;
  participantName: string | null;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  answers: unknown;
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  manualScores: unknown;
  pending: number;
  teacherFeedback: string | null;
  submittedAt: string | null;
  createdAt?: string;
  updatedAt: string;
  user: { id?: string; fullName: string; email: string } | null;
  exam: { id: string; title: string; schoolLevel?: string; grade?: number; questions: AttemptQuestion[] };
};
export type StaffStudentAttempt = {
  id: string;
  examId: string;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  answers: unknown;
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  manualScores: unknown;
  pending: number;
  teacherFeedback: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  exam: {
    id: string;
    title: string;
    slug: string;
    schoolLevel: string;
    grade: number;
    questions: AttemptQuestion[];
  };
};
export type StaffStudent = {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  enrollments: {
    id: string;
    progress: number;
    status: string;
    course: { id: string; title: string; slug: string; level: string | null; ageRange: string };
  }[];
  examAttempts: StaffStudentAttempt[];
};
export const api = process.env.NEXT_PUBLIC_API_URL || "/api";
export const statusLabels: Record<string, string> = {
  DRAFT: "Bản nháp",
  REVIEW: "Chờ duyệt",
  PUBLISHED: "Đã xuất bản",
  NEW: "Mới",
  CONTACTED: "Đã liên hệ",
  ENROLLED: "Đã nhập học",
  CLOSED: "Đã đóng",
  INTERVIEW: "Phỏng vấn",
  HIRED: "Đã nhận",
  REJECTED: "Từ chối",
  SUBMITTED: "Chờ chấm",
  GRADED: "Đã chấm",
};
export const sourceStatusLabels: Record<Source["status"], string> = {
  QUEUED: "Đang chờ",
  SCANNING: "Đang quét an toàn",
  PROCESSING: "Đang nhận dạng",
  READY: "Sẵn sàng",
  FAILED: "Xử lý lỗi",
  QUARANTINED: "Đã cách ly",
};


export function objectRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function answeredCount(value: unknown) {
  return Object.values(objectRecord(value)).filter(
    (answer) => typeof answer === "string" && answer.trim(),
  ).length;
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

export function comparableAnswer(value: string, kind: string, taskType = "GENERAL") {
  const normalized = value.trim();
  if (taskType === "MATCHING" || taskType === "ORDERING") {
    try {
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed.map(String).map((item) => item.trim().toLocaleLowerCase("vi")).join("|");
      if (parsed && typeof parsed === "object")
        return Object.entries(parsed as Record<string, unknown>)
          .sort(([left], [right]) => Number(left) - Number(right))
          .map(([, item]) => String(item).trim().toLocaleLowerCase("vi"))
          .join("|");
    } catch {}
  }
  if (kind === "SINGLE_CHOICE" || kind === "TRUE_FALSE") {
    const letter = normalized.match(/^([A-H])(?:[.)]|\s|$)/i)?.[1];
    if (letter) return letter.toUpperCase();
  }
  if (kind === "MULTIPLE_CHOICE") {
    try {
      const parsed = JSON.parse(normalized);
      if (Array.isArray(parsed)) return parsed.map(String).map((item) => item.trim().toUpperCase()).sort().join("|");
    } catch {}
    return normalized.split(/[,;|]+/).map((item) => item.trim().toUpperCase()).filter(Boolean).sort().join("|");
  }
  if (kind === "TRUE_FALSE") {
    if (/^(true|t|đúng|dung|yes)$/i.test(normalized)) return "TRUE";
    if (/^(false|f|sai|no)$/i.test(normalized)) return "FALSE";
  }
  if (kind === "SHORT_TEXT") {
    return normalizeShortTextPhrase(normalized);
  }
  return normalized.toLocaleLowerCase("vi");
}

export function isAttemptAnswerCorrect(
  response: string,
  expectedAnswer: string,
  kind: string,
  taskType = "GENERAL",
) {
  const normalizedResponse = comparableAnswer(response, kind, taskType);
  if (!normalizedResponse) return false;
  if (normalizedResponse === comparableAnswer(expectedAnswer, kind, taskType))
    return true;
  if (
    kind === "SHORT_TEXT" &&
    taskType !== "MATCHING" &&
    taskType !== "ORDERING" &&
    /[\/|]/.test(expectedAnswer)
  ) {
    return expectedAnswer
      .split(/\s*[\/|]\s*/)
      .map((variant) => normalizeShortTextPhrase(variant))
      .filter(Boolean)
      .includes(normalizedResponse);
  }
  return false;
}

export function formatAttemptResponse(question: AttemptQuestion, response: string) {
  if (question.taskType === "MATCHING") {
    try {
      const parsed = JSON.parse(response) as Record<string, unknown>;
      const left = questionInteractionData(question.interactionData).matchingLeft;
      return left.map((item, index) => `${item} → ${String(parsed[String(index)] || "—")}`).join("; ");
    } catch {}
  }
  if (question.taskType === "ORDERING") {
    try {
      const parsed = JSON.parse(response);
      if (Array.isArray(parsed)) return parsed.map(String).join(" → ");
    } catch {}
  }
  return response;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}


export function questionOptions(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function questionReviewFlags(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function questionInteractionData(value: unknown) {
  const item = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const list = (candidate: unknown) => Array.isArray(candidate)
    ? candidate.filter((entry): entry is string => typeof entry === "string")
    : [];
  return {
    matchingLeft: list(item.matchingLeft),
    matchingRight: list(item.matchingRight),
    orderingItems: list(item.orderingItems),
  };
}

export function structuredAnswerLines(answer: string | null, taskType: string) {
  if (!answer) return "";
  try {
    const parsed = JSON.parse(answer);
    if (taskType === "MATCHING" && parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return Object.entries(parsed as Record<string, unknown>)
        .sort(([left], [right]) => Number(left) - Number(right))
        .map(([, item]) => String(item))
        .join("\n");
    if (taskType === "ORDERING" && Array.isArray(parsed)) return parsed.map(String).join("\n");
  } catch {}
  return answer;
}

export function serializedAnswer(taskType: string, structured: unknown, plain: unknown) {
  const lines = String(structured || "").split("\n").map((item) => item.trim()).filter(Boolean);
  if (taskType === "MATCHING" && lines.length)
    return JSON.stringify(Object.fromEntries(lines.map((item, index) => [String(index), item])));
  if (taskType === "ORDERING" && lines.length) return JSON.stringify(lines);
  return String(plain || "").trim();
}

export function reviewFlagLabel(flag: string) {
  const labels: Record<string, string> = {
    LOW_CONFIDENCE: "Độ tin cậy thấp",
    AMBIGUOUS_NUMBERING: "Đánh số chưa rõ",
    NO_OPTIONS: "Không có lựa chọn",
    POSSIBLE_VOCABULARY: "Có thể là từ vựng",
    OCR_REVIEW: "Nội dung OCR",
    LEGACY_IMPORT: "Cần nhận dạng lại",
    POSSIBLE_THEORY: "Có thể là phần lý thuyết",
    MATCHING_CONVERTED: "Đã chuyển từ nối cột",
    COMPLEX_LAYOUT: "Bố cục phức tạp",
    LEARNED_CORRECTION: "Đã áp dụng bản sửa trước",
    AI_EXTRACTED: "Gemini nhận diện",
    NEEDS_REVIEW: "Cần kiểm tra",
    TYPE_NORMALIZED: "Đã chuẩn hóa loại câu",
    CHOICES_DEDUPLICATED: "Đã bỏ lựa chọn lặp",
    INTERACTION_INCOMPLETE: "Thiếu dữ liệu kéo-thả",
    MISSING_ANSWER: "Thiếu đáp án đúng",
    MISSING_UNDERLINE: "Thiếu gạch chân (__chữ__)",
    BROKEN_OPTIONS: "Thiếu phương án A–D",
  };
  return labels[flag] || "Cần rà soát";
}

export const questionKindLabels: Record<string, string> = {
  SINGLE_CHOICE: "Chọn một đáp án",
  MULTIPLE_CHOICE: "Chọn nhiều đáp án",
  TRUE_FALSE: "Đúng / Sai",
  SHORT_TEXT: "Trả lời ngắn",
  ESSAY: "Tự luận",
};

export const questionTaskLabels: Record<string, string> = {
  GENERAL: "Câu hỏi chung",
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
};

export const questionTaskOptions = Object.entries(questionTaskLabels);

export function recognitionProviderInfo(question: Question) {
  const provider = question.recognitionProvider || "LOCAL";
  if (provider === "GEMINI") return { label: "Gemini", className: "bg-violet-50 text-violet-700", detail: question.recognitionModel || "Gemini" };
  if (provider === "LOCAL_FALLBACK") return { label: "Dự phòng nội bộ", className: "bg-amber-50 text-amber-800", detail: "Gemini không khả dụng; hệ thống đã tự chuyển sang bộ nhận diện nội bộ" };
  if (provider === "MANUAL") return { label: "Thêm thủ công", className: "bg-blue-50 text-blue-700", detail: "Giáo viên tạo thủ công" };
  return { label: "Nhận diện nội bộ", className: "bg-slate-100 text-slate-700", detail: "Bộ nhận diện không dùng AI" };
}

