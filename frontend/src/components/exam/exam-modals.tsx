"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  Clock3,
  FileText,
  Flag,
  Headphones,
  Lightbulb,
  ListChecks,
  LogIn,
} from "lucide-react";
import { HannahFoxMascot } from "@/components/mascot/hannah-fox-mascot";
import { Modal } from "@/components/ui/modal";
import { SpeakButton } from "@/components/ui/speak-button";
import {
  cleanQuestionPrompt,
  renderFormattedText,
  stripFormattedText,
} from "@/lib/formatted-text";
import {
  Exam,
  Result,
  answerText,
  choiceValue,
  matchingData,
  multipleAnswers,
  orderingItems,
  questionOptions,
} from "./exam-types";
import { MatchingInteraction, OrderingInteraction } from "./question-card";
import { ReadingPassagePane } from "./reading-passage-pane";

const api = process.env.NEXT_PUBLIC_API_URL || "/api";

export function ListeningAudioBar({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [rate, setRate] = useState<number>(1);

  const changeRate = (nextRate: number) => {
    setRate(nextRate);
    if (audioRef.current) audioRef.current.playbackRate = nextRate;
  };

  const skip = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(
      0,
      Math.min(el.duration || Number.MAX_SAFE_INTEGER, el.currentTime + delta),
    );
  };

  return (
    <div className="sticky top-[74px] z-20 mt-4 rounded-[22px] border-2 border-[var(--brand-sky)]/45 bg-[var(--surface-card)]/95 p-4 shadow-[0_5px_0_var(--surface-strong)] backdrop-blur">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--brand-sky)] text-white shadow-[0_3px_0_var(--brand-sky-dark)]">
            <Headphones size={19} />
          </span>
          <div>
            <p className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
              Audio bài nghe (Listening)
            </p>
            <p className="text-xs font-semibold text-[var(--muted)]">
              Hỗ trợ tua nhanh ±5 giây và chỉnh tốc độ đọc dễ nghe.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-1 font-display text-xs font-extrabold">
            <button
              type="button"
              onClick={() => skip(-5)}
              className="rounded-xl px-2.5 py-1 text-[var(--brand-blue-dark)] transition hover:bg-[var(--surface-card)]"
              title="Tua lùi 5 giây"
            >
              -5s
            </button>
            <button
              type="button"
              onClick={() => skip(5)}
              className="rounded-xl px-2.5 py-1 text-[var(--brand-blue-dark)] transition hover:bg-[var(--surface-card)]"
              title="Tua tới 5 giây"
            >
              +5s
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)] p-1 font-display text-xs font-extrabold">
            {[0.75, 1, 1.25].map((speed) => (
              <button
                key={speed}
                type="button"
                onClick={() => changeRate(speed)}
                className={`rounded-xl px-2.5 py-1 transition ${
                  rate === speed
                    ? "bg-[var(--brand-sky)] text-white shadow-[0_2px_0_var(--brand-sky-dark)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-card)]"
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

export function StartScreen({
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
      title="Chào mừng vào phòng thi!"
      description="Bé Cáo Hannah sẽ tự động lưu bài làm và tính điểm ngay khi nộp bài."
      onClose={() => {}}
      closeable={false}
      size="sm"
    >
      <div className="mx-auto flex justify-center">
        <HannahFoxMascot
          mood="wave"
          size={108}
          trackCursor
          interactive
          ariaLabel="Bé Cáo Hannah chào mừng vào phòng thi"
        />
      </div>
      {error ? (
        <div className="mt-4 text-center">
          <p className="text-sm font-bold text-[var(--brand-red-dark)]">{error}</p>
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
              Về kho đề
            </Link>
          </div>
        </div>
      ) : authenticated === null || authenticated ? (
        <p className="mt-4 text-center text-sm font-semibold leading-6 text-[var(--muted)]">
          {authenticated === null
            ? "Đang kiểm tra tài khoản của bạn..."
            : "Đang mở đề và khôi phục tiến độ làm bài..."}
        </p>
      ) : (
        <>
          <p className="mt-3 text-center text-sm font-semibold leading-6 text-[var(--muted)]">
            Nhập tên của bạn để bắt đầu ngay, hoặc đăng nhập để tích XP & thăng hạng!
          </p>
          <form onSubmit={onSubmit} className="mt-5">
            <label className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
              Họ và tên của bạn
              <input
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                minLength={2}
                maxLength={80}
                required
                autoFocus
                className="field-control mt-2 px-4 py-3 font-sans text-sm font-bold"
                placeholder="Ví dụ: Nguyễn Minh Anh"
              />
            </label>
            <button disabled={busy} className="btn-primary mt-4 w-full">
              {busy ? "Đang bắt đầu..." : "Vào làm bài ngay!"}
            </button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs font-bold text-[var(--muted)]">
            <span className="h-0.5 flex-1 bg-[var(--line)]" /> hoặc
            <span className="h-0.5 flex-1 bg-[var(--line)]" />
          </div>
          <Link href={loginHref} className="btn-outline w-full">
            <LogIn size={17} /> Đăng nhập tài khoản học viên
          </Link>
          <div className="mt-4 text-center">
            <Link
              href="/luyen-de"
              className="text-xs font-extrabold text-[var(--muted)] underline underline-offset-4 hover:text-[var(--brand-red)]"
            >
              ← Quay lại kho đề luyện tập
            </Link>
          </div>
        </>
      )}
    </Modal>
  );
}

export function AttemptDetailModal({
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
      title="Chi tiết bài làm & Giải thích"
      description={`${exam.title} · ${exam.questions.length} câu hỏi`}
      onClose={onClose}
      size="xl"
    >
      <div className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-[var(--brand-grape)]/30 bg-[var(--brand-grape-soft)] p-3.5">
        <div className="shrink-0">
          <HannahFoxMascot
            mood="detective"
            size={60}
            trackCursor={false}
            interactive
            ariaLabel="Bé Cáo Hannah Thám Tử giải thích bài"
          />
        </div>
        <div>
          <p className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
            Góc Thám Tử Bé Cáo Hannah
          </p>
          <p className="text-xs font-semibold text-[var(--muted)]">
            Bấm nút <strong>Nghe đọc</strong> ở mỗi câu hỏi hoặc đáp án để luyện phát âm tiếng Anh chuẩn ngay nhé!
          </p>
        </div>
      </div>

      <div className="space-y-3.5">
        {!answersVisible && (
          <div className="rounded-2xl border-2 border-[var(--brand-mango)]/40 bg-[var(--brand-amber-soft)] px-4 py-3 text-xs font-semibold leading-5 text-[#7c4a00]">
            <strong>Lưu ý:</strong> Đáp án đúng của đề này đang được giáo viên ẩn trong thời gian thi.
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
          const cleanedPrompt = cleanQuestionPrompt(
            question.content,
            question.section,
            question.taskType,
            question.position,
          );

          return (
            <div key={question.position}>
              {showSection && question.section && (
                <div className="mb-3">
                  <ReadingPassagePane text={question.section} />
                </div>
              )}
              <article className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface-card)] p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-xl bg-[var(--brand-red-soft)] px-2.5 py-1 font-display text-xs font-extrabold text-[var(--brand-red-dark)]">
                        Câu {question.position}
                      </span>
                      <SpeakButton
                        text={stripFormattedText(cleanedPrompt)}
                        label="Nghe câu hỏi"
                        compact
                      />
                    </div>
                    <p className="mt-2.5 whitespace-pre-wrap text-sm font-bold leading-6 text-[var(--brand-blue-dark)]">
                      {renderFormattedText(cleanedPrompt)}
                    </p>
                    {questionOptions(question).length > 0 && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {questionOptions(question).map((option) => {
                          const value = choiceValue(option);
                          const chosen =
                            question.kind === "MULTIPLE_CHOICE"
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
                              className={`rounded-xl border-2 px-3 py-2 text-xs font-bold leading-5 ${
                                correct
                                  ? "border-[var(--brand-aqua)] bg-[var(--brand-aqua-soft)] text-[var(--brand-blue-dark)]"
                                  : chosen
                                    ? "border-[var(--brand-red)] bg-[var(--brand-red-soft)] text-[var(--brand-blue-dark)]"
                                    : "border-[var(--line)] text-[var(--muted)]"
                              }`}
                            >
                              {renderFormattedText(option)}
                              {chosen && (
                                <span className="ml-2 rounded-full bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-extrabold uppercase">
                                  Bạn chọn
                                </span>
                              )}
                              {correct && (
                                <span className="ml-2 rounded-full bg-[var(--brand-aqua)] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                  Đáp án đúng
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <p className="mt-3 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-sm font-semibold">
                      <strong>Bài làm của bạn:</strong>{" "}
                      {stripFormattedText(answerText(question, response))}
                    </p>
                    {answersVisible &&
                      questionOptions(question).length === 0 &&
                      detail?.correctAnswer && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[var(--brand-aqua)]/40 bg-[var(--brand-aqua-soft)] px-3.5 py-2.5 text-sm font-bold text-[var(--brand-blue-dark)]">
                          <span>
                            <strong>Đáp án đúng:</strong>{" "}
                            {stripFormattedText(detail.correctAnswer)}
                          </span>
                          <SpeakButton
                            text={stripFormattedText(detail.correctAnswer)}
                            label="Nghe đáp án"
                            rate={0.82}
                            compact
                          />
                        </div>
                      )}
                    {answersVisible && detail?.explanation && (
                      <div className="mt-3 rounded-2xl border-2 border-[var(--brand-grape)]/30 bg-[var(--brand-grape-soft)] px-4 py-3 text-xs leading-6 text-[var(--brand-blue-dark)]">
                        <strong className="flex items-center gap-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-[var(--brand-grape-dark)] dark:text-[var(--brand-grape)]">
                          <Lightbulb size={14} /> Giải thích chi tiết
                        </strong>
                        <div className="mt-1 whitespace-pre-wrap font-semibold text-[var(--text)]">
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
  detail: { status: string; correctAnswer?: string; score?: number } | undefined;
}) {
  if (!detail) return null;
  const styles =
    detail.status === "CORRECT" || detail.status === "MANUALLY_GRADED"
      ? "bg-[var(--brand-aqua)] text-white"
      : detail.status === "PENDING"
        ? "bg-[var(--brand-mango)] text-[#2d223c]"
        : "bg-[var(--brand-red)] text-white";
  const label =
    detail.status === "CORRECT"
      ? "Đúng"
      : detail.status === "MANUALLY_GRADED"
        ? `${detail.score} điểm`
        : detail.status === "PENDING"
          ? "Chờ chấm"
          : "Chưa đúng";
  return (
    <span className={`rounded-full px-3 py-1 font-display text-xs font-extrabold ${styles}`}>
      {label}
    </span>
  );
}

export function SubmissionReview({
  open,
  exam,
  answers,
  flaggedPositions = [],
  webQuestions,
  busy,
  onClose,
  onJumpToQuestion,
  onConfirm,
}: {
  open: boolean;
  exam: Exam;
  answers: Record<string, string>;
  flaggedPositions?: number[];
  webQuestions: boolean;
  busy: boolean;
  onClose: () => void;
  onJumpToQuestion: (position: number) => void;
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
      description={`Bạn đã hoàn thành ${completed.length}/${exam.questions.length} câu${
        flaggedPositions.length ? ` · ${flaggedPositions.length} câu cắm cờ` : ""
      }.`}
      onClose={onClose}
      size="lg"
    >
      <div
        className={`rounded-2xl border-2 p-4 text-sm font-semibold leading-6 ${
          missing.length || flaggedPositions.length
            ? "border-[var(--brand-mango)]/50 bg-[var(--brand-amber-soft)] text-[#7c4a00] dark:text-[var(--brand-mango)]"
            : "border-[var(--brand-aqua)]/50 bg-[var(--brand-aqua-soft)] text-[var(--brand-blue-dark)]"
        }`}
      >
        <strong className="flex items-center gap-2 font-display text-base">
          <ListChecks size={18} />
          {missing.length
            ? `Còn ${missing.length} câu chưa trả lời`
            : flaggedPositions.length
              ? `Bạn có ${flaggedPositions.length} câu đang cắm cờ xem lại`
              : "Tuyệt vời! Bạn đã trả lời đầy đủ tất cả câu hỏi!"}
        </strong>
        {(missing.length > 0 || flaggedPositions.length > 0) && (
          <p className="mt-1 text-xs">
            Chạm vào bất kỳ câu nào bên dưới để nhảy thẳng tới câu đó kiểm tra trước khi nộp.
          </p>
        )}
      </div>

      <div className="mt-4 space-y-2">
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
                className={`grid size-9 shrink-0 place-items-center rounded-xl font-display text-xs font-extrabold ${
                  done
                    ? "bg-[var(--brand-aqua)] text-white"
                    : "bg-[var(--brand-mango)] text-[#2d223c]"
                }`}
              >
                {question.position}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="line-clamp-2 text-xs font-bold leading-5 text-[var(--brand-blue-dark)]">
                    {renderFormattedText(promptText)}
                  </p>
                  {flagged && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-amber-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[#b86e00]">
                      <Flag size={10} /> Cắm cờ
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1 text-xs font-semibold ${
                    done
                      ? "text-[var(--brand-aqua-dark)] dark:text-[var(--brand-aqua)]"
                      : "text-[#b86e00]"
                  }`}
                >
                  <strong>{done ? "Đã trả lời:" : "Chưa trả lời"}</strong>{" "}
                  {done
                    ? stripFormattedText(
                        answerText(question, answers[question.position] || ""),
                      )
                    : ""}
                </p>
              </div>
              {webQuestions && (
                <span className="shrink-0 font-display text-xs font-extrabold text-[var(--brand-sky-dark)]">
                  Mở câu
                </span>
              )}
            </div>
          );
          const className = `flex w-full items-start rounded-2xl border-2 p-3 transition-colors ${
            done
              ? "border-[var(--brand-aqua)]/35 bg-[var(--brand-aqua-soft)]/50 hover:border-[var(--brand-aqua)]"
              : "border-[var(--brand-mango)]/50 bg-[var(--brand-amber-soft)]/70 hover:border-[var(--brand-mango-dark)]"
          }`;
          return webQuestions ? (
            <button
              type="button"
              key={question.position}
              className={className}
              onClick={() => {
                onClose();
                onJumpToQuestion(question.position);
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

      <div className="mt-6 flex flex-col-reverse gap-3 border-t-2 border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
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
            : `Nộp bài ngay (${completed.length}/${exam.questions.length})`}
        </button>
      </div>
    </Modal>
  );
}

export function ExitExamModal({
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
      title="Xác nhận rời phòng thi"
      description={`Bạn đang làm dở ${answered}/${total} câu hỏi.`}
      onClose={onStay}
      size="sm"
    >
      <div className="rounded-2xl border-2 border-[var(--brand-mango)]/45 bg-[var(--brand-amber-soft)] p-4 text-sm font-semibold leading-6 text-[#7c4a00] dark:text-[var(--brand-mango)]">
        <p>
          Bạn có chắc muốn thoát ra ngoài không? Nếu chọn{" "}
          <strong>Lưu tiến độ & Thoát</strong>, đáp án hiện tại sẽ được giữ nguyên nhưng{" "}
          <strong>đồng hồ làm bài vẫn tiếp tục chạy</strong> khi bạn quay lại sau.
        </p>
        <p className="mt-2 border-t border-[var(--brand-mango)]/30 pt-2 text-xs font-bold">
          {authenticated
            ? "Bài làm được lưu an toàn vào tài khoản HannahCenter của bạn."
            : "Bài làm tạm được lưu trên thiết bị này để bạn quay lại làm tiếp."}
        </p>
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        <button type="button" onClick={onStay} className="btn-aqua w-full">
          Ở lại làm tiếp
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSaveAndExit}
          className="btn-outline w-full"
        >
          {busy ? "Đang lưu tiến độ..." : "Lưu tiến độ & Thoát"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSubmitNow}
          className="btn-primary w-full"
        >
          Kiểm tra & Nộp bài ngay
        </button>
      </div>
    </Modal>
  );
}

export function RestartExamModal({
  open,
  answered,
  total,
  busy,
  authenticated = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  answered: number;
  total: number;
  busy: boolean;
  authenticated?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      title={authenticated ? "Bắt đầu lượt làm mới?" : "Đổi tên / Làm lại từ đầu?"}
      description={`Hiện bạn đã trả lời ${answered}/${total} câu hỏi trong lượt này.`}
      onClose={onCancel}
      size="sm"
    >
      <div className="rounded-2xl border-2 border-[var(--brand-red)]/35 bg-[var(--brand-red-soft)] p-4 text-sm font-semibold leading-6 text-[var(--brand-red-dark)]">
        Các câu trả lời đang chọn ở lượt hiện tại sẽ không được mang sang lượt mới. Bạn có chắc muốn bắt đầu lại từ đầu không?
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="btn-outline">
          Tiếp tục bài cũ
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className="btn-primary"
        >
          {busy ? "Đang khởi tạo..." : "Xác nhận làm lại"}
        </button>
      </div>
    </Modal>
  );
}

export function PdfAnswerSheet({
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
        <div className="border-b-2 border-[var(--line)] bg-[var(--surface)] px-4 py-3 font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
          Tệp đề gốc — làm trực tiếp trên phiếu trả lời bên phải
        </div>
        {(exam.source?.mimeType || "application/pdf") === "application/pdf" ||
        exam.source?.mimeType.startsWith("image/") ? (
          <iframe
            src={`${api}/public-content/exams/${exam.id}/file`}
            title={`Đề ${exam.title}`}
            className="h-[75vh] min-h-[600px] w-full"
          />
        ) : (
          <div className="grid min-h-64 place-items-center p-8 text-center">
            <div>
              <FileText className="mx-auto text-[var(--brand-red)]" size={36} />
              <p className="mt-3 text-sm font-semibold text-[var(--muted)]">
                Đề này sử dụng phiếu trả lời trực tuyến bên phải.
              </p>
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          onReview();
        }}
        className="soft-card p-5 lg:sticky lg:top-20"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
            Phiếu trả lời
          </h2>
          {saveState === "error" ? (
            <button
              type="button"
              onClick={onRetrySave}
              className="text-[11px] font-extrabold text-[var(--brand-red)] underline"
            >
              Chưa lưu · Thử lại
            </button>
          ) : (
            <span className="rounded-full bg-[var(--brand-aqua-soft)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--brand-aqua-dark)]">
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
            className={`mt-3 flex items-center justify-between rounded-2xl border-2 px-3.5 py-2.5 font-display text-xs font-extrabold tabular-nums ${
              remainingSeconds <= 300
                ? "border-[var(--brand-red-dark)] bg-[var(--brand-red-soft)] text-[var(--brand-red-dark)]"
                : "border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] text-[var(--brand-blue-dark)]"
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
              className="block rounded-2xl border-2 border-[var(--line)] p-3 text-sm font-bold"
            >
              <span className="mb-2 block font-display text-xs font-extrabold text-[var(--brand-red)]">
                Câu {question.position}
              </span>
              {question.taskType === "MATCHING" &&
              matchingData(question).left.length > 1 ? (
                <MatchingInteraction
                  compact
                  question={question}
                  answer={answers[question.position] || ""}
                  disabled={!!result}
                  onChange={(answer) =>
                    setAnswers((current) => ({ ...current, [question.position]: answer }))
                  }
                />
              ) : question.taskType === "ORDERING" &&
                orderingItems(question).length > 1 ? (
                <OrderingInteraction
                  compact
                  question={question}
                  answer={answers[question.position] || ""}
                  disabled={!!result}
                  onChange={(answer) =>
                    setAnswers((current) => ({ ...current, [question.position]: answer }))
                  }
                />
              ) : question.kind === "SINGLE_CHOICE" ||
                question.kind === "TRUE_FALSE" ? (
                <select
                  disabled={!!result}
                  value={answers[question.position] || ""}
                  onChange={(event) =>
                    setAnswers((value) => ({
                      ...value,
                      [question.position]: event.target.value,
                    }))
                  }
                  className="field-control px-3 py-2 text-sm font-bold"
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
                    const selected = multipleAnswers(
                      answers[question.position] || "",
                    ).includes(value);
                    return (
                      <label
                        key={option}
                        className="flex items-start gap-2 text-xs font-semibold"
                      >
                        <input
                          type="checkbox"
                          disabled={!!result}
                          checked={selected}
                          onChange={() =>
                            setAnswers((current) => {
                              const previous = multipleAnswers(
                                current[question.position] || "",
                              );
                              const next = selected
                                ? previous.filter((item) => item !== value)
                                : [...previous, value];
                              return {
                                ...current,
                                [question.position]: JSON.stringify(next.sort()),
                              };
                            })
                          }
                          className="mt-0.5 accent-[var(--brand-red)]"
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
                  className="field-control min-h-16 p-2.5 text-sm font-semibold"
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
