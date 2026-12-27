"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Home,
  ListChecks,
  RotateCcw,
  Save,
  Send,
  WifiOff,
} from "lucide-react";
import { gradeLabel } from "@/lib/content-options";
import { Modal } from "@/components/ui/modal";
import { SoundToggle } from "@/components/ui/sound-toggle";
import { apiFetch } from "@/lib/api-client";
import { playFlagDing, playSelectPop, playStepClick } from "@/lib/sound-engine";
import {
  Attempt,
  Exam,
  Result,
  StartResponse,
  choiceValue,
  isSectionLongPassage,
  parseExamSummaryMeta,
  questionOptions,
} from "@/components/exam/exam-types";
import { QuestionCard } from "@/components/exam/question-card";
import { QuestionPalette } from "@/components/exam/question-palette";
import { ReadingPassagePane } from "@/components/exam/reading-passage-pane";
import { CompletionCelebration } from "@/components/exam/completion-celebration";
import {
  AttemptDetailModal,
  ExitExamModal,
  ListeningAudioBar,
  PdfAnswerSheet,
  RestartExamModal,
  StartScreen,
  SubmissionReview,
} from "@/components/exam/exam-modals";

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

function formatClock(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function ExamPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();

  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flaggedPositions, setFlaggedPositions] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restarting, setRestarting] = useState(false);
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
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isOffline, setIsOffline] = useState(false);

  // Single-Question Focus state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);

  const answersRef = useRef<Record<string, string>>(answers);
  const saveStateRef = useRef(saveState);
  const saveDraftNowRef = useRef<(keepalive?: boolean) => Promise<boolean>>(async () => true);
  const lastSavedJsonRef = useRef<string>("{}");
  const autoSubmittingRef = useRef<boolean>(false);
  const allowExitRef = useRef<boolean>(false);
  const startIntentRef = useRef<{ attemptId: string; fresh: boolean } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const questionScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  const isExamActive = Boolean(exam && attempt && !result && attempt.status === "DRAFT");
  const questions = useMemo(() => exam?.questions ?? [], [exam]);
  const safeIndex = questions.length
    ? Math.max(0, Math.min(currentIndex, questions.length - 1))
    : 0;
  const activeQuestion = questions[safeIndex] ?? null;
  const webQuestions = !!exam?.questions.some((question) => question.content);
  const isFullViewportFocus = isExamActive && webQuestions;

  const jumpToIndex = useCallback(
    (nextIndex: number) => {
      if (!questions.length) return;
      const clamped = Math.max(0, Math.min(nextIndex, questions.length - 1));
      if (clamped === safeIndex) return;
      setSlideDirection(clamped >= safeIndex ? 1 : -1);
      setCurrentIndex(clamped);
      playStepClick();
      questionScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    },
    [questions.length, safeIndex],
  );

  const jumpToPosition = useCallback(
    (position: number) => {
      const idx = questions.findIndex((q) => q.position === position);
      if (idx >= 0) jumpToIndex(idx);
    },
    [jumpToIndex, questions],
  );

  const applyStartResponse = useCallback(
    (data: StartResponse, currentExam: Exam, fallbackGuestToken?: string) => {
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

      if (data.status === "DRAFT" && !data.result && currentExam.questions.length > 0) {
        const firstUnansweredIdx = currentExam.questions.findIndex(
          (q) => !mergedAnswers[q.position]?.trim(),
        );
        setCurrentIndex(firstUnansweredIdx >= 0 ? firstUnansweredIdx : 0);
      }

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
      const latestAnswers = answersRef.current;
      const serialized = JSON.stringify(latestAnswers);
      if (serialized === lastSavedJsonRef.current && saveStateRef.current === "saved") {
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
              answers: latestAnswers,
              guestToken: attempt.guestToken,
            }),
          },
        );
        if (response.status === 401 && authenticated) {
          allowExitRef.current = true;
          router.replace("/dang-nhap?reason=session_replaced");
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
    [attempt, authenticated, exam, result, router],
  );

  useEffect(() => {
    saveDraftNowRef.current = saveDraftNow;
  }, [saveDraftNow]);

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
    if (typeof window === "undefined") return;
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      if (isExamActive) void saveDraftNowRef.current(false);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, [isExamActive]);

  // Bulletproof exit guard: mounts ONCE per active exam session (no duplicate pushState on answer change!)
  useEffect(() => {
    if (!isExamActive) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowExitRef.current) return;
      if (JSON.stringify(answersRef.current) !== lastSavedJsonRef.current) {
        void saveDraftNowRef.current(true);
      }
      event.preventDefault();
      event.returnValue = "";
    };

    const onVisibilityChange = () => {
      if (
        document.visibilityState === "hidden" &&
        JSON.stringify(answersRef.current) !== lastSavedJsonRef.current
      ) {
        void saveDraftNowRef.current(true);
      } else if (
        document.visibilityState === "visible" &&
        (JSON.stringify(answersRef.current) !== lastSavedJsonRef.current ||
          saveStateRef.current === "error")
      ) {
        void saveDraftNowRef.current(false);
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
    document.addEventListener("click", onDocumentClickCapture, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("click", onDocumentClickCapture, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [isExamActive]);

  const toggleFlag = useCallback((position: number) => {
    setFlaggedPositions((current) =>
      current.includes(position)
        ? current.filter((item) => item !== position)
        : [...current, position],
    );
  }, []);

  // Desktop keyboard shortcuts in Single-Question Focus Mode
  useEffect(() => {
    if (!isExamActive || !activeQuestion) return;
    if (
      reviewOpen ||
      detailOpen ||
      mobilePaletteOpen ||
      pendingExitUrl !== null ||
      restartConfirmOpen
    ) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (safeIndex > 0) jumpToIndex(safeIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (safeIndex < questions.length - 1) jumpToIndex(safeIndex + 1);
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        playFlagDing();
        toggleFlag(activeQuestion.position);
      } else if (
        (activeQuestion.kind === "SINGLE_CHOICE" || activeQuestion.kind === "TRUE_FALSE") &&
        activeQuestion.taskType !== "MATCHING" &&
        activeQuestion.taskType !== "ORDERING"
      ) {
        const opts = questionOptions(activeQuestion);
        if (!opts.length) return;
        const lower = event.key.toLowerCase();
        let optIdx = -1;
        if (lower >= "1" && lower <= "6") optIdx = Number(lower) - 1;
        else if (lower >= "a" && lower <= "f") optIdx = lower.charCodeAt(0) - 97;
        if (optIdx >= 0 && optIdx < opts.length && !busy && remainingSeconds !== 0) {
          event.preventDefault();
          playSelectPop();
          const chosen = choiceValue(opts[optIdx]);
          setAnswers((cur) => ({ ...cur, [activeQuestion.position]: chosen }));
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeQuestion,
    busy,
    detailOpen,
    isExamActive,
    jumpToIndex,
    mobilePaletteOpen,
    pendingExitUrl,
    questions.length,
    remainingSeconds,
    restartConfirmOpen,
    reviewOpen,
    safeIndex,
    toggleFlag,
  ]);

  const answered = useMemo(
    () => Object.values(answers).filter((answer) => answer.trim()).length,
    [answers],
  );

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
            ? { ...current, status: data.pending ? "SUBMITTED" : "GRADED" }
            : current,
        );
        setReviewOpen(false);
        setPendingExitUrl(null);
        setRestartConfirmOpen(false);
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
      const data = (await response.json()) as StartResponse & { message?: string };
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
    setRestartConfirmOpen(false);
    setSaveState("idle");
    setError("");
    setCurrentIndex(0);
    allowExitRef.current = false;

    if (authenticated) {
      setRestarting(true);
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
        setRestarting(false);
      }
    } else {
      setAttempt(null);
    }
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

  const activeSectionQuestions = useMemo(() => {
    if (!activeQuestion?.section) return [];
    const target = activeQuestion.section.trim();
    return questions.filter((q) => (q.section?.trim() || "") === target);
  }, [activeQuestion, questions]);

  const activeIsLongPassage = isSectionLongPassage(activeQuestion?.section);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && safeIndex < questions.length - 1) jumpToIndex(safeIndex + 1);
      else if (dx > 0 && safeIndex > 0) jumpToIndex(safeIndex - 1);
    }
  };

  const summaryMeta = exam ? parseExamSummaryMeta(exam.summary) : null;

  return (
    <section
      className={
        isFullViewportFocus
          ? "flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-cream)]"
          : "min-h-screen bg-[var(--bg-cream)] pb-10"
      }
    >
      {/* COMPACT 56px DISTRACTION-FREE EXAM TOPBAR */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--line)] bg-[var(--surface-card)]/95 px-3 backdrop-blur sm:px-5">
        {/* Left: Locked Exit Button + Exam Title */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {isExamActive ? (
            <button
              type="button"
              onClick={() => setPendingExitUrl("/luyen-de")}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-[var(--line)] bg-[var(--bg-cream)] px-3 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-red)] hover:text-[var(--brand-red)] active:translate-y-0.5 sm:px-3.5 sm:text-sm"
            >
              <ArrowLeft size={15} />
              <span>Thoát</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/luyen-de"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-[var(--line)] bg-[var(--bg-cream)] px-3 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-red)] hover:text-[var(--brand-red)] sm:px-3.5 sm:text-sm"
              >
                <ArrowLeft size={15} />
                <span>Kho đề</span>
              </Link>
              <Link
                href="/"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border-2 border-transparent px-2.5 font-display text-xs font-extrabold text-[var(--muted)] transition hover:border-[var(--line)] hover:text-[var(--brand-blue-dark)] sm:text-sm"
                aria-label="Về trang chủ HannahCenter"
              >
                <Home size={15} />
                <span className="hidden sm:inline">Trang chủ</span>
              </Link>
            </div>
          )}

          {exam && (
            <div className="flex min-w-0 items-center gap-2 border-l-2 border-[var(--line)] pl-2.5 sm:pl-3">
              <h1 className="truncate font-display text-sm font-extrabold text-[var(--brand-blue-dark)] sm:text-base">
                {exam.title}
              </h1>
              <span className="hidden shrink-0 rounded-full bg-[var(--brand-red-soft)] px-2.5 py-0.5 font-display text-[11px] font-extrabold text-[var(--brand-red)] sm:inline-flex">
                {gradeLabel(exam.grade)}
              </span>
            </div>
          )}
        </div>

        {/* Right: Timer + Autosave + Mode Switch + Sound + Restart */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {isExamActive && remainingSeconds !== null && (
            <span
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border-2 px-3 font-display text-xs font-extrabold tabular-nums transition-colors sm:text-sm ${
                remainingSeconds <= 60
                  ? "animate-pulse border-[var(--brand-red-dark)] bg-[var(--brand-red)] text-white"
                  : remainingSeconds <= 300
                    ? "border-[var(--brand-mango-dark)] bg-[var(--brand-amber-soft)] text-[#9e5d00]"
                    : "border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] text-[var(--brand-blue-dark)]"
              }`}
              title="Thời gian còn lại"
            >
              <Clock3 size={14} />
              <span>{formatClock(remainingSeconds)}</span>
            </span>
          )}

          {isExamActive && (
            <div className="hidden md:flex items-center">
              {saveState === "error" ? (
                <button
                  type="button"
                  onClick={() => void saveDraftNow(false)}
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--brand-red-soft)] px-3 font-display text-xs font-extrabold text-[var(--brand-red-dark)] hover:brightness-95"
                >
                  <AlertTriangle size={13} /> Thử lưu lại
                </button>
              ) : (
                <span className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--brand-aqua-soft)] px-3 font-display text-xs font-extrabold text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]">
                  <Save size={12} />
                  {saveState === "saving"
                    ? "Đang lưu..."
                    : saveState === "saved"
                      ? "Đã lưu"
                      : "Tự động lưu"}
                </span>
              )}
            </div>
          )}

          <SoundToggle compact className="!h-9 !w-9 !shadow-none" />

          {isExamActive && (
            <button
              type="button"
              onClick={() => setRestartConfirmOpen(true)}
              title={authenticated ? "Làm lại từ đầu" : "Đổi tên / Làm lại"}
              aria-label={authenticated ? "Làm lại từ đầu" : "Đổi tên hoặc làm lại"}
              className="hidden h-9 items-center gap-1 rounded-full border-2 border-[var(--line)] bg-[var(--bg-cream)] px-3 font-display text-xs font-extrabold text-[var(--muted)] transition hover:border-[var(--brand-red)] hover:text-[var(--brand-red)] sm:inline-flex"
            >
              <RotateCcw size={13} />
              <span className="hidden xl:inline">Làm lại</span>
            </button>
          )}

          {isFullViewportFocus && (
            <button
              type="button"
              onClick={() => setMobilePaletteOpen(true)}
              className="inline-flex h-9 items-center gap-1 rounded-full border-2 border-[var(--line)] bg-[var(--bg-cream)] px-2.5 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] lg:hidden"
            >
              <ListChecks size={14} />
              <span>
                {answered}/{questions.length}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Slim Offline Banner (only if network drops) */}
      {isOffline && isExamActive && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b-2 border-[var(--brand-mango-dark)]/40 bg-[var(--brand-amber-soft)] px-4 py-1.5 text-xs font-extrabold text-[#7c4a00]">
          <WifiOff size={14} className="shrink-0" />
          <span>Mạng đang tạm gián đoạn — bài làm vẫn được lưu trên máy và tự đồng bộ khi có mạng.</span>
        </div>
      )}

      {error && (
        <div className="mx-auto mt-3 w-full max-w-[1440px] shrink-0 px-3 sm:px-5">
          <p
            role="alert"
            className="rounded-2xl border-2 border-[var(--brand-red)]/40 bg-[var(--brand-red-soft)] px-4 py-2.5 text-sm font-bold text-[var(--brand-red-dark)]"
          >
            {error}
          </p>
        </div>
      )}

      {/* Slim Audio Bar if Listening Exam */}
      {exam && summaryMeta?.audioUrl && isExamActive && (
        <div className="mx-auto w-full max-w-[1440px] shrink-0 px-3 pt-2 sm:px-5">
          <ListeningAudioBar src={summaryMeta.audioUrl} />
        </div>
      )}

      {/* ACTIVE WEB EXAM: 100dvh SINGLE-SCREEN FOCUS WORKSPACE */}
      {exam && isFullViewportFocus && attempt && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setReviewOpen(true);
          }}
          className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4"
        >
          {/* LEFT STAGE: Question + Pinned Bottom Navigation */}
          <div
            className="flex min-h-0 flex-1 flex-col"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {activeQuestion && (
              <>
                {/* Scroll-only-if-needed middle stage so standard questions fit 100% with ZERO scroll */}
                <div
                  ref={questionScrollRef}
                  className="min-h-0 flex-1 overflow-y-auto pr-0.5"
                >
                  {activeIsLongPassage && activeQuestion.section ? (
                    <div className="flex h-full min-h-0 flex-col gap-3 xl:grid xl:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] xl:gap-4">
                      <div className="max-h-[34dvh] shrink-0 overflow-y-auto pr-1 xl:max-h-none xl:min-h-0">
                        <ReadingPassagePane
                          text={activeQuestion.section}
                          passageKey={`${exam.id}-${activeQuestion.section.slice(0, 40)}`}
                          questionCount={activeSectionQuestions.length}
                          enableHighlighter
                          groupQuestions={activeSectionQuestions}
                          activeQuestionPosition={activeQuestion.position}
                          answers={answers}
                          onSelectQuestion={jumpToPosition}
                        />
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={activeQuestion.position}
                            initial={{ opacity: 0, x: slideDirection * 22 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: slideDirection * -22 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <QuestionCard
                              question={activeQuestion}
                              totalQuestions={questions.length}
                              answer={answers[activeQuestion.position] || ""}
                              flagged={flaggedPositions.includes(activeQuestion.position)}
                              disabled={busy || remainingSeconds === 0}
                              onToggleFlag={() => toggleFlag(activeQuestion.position)}
                              onChange={(answer) =>
                                setAnswers((current) => ({
                                  ...current,
                                  [activeQuestion.position]: answer,
                                }))
                              }
                            />
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  ) : (
                    <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center py-1">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={activeQuestion.position}
                          initial={{ opacity: 0, x: slideDirection * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: slideDirection * -24 }}
                          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        >
                          <QuestionCard
                            question={activeQuestion}
                            totalQuestions={questions.length}
                            sectionInstruction={activeQuestion.section}
                            answer={answers[activeQuestion.position] || ""}
                            flagged={flaggedPositions.includes(activeQuestion.position)}
                            disabled={busy || remainingSeconds === 0}
                            onToggleFlag={() => toggleFlag(activeQuestion.position)}
                            onChange={(answer) =>
                              setAnswers((current) => ({
                                ...current,
                                [activeQuestion.position]: answer,
                              }))
                            }
                          />
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {/* PINNED BOTTOM STEPPER DOCK (always visible inside 100dvh!) */}
                <div className="mt-3 flex shrink-0 items-center justify-between gap-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] px-2.5 py-2.5 shadow-[0_4px_0_var(--surface-strong)] sm:px-4">
                  <button
                    type="button"
                    disabled={safeIndex === 0}
                    onClick={() => jumpToIndex(safeIndex - 1)}
                    className="btn-outline min-h-11 shrink-0 !px-3 text-xs sm:!px-5 sm:text-sm"
                  >
                    <ChevronLeft size={17} strokeWidth={3} />
                    <span className="hidden sm:inline">Câu trước</span>
                    <span className="sm:hidden">Trước</span>
                  </button>

                  <div className="flex min-w-0 flex-col items-center text-center">
                    <span className="whitespace-nowrap rounded-full bg-[var(--surface)] px-3 py-1 font-display text-xs font-extrabold tabular-nums text-[var(--brand-blue-dark)] sm:px-3.5 sm:text-sm">
                      Câu {safeIndex + 1} / {questions.length}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] font-bold text-[var(--muted)] md:inline">
                      Phím ← → chuyển câu · A–D chọn nhanh · F cắm cờ
                    </span>
                  </div>

                  {safeIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => jumpToIndex(safeIndex + 1)}
                      className="btn-aqua min-h-11 shrink-0 !px-3.5 text-xs sm:!px-5 sm:text-sm"
                    >
                      <span className="hidden sm:inline">Câu sau</span>
                      <span className="sm:hidden">Sau</span>
                      <ChevronRight size={17} strokeWidth={3} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setReviewOpen(true)}
                      className="btn-primary min-h-11 shrink-0 !px-3.5 text-xs sm:!px-5 sm:text-sm"
                    >
                      <Send size={15} />
                      <span>Nộp bài</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* RIGHT COLUMN: Full-Height Fixed Palette with Internal Grid Scroll */}
          <aside className="hidden min-h-0 lg:flex lg:flex-col">
            <QuestionPalette
              fullHeight
              hideTimer
              questions={questions}
              answers={answers}
              flaggedPositions={flaggedPositions}
              activePosition={activeQuestion?.position ?? 1}
              participantName={attempt.participantName}
              remainingSeconds={remainingSeconds}
              saveState={saveState}
              busy={busy}
              onSelectQuestion={jumpToPosition}
              onRetrySave={() => void saveDraftNow(false)}
              onSubmitClick={() => setReviewOpen(true)}
            />
          </aside>
        </form>
      )}

      {/* NON-FULLSCREEN STATES: StartScreen, CompletionCelebration, or PDF Sheet */}
      {exam && !isFullViewportFocus && (
        <div className="container-shell pt-4">
          {summaryMeta?.audioUrl && !isExamActive && (
            <ListeningAudioBar src={summaryMeta.audioUrl} />
          )}

          {attempt &&
            result &&
            summaryMeta?.transcript &&
            result.showAnswers !== false && (
              <details className="mt-4 rounded-2xl border-2 border-[var(--brand-grape)]/35 bg-[var(--brand-grape-soft)] p-5">
                <summary className="cursor-pointer font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
                  Xem lời thoại bài nghe (Transcript)
                </summary>
                <div className="mt-3 whitespace-pre-wrap rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] p-4 text-sm font-semibold leading-7 text-[var(--text)]">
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
            <CompletionCelebration
              exam={exam}
              attempt={attempt}
              answers={answers}
              result={result}
              teacherFeedback={teacherFeedback}
              autoSubmittedNotice={autoSubmittedNotice}
              busy={restarting}
              onDetails={() => setDetailOpen(true)}
              onRestart={() => void restartExam()}
            />
          )}

          {attempt && !result && !webQuestions && (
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
          )}
        </div>
      )}

      {/* Mobile Palette Modal */}
      {exam && attempt && !result && webQuestions && (
        <Modal
          open={mobilePaletteOpen}
          onClose={() => setMobilePaletteOpen(false)}
          size="md"
          title={`Bảng câu hỏi (${answered}/${exam.questions.length} câu)`}
          description="Chạm vào ô số bất kỳ để mở ngay câu hỏi đó."
        >
          <QuestionPalette
            isModal
            questions={questions}
            answers={answers}
            flaggedPositions={flaggedPositions}
            activePosition={activeQuestion?.position ?? 1}
            participantName={attempt.participantName}
            remainingSeconds={remainingSeconds}
            saveState={saveState}
            busy={busy}
            onSelectQuestion={(pos) => {
              setMobilePaletteOpen(false);
              jumpToPosition(pos);
            }}
            onRetrySave={() => void saveDraftNow(false)}
            onSubmitClick={() => {
              setMobilePaletteOpen(false);
              setReviewOpen(true);
            }}
          />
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
              Kiểm tra & Nộp bài <ArrowRight size={14} />
            </button>
          </div>
        </Modal>
      )}

      {/* Confirm & Review Modals */}
      {exam && (
        <>
          <SubmissionReview
            open={reviewOpen}
            exam={exam}
            answers={answers}
            flaggedPositions={flaggedPositions}
            webQuestions={webQuestions}
            busy={busy}
            onClose={() => setReviewOpen(false)}
            onJumpToQuestion={jumpToPosition}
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
          <RestartExamModal
            open={restartConfirmOpen}
            answered={answered}
            total={exam.questions.length}
            busy={restarting}
            authenticated={Boolean(authenticated)}
            onCancel={() => setRestartConfirmOpen(false)}
            onConfirm={() => void restartExam()}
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
      )}
    </section>
  );
}
