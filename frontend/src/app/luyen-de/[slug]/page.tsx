"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  Flag,
  GripVertical,
  ChevronUp,
  ChevronDown,
  ListChecks,
  LogIn,
  RotateCcw,
  Save,
  UserRound,
} from "lucide-react";
import { gradeLabel } from "@/lib/content-options";
import { Modal } from "@/components/ui/modal";
import { apiFetch } from "@/lib/api-client";
import {
  cleanQuestionPrompt,
  enrichPronunciationOptions,
  renderFormattedText,
  stripFormattedText,
} from "@/lib/formatted-text";

type Question = {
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
type Exam = {
  id: string;
  title: string;
  summary: string;
  grade: number;
  durationMinutes: number;
  showAnswers?: boolean;
  questions: Question[];
  source?: { fileName: string; mimeType: string };
};
type Result = {
  earned: number;
  possible: number;
  manualEarned: number;
  manualPossible: number;
  pending: number;
  provisional: boolean;
  showAnswers?: boolean;
  details: {
    position: number;
    status: string;
    correctAnswer?: string;
    explanation?: string | null;
    score?: number;
  }[];
};
type Attempt = {
  attemptId: string;
  guestToken?: string;
  participantName: string | null;
  status: "DRAFT" | "SUBMITTED" | "GRADED";
  startedAt?: string;
};
type StartResponse = Attempt & {
  answers: Record<string, string>;
  startedAt?: string;
  savedAt: string;
  remainingSeconds?: number;
  autoSubmittedExpired?: boolean;
  teacherFeedback?: string | null;
  result?: Result | null;
};

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

function parseExamSummaryMeta(rawSummary: string | null | undefined): {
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

  return {
    cleanSummary: text,
    audioUrl,
    transcript,
  };
}

const taskTypeLabels: Record<string, string> = {
  PRONUNCIATION: "Phát âm", STRESS: "Trọng âm", VOCABULARY: "Từ vựng",
  SYNONYM: "Từ đồng nghĩa", ANTONYM: "Từ trái nghĩa", PHRASAL_VERB: "Cụm động từ",
  GRAMMAR: "Ngữ pháp", GAP_FILL: "Điền chỗ trống", FUNCTIONAL_COMMUNICATION: "Giao tiếp",
  PASSIVE_VOICE: "Câu bị động", REPORTED_SPEECH: "Câu tường thuật",
  CONDITIONAL_SENTENCE: "Câu điều kiện", RELATIVE_CLAUSE: "Mệnh đề quan hệ", TAG_QUESTION: "Câu hỏi đuôi",
  WORD_FORM: "Dạng từ", VERB_FORM: "Dạng động từ",
  CLOZE: "Điền vào đoạn văn", READING_COMPREHENSION: "Đọc hiểu",
  MULTIPLE_SELECT: "Chọn nhiều", TRUE_FALSE: "Đúng / Sai", MATCHING: "Nối cặp",
  ORDERING: "Sắp xếp", ERROR_CORRECTION: "Tìm / sửa lỗi",
  SENTENCE_COMBINATION: "Nối câu", SENTENCE_REWRITE: "Viết lại câu",
  SENTENCE_BUILDING: "Xây dựng câu", TRANSLATION: "Dịch", LISTENING: "Nghe hiểu",
  DICTATION: "Nghe chép", WRITING: "Viết", OTHER: "Dạng khác", GENERAL: "Câu hỏi chung",
};

export default function ExamPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flaggedPositions, setFlaggedPositions] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [guestName, setGuestName] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [teacherFeedback, setTeacherFeedback] = useState("");
  const [autoSubmittedNotice, setAutoSubmittedNotice] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [pendingExitUrl, setPendingExitUrl] = useState<string | null>(null);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const lastSavedJsonRef = useRef<string>("{}");
  const autoSubmittingRef = useRef<boolean>(false);
  const allowExitRef = useRef<boolean>(false);
  const startIntentRef = useRef<{ attemptId: string; fresh: boolean } | null>(null);

  const isExamActive = Boolean(exam && attempt && !result && attempt.status === "DRAFT");

  const applyStartResponse = useCallback(
    (
      data: StartResponse,
      currentExam: Exam,
      fallbackGuestToken?: string,
    ) => {
      const resolvedToken = data.guestToken || fallbackGuestToken;
      const serverAnswers = data.answers || {};
      const draftBackupKey = `brightpath-draft-answers-${data.attemptId}`;
      let mergedAnswers = serverAnswers;
      if (data.status === "DRAFT" && !data.result) {
        try {
          const rawBackup = window.localStorage.getItem(draftBackupKey);
          if (rawBackup) {
            const parsedBackup = JSON.parse(rawBackup) as Record<string, string>;
            if (parsedBackup && typeof parsedBackup === "object") {
              mergedAnswers = { ...serverAnswers, ...parsedBackup };
            }
          }
        } catch {
          // ignore invalid local backup
        }
      } else {
        window.localStorage.removeItem(draftBackupKey);
      }
      lastSavedJsonRef.current = JSON.stringify(serverAnswers);
      autoSubmittingRef.current = false;
      setAttempt({
        attemptId: data.attemptId,
        guestToken: resolvedToken,
        participantName: data.participantName,
        status: data.status,
        startedAt: data.startedAt,
      });
      setAnswers(mergedAnswers);
      setResult(data.result || null);
      setTeacherFeedback(data.teacherFeedback || "");
      if (data.autoSubmittedExpired) {
        setAutoSubmittedNotice(
          "Phiên làm bài trước đã hết thời gian quy định nên hệ thống đã tự động ghi nhận kết quả. Bạn có thể bấm “Làm lại đề” để bắt đầu lượt làm mới với đầy đủ thời gian.",
        );
      } else {
        setAutoSubmittedNotice("");
      }
      if (data.status === "DRAFT" && !data.result) {
        const remaining =
          typeof data.remainingSeconds === "number" && data.remainingSeconds > 0
            ? data.remainingSeconds
            : Math.max(1, currentExam.durationMinutes || 45) * 60;
        const now = Date.now();
        setNowMs(now);
        setDeadlineMs(now + remaining * 1000);
      } else {
        setDeadlineMs(null);
      }
      const storageKey = `brightpath-attempt-${currentExam.id}`;
      if (!authenticated && data.status === "DRAFT" && resolvedToken) {
        const payload = JSON.stringify({
          attemptId: data.attemptId,
          guestToken: resolvedToken,
          participantName: data.participantName,
        });
        window.localStorage.setItem(storageKey, payload);
        window.sessionStorage.setItem(storageKey, payload);
      } else {
        window.localStorage.removeItem(storageKey);
        window.sessionStorage.removeItem(storageKey);
      }
    },
    [authenticated],
  );

  useEffect(() => {
    apiFetch(`${api}/public-content/exams/${encodeURIComponent(params.slug)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setExam(await response.json());
      })
      .catch(() => setError("Không tìm thấy đề hoặc đề chưa được xuất bản."));
    apiFetch(`${api}/auth/session`)
      .then(async (response) => {
        if (!response.ok) return setAuthenticated(false);
        const data = (await response.json()) as { authenticated: boolean };
        setAuthenticated(!!data.authenticated);
      })
      .catch(() => setAuthenticated(false));
  }, [params.slug]);

  useEffect(() => {
    if (!exam || authenticated === null || attempt) return;
    const storageKey = `brightpath-attempt-${exam.id}`;
    const query = new URLSearchParams(window.location.search);
    const requestedAttemptId =
      query.get("attemptId")?.trim() || startIntentRef.current?.attemptId || "";
    const wantsFresh = query.get("start") === "1" || !!startIntentRef.current?.fresh;
    startIntentRef.current = { attemptId: requestedAttemptId, fresh: wantsFresh };
    if (query.has("attemptId") || query.has("start")) {
      query.delete("attemptId");
      query.delete("start");
      const cleanSearch = query.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}${window.location.hash}`,
      );
    }
    if (wantsFresh && !authenticated) {
      window.localStorage.removeItem(storageKey);
      window.sessionStorage.removeItem(storageKey);
    }
    const stored =
      window.localStorage.getItem(storageKey) ||
      window.sessionStorage.getItem(storageKey);
    let saved: { attemptId?: string; guestToken?: string } = {};
    try {
      saved = stored ? JSON.parse(stored) : {};
    } catch {
      window.localStorage.removeItem(storageKey);
      window.sessionStorage.removeItem(storageKey);
    }
    if (!authenticated && !saved.attemptId) return;
    const requestBody = authenticated
      ? requestedAttemptId
        ? { attemptId: requestedAttemptId }
        : wantsFresh
          ? { preferNew: true }
          : {}
      : saved;
    apiFetch(`${api}/public-content/exams/${exam.id}/attempts/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = (await response.json()) as StartResponse;
        startIntentRef.current = { attemptId: "", fresh: false };
        applyStartResponse(data, exam, saved.guestToken);
      })
      .catch(() => {
        window.localStorage.removeItem(storageKey);
        window.sessionStorage.removeItem(storageKey);
        if (authenticated) setError("Chưa thể khởi tạo bài làm.");
      });
  }, [applyStartResponse, attempt, authenticated, exam]);

  useEffect(() => {
    if (!isExamActive) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [isExamActive]);

  const remainingSeconds =
    isExamActive && deadlineMs !== null
      ? Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000))
      : null;

  const saveDraftNow = useCallback(
    async (keepalive = false) => {
      if (!exam || !attempt || result || attempt.status !== "DRAFT") return true;
      const serialized = JSON.stringify(answers);
      if (serialized === lastSavedJsonRef.current && saveState === "saved") {
        return true;
      }
      setSaveState("saving");
      try {
        const response = await apiFetch(
          `${api}/public-content/exams/${exam.id}/attempts/${attempt.attemptId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            keepalive,
            body: JSON.stringify({
              answers,
              guestToken: attempt.guestToken,
            }),
          },
        );
        if (response.status === 401 && authenticated) {
          allowExitRef.current = true;
          window.location.href = "/dang-nhap?reason=session_replaced";
          return false;
        }
        if (!response.ok) throw new Error();
        const body = (await response.json().catch(() => null)) as {
          remainingSeconds?: number;
        } | null;
        lastSavedJsonRef.current = serialized;
        setSaveState("saved");
        if (body && typeof body.remainingSeconds === "number") {
          const now = Date.now();
          setNowMs(now);
          setDeadlineMs(now + body.remainingSeconds * 1000);
        }
        return true;
      } catch {
        setSaveState("error");
        return false;
      }
    },
    [answers, attempt, authenticated, exam, result, saveState],
  );

  useEffect(() => {
    if (!isExamActive || !attempt) return;
    try {
      window.localStorage.setItem(
        `brightpath-draft-answers-${attempt.attemptId}`,
        JSON.stringify(answers),
      );
    } catch {
      // ignore storage quota errors
    }
    if (JSON.stringify(answers) === lastSavedJsonRef.current) return;
    const timer = window.setTimeout(() => {
      void saveDraftNow(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [answers, attempt, isExamActive, saveDraftNow]);

  useEffect(() => {
    if (!isExamActive) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowExitRef.current) return;
      if (JSON.stringify(answers) !== lastSavedJsonRef.current) {
        void saveDraftNow(true);
      }
      event.preventDefault();
      event.returnValue = "";
    };
    const onVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        JSON.stringify(answers) !== lastSavedJsonRef.current
      ) {
        void saveDraftNow(true);
      } else if (
        document.visibilityState === "visible" &&
        (JSON.stringify(answers) !== lastSavedJsonRef.current || saveState === "error")
      ) {
        void saveDraftNow(false);
      }
    };
    const onOnline = () => {
      if (JSON.stringify(answers) !== lastSavedJsonRef.current || saveState === "error") {
        void saveDraftNow(false);
      }
    };
    const onDocumentClickCapture = (event: MouseEvent) => {
      if (allowExitRef.current || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = (event.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      if (target.target === "_blank" || target.hasAttribute("download")) return;
      const href = target.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
      if (href.startsWith("/")) {
        event.preventDefault();
        event.stopPropagation();
        setPendingExitUrl(href);
      }
    };
    window.history.pushState({ examGuard: true }, "", window.location.href);
    const onPopState = () => {
      if (allowExitRef.current) return;
      window.history.pushState({ examGuard: true }, "", window.location.href);
      setPendingExitUrl("/luyen-de");
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    document.addEventListener("click", onDocumentClickCapture, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("click", onDocumentClickCapture, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [answers, isExamActive, saveDraftNow, saveState]);

  const answered = useMemo(
    () => Object.values(answers).filter((answer) => answer.trim()).length,
    [answers],
  );
  const webQuestions = !!exam?.questions.some((question) => question.content);

  const submit = useCallback(
    async (isAutoTimeout = false) => {
      if (!exam || !attempt) return;
      setBusy(true);
      setError("");
      try {
        const response = await apiFetch(
          `${api}/public-content/exams/${exam.id}/attempts/${attempt.attemptId}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answers, guestToken: attempt.guestToken }),
          },
        );
        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(
            errBody?.message || "Không thể nộp bài. Vui lòng thử lại.",
          );
        }
        const data = (await response.json()) as Result;
        allowExitRef.current = true;
        window.sessionStorage.removeItem(`brightpath-attempt-${exam.id}`);
        window.localStorage.removeItem(`brightpath-attempt-${exam.id}`);
        setResult(data);
        setDeadlineMs(null);
        if (isAutoTimeout) {
          setAutoSubmittedNotice(
            "Đã hết thời gian làm bài. Hệ thống đã tự động thu bài và ghi nhận kết quả của bạn.",
          );
        }
        setAttempt((current) =>
          current
            ? {
                ...current,
                status: data.pending ? "SUBMITTED" : "GRADED",
              }
            : current,
        );
        setReviewOpen(false);
        setPendingExitUrl(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (cause) {
        autoSubmittingRef.current = false;
        setError(cause instanceof Error ? cause.message : "Có lỗi xảy ra.");
      } finally {
        setBusy(false);
      }
    },
    [answers, attempt, exam],
  );

  useEffect(() => {
    if (
      remainingSeconds !== null &&
      remainingSeconds <= 0 &&
      isExamActive &&
      !autoSubmittingRef.current
    ) {
      autoSubmittingRef.current = true;
      void submit(true);
    }
  }, [isExamActive, remainingSeconds, submit]);

  async function beginGuest(event: React.FormEvent) {
    event.preventDefault();
    if (!exam) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(
        `${api}/public-content/exams/${exam.id}/attempts/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participantName: guestName, forceNew: true }),
        },
      );
      const data = (await response.json()) as StartResponse & {
        message?: string;
      };
      if (!response.ok)
        throw new Error(data.message || "Không thể bắt đầu bài.");
      allowExitRef.current = false;
      applyStartResponse(data, exam, data.guestToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Có lỗi xảy ra.");
    } finally {
      setBusy(false);
    }
  }

  async function restartExam() {
    if (!exam) return;
    const storageKey = `brightpath-attempt-${exam.id}`;
    window.localStorage.removeItem(storageKey);
    window.sessionStorage.removeItem(storageKey);
    setAnswers({});
    setFlaggedPositions([]);
    setResult(null);
    setTeacherFeedback("");
    setAutoSubmittedNotice("");
    setDetailOpen(false);
    setReviewOpen(false);
    setPendingExitUrl(null);
    setSaveState("idle");
    setError("");
    allowExitRef.current = false;

    if (authenticated) {
      setBusy(true);
      try {
        const response = await apiFetch(
          `${api}/public-content/exams/${exam.id}/attempts/start`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ forceNew: true }),
          },
        );
        if (!response.ok) throw new Error("Không thể khởi tạo lượt làm mới.");
        const data = (await response.json()) as StartResponse;
        applyStartResponse(data, exam);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (cause) {
        setAttempt(null);
        setError(cause instanceof Error ? cause.message : "Có lỗi xảy ra.");
      } finally {
        setBusy(false);
      }
    } else {
      setAttempt(null);
    }
  }

  function toggleFlag(position: number) {
    setFlaggedPositions((current) =>
      current.includes(position)
        ? current.filter((item) => item !== position)
        : [...current, position],
    );
  }

  function scrollToQuestion(position: number) {
    document
      .getElementById(`question-${position}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function confirmExitAndSave() {
    const targetUrl = pendingExitUrl || "/luyen-de";
    setBusy(true);
    await saveDraftNow(true);
    allowExitRef.current = true;
    setBusy(false);
    setPendingExitUrl(null);
    router.push(targetUrl);
  }

  return (
    <section className="min-h-screen bg-[#f5f7fa] py-8 md:py-10">
      <div className="container-shell">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/luyen-de" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#123d68] hover:text-[#d91f2a]">
            <ArrowLeft size={16} /> {isExamActive ? "Thoát bài làm" : "Danh sách đề"}
          </Link>
          {isExamActive && (
            <button
              type="button"
              onClick={() => void restartExam()}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#123d68]"
            >
              <RotateCcw size={13} /> {authenticated ? "Làm lại từ đầu" : "Đổi người làm / Làm mới"}
            </button>
          )}
        </div>
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700"
          >
            {error}
          </p>
        )}
        {exam && (() => {
          const summaryMeta = parseExamSummaryMeta(exam.summary);
          return (
          <>
            {!result && (
              <div className="mt-5 rounded-2xl bg-[#0b3157] p-6 text-white md:p-8">
                <div className="flex flex-wrap items-start justify-between gap-5">
                  <div className="w-full">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/60">
                      <Clock3 size={14} /> {gradeLabel(exam.grade)} ·{" "}
                      {exam.durationMinutes} phút · {exam.questions.length} câu
                    </p>
                    <h1 className="mt-3 text-2xl font-extrabold md:text-3xl">
                      {exam.title}
                    </h1>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-white/70">
                      {summaryMeta.cleanSummary ||
                        "Làm từng câu trực tiếp trên web, tự động lưu tiến độ và nộp bài để nhận kết quả ngay."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {summaryMeta.audioUrl && (
              <ListeningAudioBar src={summaryMeta.audioUrl} />
            )}

            {attempt && result && summaryMeta.transcript && result.showAnswers !== false && (
              <details className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
                <summary className="cursor-pointer text-sm font-extrabold text-[#092b4c]">
                  📝 Xem Transcript (Lời thoại bài nghe)
                </summary>
                <div className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-4 text-sm leading-7 text-slate-700 border border-indigo-100">
                  {summaryMeta.transcript}
                </div>
              </details>
            )}

            {!attempt && (
              <StartScreen
                authenticated={authenticated}
                guestName={guestName}
                setGuestName={setGuestName}
                busy={busy}
                error={error}
                onRetry={() => {
                  setError("");
                  window.location.reload();
                }}
                onSubmit={beginGuest}
                loginHref={`/dang-nhap?returnTo=${encodeURIComponent(`/luyen-de/${params.slug}`)}`}
              />
            )}

            {attempt && result && (
              <CompletionScreen
                exam={exam}
                attempt={attempt}
                answers={answers}
                result={result}
                teacherFeedback={teacherFeedback}
                autoSubmittedNotice={autoSubmittedNotice}
                busy={busy}
                onDetails={() => setDetailOpen(true)}
                onRestart={() => void restartExam()}
              />
            )}

            {attempt &&
              !result &&
              (webQuestions ? (
                <>
                  <div className="sticky top-[74px] z-30 mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#123d68]/15 bg-white/95 px-3.5 py-2.5 shadow-[0_8px_24px_rgba(9,43,76,.12)] backdrop-blur lg:hidden">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {remainingSeconds !== null && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-extrabold tabular-nums ${
                            remainingSeconds <= 60
                              ? "animate-pulse bg-red-100 text-[#d91f2a]"
                              : remainingSeconds <= 300
                                ? "bg-red-50 text-[#d91f2a]"
                                : "bg-[#eaf0f6] text-[#092b4c]"
                          }`}
                        >
                          <Clock3 size={13} />
                          {String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:
                          {String(remainingSeconds % 60).padStart(2, "0")}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#092b4c]">
                          {answered}/{exam.questions.length} câu
                        </p>
                        <p className="truncate text-[10px] font-semibold text-slate-500">
                          {saveState === "error"
                            ? "Chưa lưu"
                            : saveState === "saving"
                              ? "Đang lưu..."
                              : "Đã tự động lưu"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMobilePaletteOpen(true)}
                        className="btn-outline min-h-9 px-2.5 text-xs font-bold"
                      >
                        <ListChecks size={14} /> Bảng câu
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setReviewOpen(true)}
                        className="btn-primary min-h-9 px-3 text-xs font-bold"
                      >
                        Nộp bài
                      </button>
                    </div>
                  </div>
                  <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    setReviewOpen(true);
                  }}
                  className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_310px]"
                >
                  <div className="space-y-6">
                    {groupExamQuestions(exam.questions).map((group, groupIdx) =>
                      group.isLongPassage && group.section ? (
                        <div
                          key={`group-${groupIdx}`}
                          className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:items-start"
                        >
                          <div className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto xl:pr-1">
                            <div className="mb-2 hidden items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#123d68]/70 xl:flex">
                              <span>📖 Bài đọc song song</span>
                              <span>{group.questions.length} câu hỏi</span>
                            </div>
                            <SectionBlock text={group.section} />
                          </div>
                          <div className="space-y-4">
                            {group.questions.map((question) => (
                              <QuestionCard
                                key={question.position}
                                question={question}
                                answer={answers[question.position] || ""}
                                flagged={flaggedPositions.includes(question.position)}
                                disabled={busy || remainingSeconds === 0}
                                onToggleFlag={() => toggleFlag(question.position)}
                                onChange={(answer) =>
                                  setAnswers((current) => ({
                                    ...current,
                                    [question.position]: answer,
                                  }))
                                }
                              />
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div key={`group-${groupIdx}`} className="space-y-5">
                          {group.section && <SectionBlock text={group.section} />}
                          {group.questions.map((question) => (
                            <QuestionCard
                              key={question.position}
                              question={question}
                              answer={answers[question.position] || ""}
                              flagged={flaggedPositions.includes(question.position)}
                              disabled={busy || remainingSeconds === 0}
                              onToggleFlag={() => toggleFlag(question.position)}
                              onChange={(answer) =>
                                setAnswers((current) => ({
                                  ...current,
                                  [question.position]: answer,
                                }))
                              }
                            />
                          ))}
                        </div>
                      ),
                    )}
                  </div>
                  <aside className="soft-card flex max-h-[calc(100vh-7.5rem)] flex-col p-4 lg:sticky lg:top-24">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-extrabold text-[#092b4c]">
                          Tiến độ bài làm
                        </h2>
                        <p className="mt-1 truncate text-[11px] font-semibold text-slate-500">
                          {attempt.participantName}
                        </p>
                      </div>
                      {saveState === "error" ? (
                        <button
                          type="button"
                          onClick={() => void saveDraftNow(false)}
                          className="flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-[#d91f2a] hover:bg-red-100"
                        >
                          <AlertTriangle size={12} /> Chưa lưu · Thử lại
                        </button>
                      ) : (
                        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <Save size={12} />
                          {saveState === "saving"
                            ? "Đang lưu..."
                            : saveState === "saved"
                              ? "Đã lưu"
                              : "Tự động lưu"}
                        </span>
                      )}
                    </div>
                    {remainingSeconds !== null && (
                      <div
                        className={`mt-3 flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-extrabold tabular-nums transition-colors ${
                          remainingSeconds <= 60
                            ? "animate-pulse bg-red-100 text-[#d91f2a]"
                            : remainingSeconds <= 300
                              ? "bg-red-50 text-[#d91f2a]"
                              : "bg-[#eaf0f6] text-[#092b4c]"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Clock3 size={14} /> Thời gian còn lại
                        </span>
                        <span className="text-sm">
                          {String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:
                          {String(remainingSeconds % 60).padStart(2, "0")}
                        </span>
                      </div>
                    )}
                    <div className="mt-3 h-2 shrink-0 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#d91f2a] transition-all"
                        style={{
                          width: `${exam.questions.length ? (answered / exam.questions.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                      <span>Đã làm {answered}/{exam.questions.length} câu</span>
                      {flaggedPositions.length > 0 && (
                        <span className="text-amber-700">
                          {flaggedPositions.length} câu đánh dấu
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-3 border-y border-slate-100 py-2 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-sm bg-[#123d68]" /> Đã trả lời
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-sm bg-slate-200" /> Chưa làm
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-sm border-2 border-amber-500 bg-amber-50" /> Xem lại
                      </span>
                    </div>
                    <div className="mt-3 grid min-h-0 grid-cols-6 gap-1.5 overflow-y-auto pr-1">
                      {exam.questions.map((question) => {
                        const isDone = Boolean(answers[question.position]?.trim());
                        const isFlagged = flaggedPositions.includes(question.position);
                        return (
                          <button
                            type="button"
                            key={question.position}
                            onClick={() => scrollToQuestion(question.position)}
                            className={`relative grid h-10 place-items-center rounded-lg text-[11px] font-bold transition-colors ${
                              isDone
                                ? "bg-[#123d68] text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            } ${isFlagged ? "ring-2 ring-amber-500 ring-offset-1" : ""}`}
                            aria-label={`Câu ${question.position}${isDone ? ", đã trả lời" : ", chưa trả lời"}${isFlagged ? ", đã đánh dấu xem lại" : ""}`}
                          >
                            {question.position}
                            {isFlagged && (
                              <span
                                className="absolute right-1 top-1 size-1.5 rounded-full bg-amber-400"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      disabled={busy}
                      className="btn-primary mt-4 min-h-11 w-full shrink-0"
                    >
                      {busy ? "Đang xử lý..." : "Kiểm tra và nộp bài"}
                    </button>
                  </aside>
                </form>
                <Modal
                  open={mobilePaletteOpen}
                  onClose={() => setMobilePaletteOpen(false)}
                  size="md"
                  title={`Bảng câu hỏi (${answered}/${exam.questions.length} câu)`}
                  description="Chạm vào số câu để nhảy nhanh đến câu hỏi tương ứng."
                >
                  <div className="flex flex-wrap gap-3 border-b border-slate-100 pb-3 text-xs font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-[#123d68]" /> Đã trả lời ({answered})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm bg-slate-200" /> Chưa làm ({exam.questions.length - answered})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-sm border-2 border-amber-500 bg-amber-50" /> Xem lại ({flaggedPositions.length})
                    </span>
                  </div>
                  <div className="mt-4 grid max-h-[50vh] grid-cols-6 gap-2 overflow-y-auto pr-1">
                    {exam.questions.map((question) => {
                      const isDone = Boolean(answers[question.position]?.trim());
                      const isFlagged = flaggedPositions.includes(question.position);
                      return (
                        <button
                          type="button"
                          key={question.position}
                          onClick={() => {
                            setMobilePaletteOpen(false);
                            setTimeout(() => scrollToQuestion(question.position), 80);
                          }}
                          className={`relative grid h-11 place-items-center rounded-lg text-xs font-bold transition-colors ${
                            isDone
                              ? "bg-[#123d68] text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          } ${isFlagged ? "ring-2 ring-amber-500 ring-offset-1" : ""}`}
                        >
                          {question.position}
                          {isFlagged && (
                            <span
                              className="absolute right-1 top-1 size-1.5 rounded-full bg-amber-400"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setMobilePaletteOpen(false)}
                      className="btn-outline min-h-10 px-4 text-xs"
                    >
                      Đóng
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setMobilePaletteOpen(false);
                        setReviewOpen(true);
                      }}
                      className="btn-primary min-h-10 px-5 text-xs"
                    >
                      Kiểm tra và nộp bài
                    </button>
                  </div>
                </Modal>
                </>
              ) : (
                <PdfAnswerSheet
                  exam={exam}
                  answers={answers}
                  setAnswers={setAnswers}
                  result={result}
                  remainingSeconds={remainingSeconds}
                  saveState={saveState}
                  busy={busy}
                  onRetrySave={() => void saveDraftNow(false)}
                  onReview={() => setReviewOpen(true)}
                />
              ))}
            <SubmissionReview
              open={reviewOpen}
              exam={exam}
              answers={answers}
              flaggedPositions={flaggedPositions}
              webQuestions={webQuestions}
              busy={busy}
              onClose={() => setReviewOpen(false)}
              onConfirm={() => void submit(false)}
            />
            <ExitExamModal
              open={pendingExitUrl !== null}
              answered={answered}
              total={exam.questions.length}
              busy={busy}
              authenticated={Boolean(authenticated)}
              onStay={() => setPendingExitUrl(null)}
              onSaveAndExit={() => void confirmExitAndSave()}
              onSubmitNow={() => {
                setPendingExitUrl(null);
                setReviewOpen(true);
              }}
            />
            {attempt && result && (
              <AttemptDetailModal
                open={detailOpen}
                exam={exam}
                answers={answers}
                result={result}
                onClose={() => setDetailOpen(false)}
              />
            )}
          </>
          );
        })()}
      </div>
    </section>
  );
}

function groupExamQuestions(questions: Question[]) {
  const groups: {
    section: string | null;
    isLongPassage: boolean;
    questions: Question[];
  }[] = [];

  for (const question of questions) {
    const sec = question.section?.trim() || null;
    const prev = groups[groups.length - 1];
    if (prev && prev.section === sec) {
      prev.questions.push(question);
    } else {
      const lineCount = sec ? (sec.match(/\n/g)?.length ?? 0) : 0;
      const isLongPassage = Boolean(
        sec && (sec.length > 320 || (sec.length > 220 && lineCount >= 2)),
      );
      groups.push({
        section: sec,
        isLongPassage,
        questions: [question],
      });
    }
  }
  return groups;
}

function ListeningAudioBar({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [rate, setRate] = useState<number>(1);

  const changeRate = (nextRate: number) => {
    setRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const skip = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(el.duration || Number.MAX_SAFE_INTEGER, el.currentTime + delta));
    el.currentTime = next;
  };

  return (
    <div className="sticky top-16 z-20 mt-4 rounded-2xl border border-blue-200 bg-white/95 p-4 shadow-md backdrop-blur">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#123d68]">
            🎧 Audio bài nghe (Listening)
          </p>
          <p className="text-xs text-slate-500">
            Thanh phát cố định — hỗ trợ tua nhanh ±5 giây và chỉnh tốc độ đọc.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => skip(-5)}
              className="rounded-lg px-2 py-1 text-[#092b4c] transition hover:bg-white"
              title="Tua lùi 5 giây"
            >
              -5s
            </button>
            <button
              type="button"
              onClick={() => skip(5)}
              className="rounded-lg px-2 py-1 text-[#092b4c] transition hover:bg-white"
              title="Tua tới 5 giây"
            >
              +5s
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold">
            {[0.75, 1, 1.25].map((speed) => (
              <button
                key={speed}
                type="button"
                onClick={() => changeRate(speed)}
                className={`rounded-lg px-2 py-1 transition ${
                  rate === speed
                    ? "bg-[#123d68] text-white"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={src}
            className="h-10 w-full sm:w-72 md:w-80"
          />
        </div>
      </div>
    </div>
  );
}

function SectionBlock({ text }: { text: string }) {
  const trimmed = text.trim();
  const isPassage = trimmed.length > 160 || trimmed.includes("\n");
  if (!isPassage) {
    return (
      <div className="mb-3 whitespace-pre-wrap rounded-xl bg-[#eaf1f7] px-5 py-4 text-sm font-extrabold leading-6 text-[#123d68]">
        {renderFormattedText(trimmed)}
      </div>
    );
  }
  const newline = trimmed.indexOf("\n");
  const heading = newline > 0 && newline <= 220 ? trimmed.slice(0, newline).trim() : "";
  const body = heading ? trimmed.slice(newline + 1).trim() : trimmed;
  return (
    <div className="mb-3 rounded-xl border border-[#d6e2ee] bg-[#f4f8fb] px-5 py-4">
      {heading && (
        <p className="mb-2 text-sm font-extrabold leading-6 text-[#123d68]">
          {renderFormattedText(heading)}
        </p>
      )}
      <div className="whitespace-pre-wrap text-[15px] font-medium leading-7 text-slate-700">
        {renderFormattedText(body)}
      </div>
    </div>
  );
}

function StartScreen({
  authenticated,
  guestName,
  setGuestName,
  busy,
  error,
  onRetry,
  onSubmit,
  loginHref = "/dang-nhap",
}: {
  authenticated: boolean | null;
  guestName: string;
  setGuestName: (value: string) => void;
  busy: boolean;
  error?: string;
  onRetry?: () => void;
  onSubmit: (event: React.FormEvent) => void;
  loginHref?: string;
}) {
  return (
    <Modal
      open
      title="Ghi nhận người làm bài"
      description="Thông tin này giúp lưu đúng tiến độ và kết quả của người làm đề."
      onClose={() => {}}
      closeable={false}
      size="sm"
    >
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-[#edf3f8] text-[#123d68]">
        <UserRound size={23} />
      </div>
      {error ? (
        <div className="mt-4 text-center">
          <p className="text-sm font-semibold text-red-600">{error}</p>
          <div className="mt-4 flex justify-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-primary min-h-10 px-4 text-xs"
              >
                Thử lại
              </button>
            )}
            <Link href="/luyen-de" className="btn-outline min-h-10 px-4 text-xs">
              Về danh sách
            </Link>
          </div>
        </div>
      ) : authenticated === null || authenticated ? (
        <p className="mt-3 text-center text-sm leading-6 text-slate-500">
          {authenticated === null
            ? "Đang kiểm tra tài khoản..."
            : "Đang mở bài làm và khôi phục phần bạn đã làm trước đó..."}
        </p>
      ) : (
        <>
          <p className="mt-3 text-center text-sm leading-6 text-slate-500">
            Nhập tên nhanh để làm ngay, hoặc đăng nhập để lưu bài vào hồ sơ học
            viên.
          </p>
          <form onSubmit={onSubmit} className="mt-5">
            <label className="text-sm font-bold">
              Họ và tên
              <input
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                minLength={2}
                maxLength={80}
                required
                autoFocus
                className="field-control mt-2 p-3"
                placeholder="Ví dụ: Nguyễn Minh Anh"
              />
            </label>
            <button disabled={busy} className="btn-primary mt-4 w-full">
              {busy ? "Đang bắt đầu..." : "Bắt đầu làm bài"}
            </button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> hoặc
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <Link href={loginHref} className="btn-outline w-full">
            <LogIn size={17} /> Đăng nhập tài khoản học viên
          </Link>
        </>
      )}
    </Modal>
  );
}

function QuestionCard({
  question,
  answer,
  flagged = false,
  disabled,
  result,
  onToggleFlag,
  onChange,
}: {
  question: Question;
  answer: string;
  flagged?: boolean;
  disabled: boolean;
  result?: { status: string; correctAnswer?: string; score?: number };
  onToggleFlag?: () => void;
  onChange: (answer: string) => void;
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
  return (
    <article
      id={`question-${question.position}`}
      className={`soft-card scroll-mt-24 p-5 md:p-6 ${result?.status === "CORRECT" ? "border-emerald-300" : result?.status === "INCORRECT" ? "border-red-300" : flagged ? "border-amber-400" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#d91f2a]">
            Câu {question.position}
            {question.sourceLabel &&
            question.sourceLabel !== String(question.position)
              ? ` · số ${question.sourceLabel} trong đề`
              : ""}
          </p>
          {question.taskType && question.taskType !== "GENERAL" && (
            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              {taskTypeLabels[question.taskType] || "Dạng khác"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {onToggleFlag && !result && (
            <button
              type="button"
              onClick={onToggleFlag}
              aria-pressed={flagged}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                flagged
                  ? "border-amber-400 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-[#092b4c]"
              }`}
            >
              <Flag size={12} /> {flagged ? "Đã đánh dấu" : "Xem lại sau"}
            </button>
          )}
          <span className="text-xs font-bold text-slate-400">
            {question.points} điểm
          </span>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm font-semibold leading-7 text-[#172b3e] md:text-[15px]">
        {renderFormattedText(promptText)}
      </p>
      {question.sourcePage && (
        <p className="mt-1 text-[11px] text-slate-400">
          Trang {question.sourcePage}
        </p>
      )}
      {question.taskType === "MATCHING" && matchingData(question).left.length > 1 && matchingData(question).right.length > 1 ? (
        <MatchingInteraction
          question={question}
          answer={answer}
          disabled={disabled}
          onChange={onChange}
        />
      ) : question.taskType === "ORDERING" && orderingItems(question).length > 1 ? (
        <OrderingInteraction
          question={question}
          answer={answer}
          disabled={disabled}
          onChange={onChange}
        />
      ) : (question.kind === "SINGLE_CHOICE" || question.kind === "TRUE_FALSE") && options.length ? (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {options.map((option) => {
            const value = choiceValue(option);
            return (
              <label
                key={option}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm leading-6 transition-colors ${answer === value ? "border-[#123d68] bg-[#edf3f8]" : "border-slate-200 bg-white hover:border-slate-300"}`}
              >
                <input
                  type="radio"
                  name={`question-${question.position}`}
                  value={value}
                  checked={answer === value}
                  disabled={disabled}
                  onChange={() => onChange(value)}
                  className="mt-1 accent-[#d91f2a]"
                />
                <span>{renderFormattedText(option)}</span>
              </label>
            );
          })}
        </div>
      ) : question.kind === "MULTIPLE_CHOICE" && options.length ? (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {options.map((option) => {
            const value = choiceValue(option);
            const selected = multipleAnswers(answer).includes(value);
            return (
              <label key={option} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm leading-6 transition-colors ${selected ? "border-[#123d68] bg-[#edf3f8]" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                <input
                  type="checkbox"
                  value={value}
                  checked={selected}
                  disabled={disabled}
                  onChange={() => {
                    const next = selected
                      ? multipleAnswers(answer).filter((item) => item !== value)
                      : [...multipleAnswers(answer), value];
                    onChange(JSON.stringify(next.sort()));
                  }}
                  className="mt-1 accent-[#d91f2a]"
                />
                <span>{renderFormattedText(option)}</span>
              </label>
            );
          })}
        </div>
      ) : question.kind === "ESSAY" ? (
        <textarea
          value={answer}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="field-control mt-5 min-h-36 p-4 text-sm leading-6"
          placeholder="Nhập bài làm tự luận..."
        />
      ) : (
        <input
          value={answer}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="field-control mt-5 p-3 text-sm"
          placeholder="Nhập câu trả lời..."
        />
      )}
      {result && (
        <p
          className={`mt-4 flex items-center gap-2 text-xs font-bold ${result.status === "CORRECT" ? "text-emerald-700" : result.status === "PENDING" ? "text-amber-700" : "text-red-700"}`}
        >
          <CheckCircle2 size={15} />
          {result.status === "CORRECT"
            ? "Đúng"
            : result.status === "MANUALLY_GRADED"
              ? `Giáo viên đã chấm: ${result.score} điểm`
              : result.status === "PENDING"
                ? "Chờ giáo viên chấm"
                : result.correctAnswer
                  ? `Chưa đúng · Đáp án: ${result.correctAnswer}`
                  : "Chưa đúng"}
        </p>
      )}
    </article>
  );
}

function interactionRecord(question: Question) {
  return question.interactionData && typeof question.interactionData === "object" && !Array.isArray(question.interactionData)
    ? question.interactionData as Record<string, unknown>
    : {};
}

function interactionList(value: unknown) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function matchingData(question: Question) {
  const data = interactionRecord(question);
  return {
    left: interactionList(data.matchingLeft),
    right: interactionList(data.matchingRight),
  };
}

function orderingItems(question: Question) {
  return interactionList(interactionRecord(question).orderingItems);
}

function matchingAnswers(value: string) {
  if (!value.trim()) return {} as Record<string, string>;
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return Object.fromEntries(Object.entries(parsed).map(([key, item]) => [key, String(item)]));
  } catch {}
  return {} as Record<string, string>;
}

function MatchingInteraction({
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
      Object.entries(assigned).filter(([key, value]) => key === String(index) || value !== item),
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
    <div className={`${compact ? "mt-3" : "mt-5"}`}>
      <p className="text-xs leading-5 text-slate-500">
        Kéo một mục ở ngân hàng đáp án vào ô tương ứng, hoặc chạm đáp án rồi chạm ô cần nối.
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
              className={`min-h-10 rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#123d68] ${selected === item ? "border-[#123d68] bg-[#123d68] text-white" : used ? "border-slate-200 bg-slate-100 text-slate-500" : "border-slate-300 bg-white text-[#17324d] hover:border-[#123d68]"}`}
            >
              <span className="mr-2 text-xs opacity-70">{String.fromCharCode(65 + index)}</span>{item}
            </button>
          );
        })}
      </div>
      <div className="mt-4 space-y-2">
        {left.map((item, index) => (
          <div key={`${index}-${item}`} className="grid items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.9fr)]">
            <div className="rounded-lg bg-slate-50 px-3 py-3 text-sm font-semibold leading-6 text-[#172b3e]">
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
              onClick={() => selected ? assign(index, selected) : assigned[String(index)] && clear(index)}
              className={`min-h-12 rounded-lg border border-dashed px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#123d68] ${assigned[String(index)] ? "border-[#123d68] bg-[#edf3f8] font-semibold text-[#092b4c]" : selected ? "border-[#123d68] bg-white text-[#123d68]" : "border-slate-300 bg-white text-slate-400"}`}
              aria-label={assigned[String(index)] ? `Mục ${index + 1} đã nối với ${assigned[String(index)]}. Nhấn để bỏ nối.` : `Chọn đáp án cho mục ${index + 1}`}
            >
              {assigned[String(index)] || (selected ? "Chạm để đặt đáp án đã chọn" : "Thả hoặc chọn đáp án")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function OrderingInteraction({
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
  } catch {}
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
    <div className={`${compact ? "mt-3" : "mt-5"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs leading-5 text-slate-500">Kéo các mục hoặc dùng nút lên/xuống để tạo đúng thứ tự.</p>
        {!answer && !disabled && (
          <button type="button" onClick={() => commit(items)} className="text-xs font-bold text-[#123d68] underline underline-offset-4">
            Giữ thứ tự hiện tại
          </button>
        )}
      </div>
      <ol className="mt-3 space-y-2">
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
            className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
          >
            <GripVertical size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#edf3f8] text-xs font-extrabold text-[#123d68]">{index + 1}</span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-6 text-[#172b3e]">{item}</span>
            {!disabled && (
              <span className="flex shrink-0 gap-1">
                <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25" aria-label={`Đưa mục ${index + 1} lên`}><ChevronUp size={17} /></button>
                <button type="button" onClick={() => move(index, index + 1)} disabled={index === items.length - 1} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25" aria-label={`Đưa mục ${index + 1} xuống`}><ChevronDown size={17} /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!answer && <p className="mt-2 text-xs font-semibold text-amber-700">Chưa ghi nhận câu trả lời.</p>}
    </div>
  );
}

function CompletionScreen({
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
  const answered = Object.values(answers).filter((value) =>
    value.trim(),
  ).length;
  return (
    <div
      className="soft-card mx-auto mt-6 max-w-4xl overflow-hidden"
      role="status"
    >
      <div className="bg-gradient-to-br from-[#e9fbf4] to-white px-6 py-9 text-center md:px-10">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-200">
          <CheckCircle2 size={34} />
        </div>
        <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-700">
          Đã ghi nhận bài làm
        </p>
        <h2 className="mt-2 text-3xl font-extrabold text-[#092b4c]">
          Hoàn thành bài luyện
        </h2>
        <p className="mt-2 text-sm font-bold text-[#123d68]">{exam.title}</p>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-600">
          Bài làm của <strong>{attempt.participantName || "học viên"}</strong>{" "}
          đã được lưu thành công. Bạn có thể xem chi tiết từng câu hoặc bắt đầu
          một lượt làm mới.
        </p>
      </div>

      <div className="grid gap-3 border-y border-slate-100 p-5 sm:grid-cols-3 md:p-6">
        <ResultStat
          label="Đã trả lời"
          value={`${answered}/${exam.questions.length}`}
        />
        <ResultStat
          label={result.pending ? "Điểm tự động" : "Tổng điểm"}
          value={
            result.pending
              ? result.possible > 0
                ? `${result.earned}/${result.possible}`
                : "Chờ chấm"
              : `${totalEarned}/${totalPossible}`
          }
        />
        <ResultStat
          label="Trạng thái"
          value={
            result.pending ? `${result.pending} câu chờ chấm` : "Đã chấm xong"
          }
        />
      </div>

      <div className="p-5 md:p-6">
        {autoSubmittedNotice && (
          <p className="mb-3 rounded-xl bg-blue-50 p-4 text-sm leading-6 text-[#092b4c]">
            <strong>Thông báo thời gian:</strong> {autoSubmittedNotice}
          </p>
        )}
        {result.pending > 0 && (
          <p className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            <strong>Điểm trên mới là phần chấm tự động.</strong> Có{" "}
            {result.pending} câu chưa có đáp án hoặc cần giáo viên chấm tay, vì
            vậy chưa có điểm cuối cùng.
          </p>
        )}
        {(result.showAnswers === false || exam.showAnswers === false) && (
          <p className="mt-3 rounded-xl bg-slate-100 p-4 text-sm leading-6 text-[#092b4c]">
            <strong>Bảo mật đáp án kỳ thi:</strong> Giáo viên đang tạm ẩn đáp án
            đúng để đảm bảo công bằng cho các học viên đang làm bài. Bạn vẫn có
            thể xem lại lựa chọn và kết quả đúng/sai của từng câu; đáp án chi
            tiết sẽ tự động hiển thị khi giáo viên công bố.
          </p>
        )}
        {teacherFeedback && (
          <p className="mt-3 rounded-xl bg-[#edf3f8] p-4 text-sm text-[#123d68]">
            <strong>Nhận xét giáo viên:</strong> {teacherFeedback}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <button type="button" onClick={onDetails} className="btn-primary">
            <Eye size={17} /> Xem chi tiết bài làm
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onRestart}
            className="btn-outline"
          >
            <RotateCcw size={17} /> {busy ? "Đang tạo lượt mới..." : "Làm lại đề"}
          </button>
          <Link href="/luyen-de" className="btn-outline">
            <ArrowLeft size={17} /> Quay lại các bài luyện
          </Link>
        </div>
      </div>
    </div>
  );
}

function ResultStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#f5f7fa] p-4 text-center">
      <strong className="block text-lg text-[#092b4c]">{value}</strong>
      <span className="mt-1 block text-xs text-slate-500">{label}</span>
    </div>
  );
}

function questionOptions(question: Question) {
  const raw = Array.isArray(question.options) ? question.options.map(String) : [];
  return enrichPronunciationOptions(raw, question.taskType);
}

function choiceLetter(value: string) {
  return value
    .trim()
    .match(/^([A-H])(?:[.)]|\s|$)/i)?.[1]
    ?.toUpperCase();
}

function choiceValue(option: string) {
  return choiceLetter(option) || option.trim();
}

function multipleAnswers(value: string) {
  if (!value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {}
  return value.split(/[,;|]+/).map((item) => item.trim()).filter(Boolean);
}

function answerText(question: Question, answer: string) {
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
    } catch {}
    return "Chưa trả lời";
  }
  if (question.kind === "MULTIPLE_CHOICE") {
    const selected = multipleAnswers(answer);
    if (!selected.length) return "Chưa trả lời";
    return selected
      .map((value) => questionOptions(question).find((option) => choiceValue(option) === value) || value)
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

function AttemptDetailModal({
  open,
  exam,
  answers,
  result,
  onClose,
}: {
  open: boolean;
  exam: Exam;
  answers: Record<string, string>;
  result: Result;
  onClose: () => void;
}) {
  const answersVisible =
    result.showAnswers !== false && exam.showAnswers !== false;
  return (
    <Modal
      open={open}
      title="Chi tiết bài làm"
      description={`${exam.title} · ${exam.questions.length} câu hỏi`}
      onClose={onClose}
      size="xl"
    >
      <div className="space-y-3">
        {!answersVisible && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
            <strong>Lưu ý:</strong> Đáp án đúng của đề này đang được giáo viên
            ẩn trong thời gian thi. Hệ thống chỉ hiển thị phương án bạn đã chọn
            và kết quả chấm của từng câu.
          </div>
        )}
        {exam.questions.map((question, index) => {
          const detail = result.details.find(
            (item) => item.position === question.position,
          );
          const response = answers[question.position] || "";
          const showSection =
            !!question.section &&
            question.section !== exam.questions[index - 1]?.section;
          return (
            <div key={question.position}>
            {showSection && question.section && (
              <SectionBlock text={question.section} />
            )}
            <article
              className="rounded-xl border border-slate-200 p-4 md:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <strong className="text-sm text-[#092b4c]">
                    Câu {question.position}
                  </strong>
                  <p className="mt-2 whitespace-pre-wrap text-sm font-semibold leading-6 text-[#172b3e]">
                    {renderFormattedText(
                      cleanQuestionPrompt(
                        question.content,
                        question.section,
                        question.taskType,
                        question.position,
                      ),
                    )}
                  </p>
                  {questionOptions(question).length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {questionOptions(question).map((option) => {
                        const value = choiceValue(option);
                        const chosen = question.kind === "MULTIPLE_CHOICE"
                          ? multipleAnswers(response).includes(value)
                          : choiceValue(response) === value;
                        const correct =
                          answersVisible &&
                          Boolean(detail?.correctAnswer) &&
                          (question.kind === "MULTIPLE_CHOICE"
                            ? multipleAnswers(detail?.correctAnswer || "").includes(value)
                            : choiceValue(detail?.correctAnswer || "") === value);
                        return (
                          <div
                            key={option}
                            className={`rounded-lg border px-3 py-2 text-xs leading-5 ${chosen ? "border-[#123d68] bg-[#edf3f8] font-bold text-[#092b4c]" : correct ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500"}`}
                          >
                            {renderFormattedText(option)}
                            {chosen && (
                              <span className="ml-2 text-[11px] uppercase">
                                Bạn chọn
                              </span>
                            )}
                            {correct && (
                              <span className="ml-2 text-[11px] uppercase text-emerald-700">
                                Đáp án
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <strong>Bài làm:</strong> {stripFormattedText(answerText(question, response))}
                  </p>
                  {answersVisible && questionOptions(question).length === 0 && detail?.correctAnswer && (
                    <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                      <strong>Đáp án đúng:</strong> {stripFormattedText(detail.correctAnswer)}
                    </p>
                  )}
                  {answersVisible && detail?.explanation && (
                    <div className="mt-2.5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-xs leading-6 text-[#092b4c]">
                      <strong className="block text-[11px] font-extrabold uppercase tracking-wider text-indigo-800">
                        💡 Giải thích chi tiết
                      </strong>
                      <div className="mt-1 whitespace-pre-wrap text-slate-700">
                        {renderFormattedText(detail.explanation)}
                      </div>
                    </div>
                  )}
                </div>
                <ResultBadge detail={detail} />
              </div>
            </article>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function ResultBadge({
  detail,
}: {
  detail:
    | { status: string; correctAnswer?: string; score?: number }
    | undefined;
}) {
  if (!detail) return null;
  const styles =
    detail.status === "CORRECT" || detail.status === "MANUALLY_GRADED"
      ? "bg-emerald-50 text-emerald-700"
      : detail.status === "PENDING"
        ? "bg-amber-50 text-amber-700"
        : "bg-red-50 text-red-700";
  const label =
    detail.status === "CORRECT"
      ? "Đúng"
      : detail.status === "MANUALLY_GRADED"
        ? `${detail.score} điểm`
        : detail.status === "PENDING"
          ? "Chờ giáo viên chấm"
          : "Chưa đúng";
  return (
    <span
      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${styles}`}
    >
      {label}
    </span>
  );
}

function SubmissionReview({
  open,
  exam,
  answers,
  flaggedPositions = [],
  webQuestions,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  exam: Exam;
  answers: Record<string, string>;
  flaggedPositions?: number[];
  webQuestions: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const completed = exam.questions.filter((question) =>
    answers[question.position]?.trim(),
  );
  const missing = exam.questions.filter(
    (question) => !answers[question.position]?.trim(),
  );
  return (
    <Modal
      open={open}
      title="Rà soát trước khi nộp bài"
      description={`Bạn đã hoàn thành ${completed.length}/${exam.questions.length} câu${flaggedPositions.length ? ` · ${flaggedPositions.length} câu đang đánh dấu xem lại` : ""}.`}
      onClose={onClose}
      size="lg"
    >
      <div
        className={`rounded-xl p-4 text-sm leading-6 ${missing.length || flaggedPositions.length ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}
      >
        <strong className="flex items-center gap-2">
          <ListChecks size={18} />
          {missing.length
            ? `Còn ${missing.length} câu chưa trả lời`
            : flaggedPositions.length
              ? `Bạn có ${flaggedPositions.length} câu đang đánh dấu cần kiểm tra lại`
              : "Bạn đã trả lời đầy đủ tất cả câu hỏi"}
        </strong>
        {(missing.length > 0 || flaggedPositions.length > 0) && (
          <p className="mt-1">
            Nhấn vào bất kỳ câu nào bên dưới để quay lại kiểm tra trước khi xác
            nhận nộp bài.
          </p>
        )}
      </div>
      <div className="mt-5 space-y-2">
        {exam.questions.map((question) => {
          const done = !!answers[question.position]?.trim();
          const flagged = flaggedPositions.includes(question.position);
          const promptText = cleanQuestionPrompt(
            question.content,
            question.section,
            question.taskType,
            question.position,
          );
          const content = (
            <div className="flex min-w-0 flex-1 items-start gap-3 text-left">
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-lg text-xs font-extrabold ${done ? "bg-emerald-600 text-white" : "bg-amber-200 text-amber-900"}`}
              >
                {question.position}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="line-clamp-2 text-xs font-semibold leading-5 text-[#172b3e]">
                    {renderFormattedText(promptText)}
                  </p>
                  {flagged && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      <Flag size={10} /> Đánh dấu
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1 text-xs ${done ? "text-emerald-700" : "text-amber-700"}`}
                >
                  <strong>{done ? "Đã trả lời:" : "Chưa trả lời"}</strong>{" "}
                  {done
                    ? stripFormattedText(answerText(question, answers[question.position] || ""))
                    : ""}
                </p>
              </div>
              {webQuestions && (
                <span className="shrink-0 text-[11px] font-bold text-[#123d68]">
                  Xem câu
                </span>
              )}
            </div>
          );
          const className = `flex w-full items-start rounded-xl border p-3 ${done ? "border-emerald-200 bg-emerald-50/50" : "border-amber-300 bg-amber-50"}`;
          return webQuestions ? (
            <button
              type="button"
              key={question.position}
              className={className}
              onClick={() => {
                onClose();
                window.setTimeout(() => {
                  document
                    .getElementById(`question-${question.position}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 50);
              }}
            >
              {content}
            </button>
          ) : (
            <div key={question.position} className={className}>
              {content}
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="btn-outline">
          {missing.length ? "Quay lại làm tiếp" : "Kiểm tra lại"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="btn-primary"
        >
          {busy
            ? "Đang nộp bài..."
            : `Hoàn thành và nộp bài (${completed.length}/${exam.questions.length})`}
        </button>
      </div>
    </Modal>
  );
}

function ExitExamModal({
  open,
  answered,
  total,
  busy,
  authenticated = false,
  onStay,
  onSaveAndExit,
  onSubmitNow,
}: {
  open: boolean;
  answered: number;
  total: number;
  busy: boolean;
  authenticated?: boolean;
  onStay: () => void;
  onSaveAndExit: () => void;
  onSubmitNow: () => void;
}) {
  return (
    <Modal
      open={open}
      title="Bạn đang trong thời gian làm bài"
      description={`Tiến độ hiện tại: đã trả lời ${answered}/${total} câu hỏi.`}
      onClose={onStay}
      size="sm"
    >
      <div className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        <p>
          Nếu bạn rời trang lúc này, đồng hồ làm bài vẫn tiếp tục tính giờ theo
          quy định. Bạn muốn tiếp tục hoàn thành bài thi hay lưu nháp để quay lại
          sau?
        </p>
        <p className="mt-2 border-t border-amber-200/60 pt-2 text-xs font-medium text-amber-800">
          {authenticated
            ? "✓ Bài làm của bạn được lưu an toàn vào tài khoản Bright Path."
            : "✓ Bài làm tạm thời được lưu trên trình duyệt của máy này. Bạn có thể mở lại đề để làm tiếp trong thời gian quy định."}
        </p>
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        <button type="button" onClick={onStay} className="btn-primary w-full">
          Tiếp tục làm bài
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSubmitNow}
          className="btn-outline w-full"
        >
          Kiểm tra và nộp bài ngay
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSaveAndExit}
          className="min-h-11 w-full rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 hover:bg-slate-50"
        >
          {busy ? "Đang lưu nháp..." : "Lưu nháp và rời khỏi trang"}
        </button>
      </div>
    </Modal>
  );
}

function PdfAnswerSheet({
  exam,
  answers,
  setAnswers,
  result,
  remainingSeconds,
  saveState,
  busy,
  onRetrySave,
  onReview,
}: {
  exam: Exam;
  answers: Record<string, string>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  result: Result | null;
  remainingSeconds: number | null;
  saveState: "idle" | "saving" | "saved" | "error";
  busy: boolean;
  onRetrySave: () => void;
  onReview: () => void;
}) {
  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="soft-card overflow-hidden">
        <div className="border-b border-slate-100 p-4 text-sm font-bold text-[#092b4c]">
          Tệp đề gốc — nội dung chưa được chuyển thành câu hỏi web
        </div>
        {(exam.source?.mimeType || "application/pdf") === "application/pdf" || exam.source?.mimeType.startsWith("image/") ? (
          <iframe
            src={`${api}/public-content/exams/${exam.id}/file`}
            title={`Đề ${exam.title}`}
            className="h-[75vh] min-h-[600px] w-full"
          />
        ) : (
          <div className="grid min-h-64 place-items-center p-8 text-center">
            <div>
              <FileText className="mx-auto text-[#123d68]" size={36} />
              <p className="mt-3 text-sm text-slate-600">Đề này sử dụng phiếu trả lời trực tuyến bên phải.</p>
            </div>
          </div>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onReview();
        }}
        className="soft-card p-5 lg:sticky lg:top-24"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[#092b4c]">Phiếu trả lời</h2>
          {saveState === "error" ? (
            <button
              type="button"
              onClick={onRetrySave}
              className="text-[11px] font-bold text-[#d91f2a] underline"
            >
              Chưa lưu · Thử lại
            </button>
          ) : (
            <span className="text-[11px] font-semibold text-emerald-700">
              {saveState === "saving" ? "Đang lưu..." : saveState === "saved" ? "Đã lưu" : "Tự động lưu"}
            </span>
          )}
        </div>
        {remainingSeconds !== null && (
          <div
            className={`mt-3 flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-extrabold tabular-nums ${
              remainingSeconds <= 300
                ? "bg-red-50 text-[#d91f2a]"
                : "bg-[#eaf0f6] text-[#092b4c]"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Clock3 size={14} /> Thời gian còn lại
            </span>
            <span className="text-sm">
              {String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:
              {String(remainingSeconds % 60).padStart(2, "0")}
            </span>
          </div>
        )}
        <div className="mt-5 max-h-[55vh] space-y-3 overflow-y-auto pr-2">
          {exam.questions.map((question) => (
            <div
              key={question.position}
              className="block rounded-xl border border-slate-200 p-3 text-sm font-semibold"
            >
              <span className="mb-2 block">Câu {question.position}</span>
              {question.taskType === "MATCHING" && matchingData(question).left.length > 1 ? (
                <MatchingInteraction
                  compact
                  question={question}
                  answer={answers[question.position] || ""}
                  disabled={!!result}
                  onChange={(answer) => setAnswers((current) => ({ ...current, [question.position]: answer }))}
                />
              ) : question.taskType === "ORDERING" && orderingItems(question).length > 1 ? (
                <OrderingInteraction
                  compact
                  question={question}
                  answer={answers[question.position] || ""}
                  disabled={!!result}
                  onChange={(answer) => setAnswers((current) => ({ ...current, [question.position]: answer }))}
                />
              ) : question.kind === "SINGLE_CHOICE" || question.kind === "TRUE_FALSE" ? (
                <select
                  disabled={!!result}
                  value={answers[question.position] || ""}
                  onChange={(event) =>
                    setAnswers((value) => ({
                      ...value,
                      [question.position]: event.target.value,
                    }))
                  }
                  className="field-control p-2"
                >
                  <option value="">Chưa chọn</option>
                  {questionOptions(question).map((option) => (
                    <option key={option} value={choiceValue(option)}>
                      {stripFormattedText(option)}
                    </option>
                  ))}
                </select>
              ) : question.kind === "MULTIPLE_CHOICE" ? (
                <div className="space-y-2">
                  {questionOptions(question).map((option) => {
                    const value = choiceValue(option);
                    const selected = multipleAnswers(answers[question.position] || "").includes(value);
                    return (
                      <label key={option} className="flex items-start gap-2 text-xs font-medium">
                        <input
                          type="checkbox"
                          disabled={!!result}
                          checked={selected}
                          onChange={() => setAnswers((current) => {
                            const previous = multipleAnswers(current[question.position] || "");
                            const next = selected ? previous.filter((item) => item !== value) : [...previous, value];
                            return { ...current, [question.position]: JSON.stringify(next.sort()) };
                          })}
                          className="mt-0.5 accent-[#d91f2a]"
                        />
                        <span>{renderFormattedText(option)}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  disabled={!!result}
                  value={answers[question.position] || ""}
                  onChange={(event) =>
                    setAnswers((value) => ({
                      ...value,
                      [question.position]: event.target.value,
                    }))
                  }
                  className="field-control min-h-16 p-2"
                />
              )}
            </div>
          ))}
        </div>
        {!result && (
          <button disabled={busy} className="btn-primary mt-5 w-full">
            {busy ? "Đang chấm..." : "Nộp bài và xem kết quả"}
          </button>
        )}
      </form>
    </div>
  );
}
