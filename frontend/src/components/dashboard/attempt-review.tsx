"use client";

import {
  cleanQuestionPrompt,
  enrichPronunciationOptions,
  renderFormattedText,
  stripFormattedText,
} from "@/lib/formatted-text";
import {
  type StaffAttempt,
  formatAttemptResponse,
  isAttemptAnswerCorrect,
  objectRecord,
  questionOptions,
} from "./types";

export function AttemptReview({
  attempt,
  busy,
  onGrade,
}: {
  attempt: StaffAttempt;
  busy: boolean;
  onGrade: (scores: Record<string, number>, feedback: string) => void;
}) {
  const answers = objectRecord(attempt.answers);
  const manualScores = objectRecord(attempt.manualScores);
  const pendingQuestions = attempt.exam.questions.filter(
    (question) => question.kind === "ESSAY" || !question.answer,
  );
  return (
    <div>
      {attempt.user?.email && (
        <p className="mb-3 text-xs text-slate-500">
          Tài khoản: {attempt.user.email}
        </p>
      )}
      <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-2">
        {attempt.exam.questions.map((question, index) => {
          const showSection =
            !!question.section &&
            question.section !== attempt.exam.questions[index - 1]?.section;
          const response = String(answers[String(question.position)] || "");
          const options = enrichPronunciationOptions(
            questionOptions(question.options),
            question.taskType,
          );
          const selectedOption = options.find(
            (option) =>
              option.match(/^([A-H])[.)]/i)?.[1]?.toUpperCase() ===
              response.trim().toUpperCase(),
          );
          const automatic = question.kind !== "ESSAY" && !!question.answer;
          const correct =
            automatic &&
            isAttemptAnswerCorrect(
              response,
              question.answer || "",
              question.kind,
              question.taskType,
            );
          return (
            <div
              key={question.position}
              className="rounded-xl border border-slate-200 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <strong className="text-sm text-[#092b4c]">
                    Câu {question.position}
                  </strong>
                  {showSection && question.section && (
                    <p className="mt-2 whitespace-pre-wrap rounded-lg bg-[#f2f6fa] p-3 text-xs font-medium leading-6 text-slate-700">
                      {renderFormattedText(question.section)}
                    </p>
                  )}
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
                  {question.sourcePage && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Trang PDF {question.sourcePage}
                    </p>
                  )}
                  {options.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {options.map((option) => {
                        const letter =
                          option.match(/^([A-H])[.)]/i)?.[1]?.toUpperCase() ||
                          option;
                        const chosen =
                          response.trim().toUpperCase() ===
                          letter.toUpperCase();
                        const answer =
                          question.answer?.trim().toUpperCase() ===
                          letter.toUpperCase();
                        return (
                          <div
                            key={option}
                            className={`rounded-lg border px-3 py-2 text-xs leading-5 ${chosen ? "border-[#123d68] bg-[#edf3f8] font-bold text-[#092b4c]" : answer ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"}`}
                          >
                            {renderFormattedText(option)}
                            {chosen && (
                              <span className="ml-2 text-[11px] uppercase text-[#123d68]">
                                Học viên chọn
                              </span>
                            )}
                            {answer && (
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
                    <span className="font-semibold">Bài làm:</span>{" "}
                    {stripFormattedText(selectedOption) || formatAttemptResponse(question, response) || "Chưa trả lời"}
                  </p>
                </div>
                {attempt.status !== "DRAFT" && (
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] font-extrabold ${automatic ? (correct ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700") : manualScores[String(question.position)] !== undefined ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                  >
                    {automatic
                      ? correct
                        ? "Đúng tự động"
                        : `Sai · Đáp án ${question.answer}`
                      : manualScores[String(question.position)] !== undefined
                        ? `${manualScores[String(question.position)]}/${question.points} điểm`
                        : "Chờ chấm tay"}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {attempt.status === "DRAFT" && (
        <p className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
          Học viên đang làm bài. Câu trả lời sẽ tiếp tục được tự động lưu, chưa
          thể chấm cho đến khi bài được nộp.
        </p>
      )}
      {attempt.status !== "DRAFT" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            const scores: Record<string, number> = {};
            for (const question of pendingQuestions) {
              const raw = String(
                values.get(`score-${question.position}`) || "",
              );
              if (raw !== "") scores[String(question.position)] = Number(raw);
            }
            onGrade(scores, String(values.get("feedback") || ""));
          }}
          className="mt-5 rounded-xl bg-[#f7f9fb] p-4"
        >
          {pendingQuestions.length > 0 && (
            <>
          <h4 className="font-bold text-[#092b4c]">Chấm các câu còn lại</h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pendingQuestions.map((question) => (
              <label key={question.position} className="text-xs font-semibold">
                Câu {question.position} · tối đa {question.points} điểm
                <input
                  name={`score-${question.position}`}
                  type="number"
                  min="0"
                  max={question.points}
                  step="0.1"
                  defaultValue={
                    manualScores[String(question.position)] === undefined
                      ? ""
                      : String(manualScores[String(question.position)])
                  }
                  className="field-control mt-1 p-2"
                  placeholder="Chưa chấm"
                />
              </label>
            ))}
          </div>
            </>
          )}
          <label className="mt-4 block text-xs font-semibold">
            Nhận xét cho học viên
            <textarea
              name="feedback"
              defaultValue={attempt.teacherFeedback || ""}
              maxLength={1000}
              className="field-control mt-1 min-h-20 p-3 text-sm"
              placeholder="Điểm mạnh, nội dung cần ôn lại..."
            />
          </label>
          <button disabled={busy} className="btn-primary mt-4">
            {pendingQuestions.length > 0 ? "Lưu điểm và nhận xét" : "Lưu nhận xét"}
          </button>
        </form>
      )}
    </div>
  );
}

