"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSearch } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Field } from "./ui-primitives";
import {
  cleanQuestionPrompt,
  enrichPronunciationOptions,
  renderFormattedText,
} from "@/lib/formatted-text";
import {
  type Exam,
  type Question,
  type Role,
  api,
  questionInteractionData,
  questionKindLabels,
  questionOptions,
  questionReviewFlags,
  questionTaskLabels,
  questionTaskOptions,
  recognitionProviderInfo,
  reviewFlagLabel,
  serializedAnswer,
  structuredAnswerLines,
} from "./types";

async function uploadInlineQuestionMedia(
  file: File,
  textarea: HTMLTextAreaElement | null,
) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await apiFetch(`${api}/staff/content/question-media`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) return;
  const data = (await res.json()) as { markdown?: string };
  if (data?.markdown && textarea) {
    const cur = textarea.value.trim();
    textarea.value = cur ? `${cur}\n\n${data.markdown}` : data.markdown;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

export function AnswerEditor({
  exam,
  busy,
  role,
  onBulk,
  onQuestion,
  onDelete,
  onConfirmTrusted,
}: {
  exam: Exam;
  busy: boolean;
  role: Role;
  onBulk: (value: string) => void;
  onQuestion: (body: object) => void;
  onDelete: (position: number) => void;
  onConfirmTrusted: () => void;
}) {
  const [bulk, setBulk] = useState("");
  const [filter, setFilter] = useState<"ALL" | "REVIEW" | "MISSING_ANS" | "CONFIRMED">("ALL");
  const [showManual, setShowManual] = useState(false);
  const [manualTaskType, setManualTaskType] = useState("GENERAL");
  const [activePosition, setActivePosition] = useState(exam.questions[0]?.position ?? 1);
  const unreviewed = exam.questions.filter((question) => !question.reviewedAt);
  const missingAnswers = exam.questions.filter(
    (question) => question.kind !== "ESSAY" && !question.answer?.trim(),
  );
  const needsReview = exam.questions.filter(
    (question) =>
      (!question.reviewedAt && question.recognitionConfidence < 0.68) ||
      questionReviewFlags(question.reviewFlags).some((flag) =>
        [
          "POSSIBLE_VOCABULARY",
          "POSSIBLE_THEORY",
          "COMPLEX_LAYOUT",
          "OCR_REVIEW",
          "MISSING_ANSWER",
          "MISSING_UNDERLINE",
          "BROKEN_OPTIONS",
          "NO_OPTIONS",
          "INTERACTION_INCOMPLETE",
        ].includes(flag),
      ),
  );
  const confirmed = exam.questions.filter((question) => Boolean(question.reviewedAt));
  const trustedUnreviewed = unreviewed.filter((question) => !needsReview.includes(question));
  const providerCounts = exam.questions.reduce<Record<string, number>>((counts, question) => {
    const provider = question.recognitionProvider || "LOCAL";
    counts[provider] = (counts[provider] || 0) + 1;
    return counts;
  }, {});
  const visibleQuestions =
    filter === "REVIEW"
      ? needsReview
      : filter === "MISSING_ANS"
        ? missingAnswers
        : filter === "CONFIRMED"
          ? confirmed
          : exam.questions;
  const activeQuestion =
    exam.questions.find((question) => question.position === activePosition) ||
    visibleQuestions[0] ||
    exam.questions[0];
  const relativePage = activeQuestion?.sourcePage
    ? Math.max(1, activeQuestion.sourcePage - exam.startPage + 1)
    : 1;

  return (
    <div>
      <div className="grid gap-px overflow-hidden rounded-xl bg-slate-200 sm:grid-cols-4">
        <div className="bg-white px-4 py-3">
          <span className="block text-xs font-semibold text-slate-500">Tổng số câu</span>
          <strong className="mt-1 block text-lg text-[#092b4c]">{exam.questions.length} câu</strong>
        </div>
        <div className="bg-white px-4 py-3">
          <span className="block text-xs font-semibold text-slate-500">Cần kiểm tra / Lỗi</span>
          <strong className={`mt-1 block text-lg ${needsReview.length ? "text-amber-700" : "text-emerald-700"}`}>
            {needsReview.length} câu
          </strong>
        </div>
        <div className="bg-white px-4 py-3">
          <span className="block text-xs font-semibold text-slate-500">Thiếu đáp án</span>
          <strong className={`mt-1 block text-lg ${missingAnswers.length ? "text-rose-700" : "text-emerald-700"}`}>
            {missingAnswers.length} câu
          </strong>
        </div>
        <div className="bg-white px-4 py-3">
          <span className="block text-xs font-semibold text-slate-500">Đã kiểm tra</span>
          <strong className="mt-1 block text-lg text-emerald-700">{confirmed.length} câu</strong>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs" aria-label="Nguồn nhận diện câu hỏi">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-500">Nguồn xử lý:</span>
          {providerCounts.GEMINI > 0 && <span className="rounded-full bg-violet-50 px-2.5 py-1 font-bold text-violet-700">Gemini {providerCounts.GEMINI}</span>}
          {providerCounts.LOCAL_FALLBACK > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-1 font-bold text-amber-800">Dự phòng {providerCounts.LOCAL_FALLBACK}</span>}
          {providerCounts.LOCAL > 0 && <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-700">Nội bộ {providerCounts.LOCAL}</span>}
          {providerCounts.MANUAL > 0 && <span className="rounded-full bg-blue-50 px-2.5 py-1 font-bold text-blue-700">Thủ công {providerCounts.MANUAL}</span>}
        </div>
        <a
          href={`${api}/staff/content/exams/${exam.id}/export-excel`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
        >
          <Download size={14} /> Xuất đề ra Excel (.xlsx)
        </a>
      </div>

      {exam.status === "PUBLISHED" && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          Đề đã xuất bản: Bạn vẫn có thể sửa trực tiếp nội dung câu hỏi, đáp án hoặc điểm số. Hệ thống sẽ tự động chấm lại điểm các bài nộp của học viên.
        </div>
      )}

      {trustedUnreviewed.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 px-4 py-3 text-sm text-[#123d68]">
          <p className="leading-6">
            <strong>{trustedUnreviewed.length} câu</strong> được nhận diện rõ ràng và có thể xác nhận nhanh.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmTrusted}
            className="btn-outline min-h-10 bg-white px-4"
          >
            Xác nhận các câu rõ ràng
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Lọc câu hỏi">
        {(["ALL", "REVIEW", "MISSING_ANS", "CONFIRMED"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`min-h-10 rounded-lg px-3 text-sm font-bold transition-colors ${filter === value ? "bg-[#123d68] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
          >
            {value === "ALL"
              ? `Tất cả (${exam.questions.length})`
              : value === "REVIEW"
                ? `Cần kiểm tra (${needsReview.length})`
                : value === "MISSING_ANS"
                  ? `Thiếu đáp án (${missingAnswers.length})`
                  : `Đã kiểm tra (${confirmed.length})`}
          </button>
        ))}
      </div>

      <details className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
        <summary className="cursor-pointer text-sm font-bold text-[#123d68]">
          Nhập nhanh đáp án nếu đã có bảng đáp án
        </summary>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={bulk}
            onChange={(event) => setBulk(event.target.value)}
            className="field-control min-w-64 flex-1 p-2 text-sm"
            placeholder="Ví dụ: 1:D, 2:A, 3:C"
          />
          <button
            type="button"
            disabled={busy || !bulk.trim()}
            onClick={() => onBulk(bulk)}
            className="btn-outline min-h-10 px-3"
          >
            Lưu bảng đáp án
          </button>
        </div>
      </details>

      <div className="mt-5 grid min-h-0 gap-4 lg:grid-cols-[minmax(300px,.82fr)_minmax(0,1.18fr)]">
        <section className="review-source-preview min-w-0 overflow-hidden rounded-xl bg-slate-100 h-[45vh] lg:sticky lg:top-0 lg:h-[65vh]" aria-label="Tệp đề gốc">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
            <div className="min-w-0">
              <strong className="block truncate text-sm text-[#092b4c]">Đề gốc để đối chiếu</strong>
              <span className="block text-xs text-slate-500">
                {activeQuestion?.sourcePage ? `Đang xem trang ${activeQuestion.sourcePage}` : "Chọn một câu để đối chiếu"}
              </span>
            </div>
            <a className="shrink-0 text-xs font-bold text-[#123d68] underline underline-offset-4" href={`${api}/staff/content/exams/${exam.id}/file`} target="_blank" rel="noreferrer">
              Mở riêng
            </a>
          </div>
          {exam.source.mimeType === "application/pdf" ? (
            <iframe
              key={relativePage}
              title={`Đề gốc ${exam.title}, trang ${relativePage}`}
              src={`${api}/staff/content/exams/${exam.id}/file#page=${relativePage}&view=FitH`}
              className="h-[calc(45vh-3rem)] w-full bg-slate-200 lg:h-[calc(65vh-3rem)]"
            />
          ) : (
            <div className="grid h-[calc(45vh-3rem)] place-items-center p-6 text-center lg:h-[calc(65vh-3rem)]">
              <div>
                <FileSearch className="mx-auto text-[#123d68]" aria-hidden="true" />
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Định dạng này cần mở trong cửa sổ riêng để đối chiếu.
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="review-question-list min-w-0 space-y-3 lg:max-h-[65vh] lg:overflow-y-auto lg:pr-2">
          {visibleQuestions.map((question) => (
            <QuestionReviewCard
              key={question.position}
              question={question}
              active={question.position === activeQuestion?.position}
              disabled={busy}
              showTechnical={role === "ADMIN"}
              onActivate={() => setActivePosition(question.position)}
              onSave={onQuestion}
              onDelete={() => onDelete(question.position)}
            />
          ))}
          {!visibleQuestions.length && exam.questions.length > 0 && (
            <div className="rounded-xl bg-emerald-50 p-5 text-sm leading-6 text-emerald-800">
              Không còn câu nào trong nhóm này.
            </div>
          )}
          {!exam.questions.length && (
            <p className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-800">
              Chưa nhận diện được câu hỏi. Hãy kiểm tra tệp nguồn hoặc thêm câu bị thiếu.
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 border-t border-slate-200 pt-5">
        <button type="button" onClick={() => setShowManual((value) => !value)} className="btn-outline min-h-10 px-4">
          {showManual ? "Đóng phần thêm câu" : "Thêm câu bị thiếu"}
        </button>
        {showManual && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const values = Object.fromEntries(new FormData(event.currentTarget));
              onQuestion({
                position: Number(values.position),
                answer: serializedAnswer(String(values.taskType), values.structuredAnswer, values.answer),
                kind: values.kind,
                taskType: values.taskType,
                interactionData: {
                  matchingLeft: String(values.matchingLeft || "").split("\n").map((item) => item.trim()).filter(Boolean),
                  matchingRight: String(values.matchingRight || "").split("\n").map((item) => item.trim()).filter(Boolean),
                  orderingItems: String(values.orderingItems || "").split("\n").map((item) => item.trim()).filter(Boolean),
                },
                points: Number(values.points),
                content: values.content,
                section: values.section,
                options: String(values.options || "").split("\n").map((option) => option.trim()).filter(Boolean),
              });
              event.currentTarget.reset();
              setManualTaskType("GENERAL");
              setShowManual(false);
            }}
            className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"
          >
            <Field name="position" label="Vị trí câu" type="number" min="1" required />
            <label className="text-sm font-semibold">
              Loại câu hỏi
              <select name="kind" className="field-control mt-2 p-3">
                <option value="SINGLE_CHOICE">Chọn một đáp án</option>
                <option value="MULTIPLE_CHOICE">Chọn nhiều đáp án</option>
                <option value="TRUE_FALSE">Đúng / Sai</option>
                <option value="SHORT_TEXT">Trả lời ngắn</option>
                <option value="ESSAY">Tự luận</option>
              </select>
            </label>
            <label className="text-sm font-semibold">
              Dạng bài
              <select name="taskType" value={manualTaskType} onChange={(event) => setManualTaskType(event.target.value)} className="field-control mt-2 p-3">
                {questionTaskOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {manualTaskType === "MATCHING" && (
              <>
                <label className="text-sm font-semibold">
                  Cột trái (mỗi dòng một mục)
                  <textarea name="matchingLeft" required className="field-control mt-2 min-h-32 p-3" />
                </label>
                <label className="text-sm font-semibold">
                  Cột phải (mỗi dòng một mục)
                  <textarea name="matchingRight" required className="field-control mt-2 min-h-32 p-3" />
                </label>
              </>
            )}
            {manualTaskType === "ORDERING" && (
              <label className="text-sm font-semibold sm:col-span-2">
                Các mục cần sắp xếp (mỗi dòng một mục)
                <textarea name="orderingItems" required className="field-control mt-2 min-h-32 p-3" />
              </label>
            )}
            <Field name="section" label="Tên phần" placeholder="Ví dụ: I. Pronunciation" />
            {manualTaskType === "MATCHING" || manualTaskType === "ORDERING" ? (
              <label className="text-sm font-semibold sm:col-span-2">
                {manualTaskType === "MATCHING" ? "Đáp án đúng theo thứ tự cột trái" : "Thứ tự đúng"} (mỗi dòng một mục)
                <textarea name="structuredAnswer" className="field-control mt-2 min-h-28 p-3" placeholder="Có thể để trống để giáo viên chấm tay" />
              </label>
            ) : (
              <Field name="answer" label="Đáp án" placeholder="A hoặc nội dung đáp án" />
            )}
            <label className="text-sm font-semibold sm:col-span-2">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>Nội dung câu hỏi (dùng __chữ__ để gạch chân, hoặc dán Ctrl+V ảnh trực tiếp)</span>
                <label className="cursor-pointer rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-bold text-[#123d68] hover:bg-blue-50">
                  + Tải ảnh / Audio
                  <input
                    type="file"
                    accept="image/*,audio/*,.mp3,.wav,.m4a,.ogg"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const ta = e.currentTarget
                        .closest("form")
                        ?.querySelector('textarea[name="content"]') as HTMLTextAreaElement | null;
                      await uploadInlineQuestionMedia(file, ta);
                      e.target.value = "";
                    }}
                  />
                </label>
              </span>
              <textarea
                name="content"
                required
                onPaste={async (e) => {
                  const item = Array.from(e.clipboardData.items).find((i) =>
                    i.type.startsWith("image/"),
                  );
                  const file = item?.getAsFile();
                  if (file) {
                    e.preventDefault();
                    await uploadInlineQuestionMedia(file, e.currentTarget);
                  }
                }}
                className="field-control mt-2 min-h-24 p-3"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Các lựa chọn (mỗi dòng một lựa chọn)
              <textarea name="options" className="field-control mt-2 min-h-28 p-3" placeholder={"A. Lựa chọn thứ nhất\nB. Lựa chọn thứ hai"} />
            </label>
            <label className="text-sm font-semibold">
              Điểm
              <input name="points" type="number" min="0.1" step="0.1" defaultValue="1" className="field-control mt-2 p-3" />
            </label>
            <button disabled={busy} className="btn-primary mt-auto min-h-12 px-3">
              Thêm câu
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function QuestionReviewCard({
  question,
  active,
  disabled,
  showTechnical,
  onActivate,
  onSave,
  onDelete,
}: {
  question: Question;
  active: boolean;
  disabled: boolean;
  showTechnical: boolean;
  onActivate: () => void;
  onSave: (body: object) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editingTaskType, setEditingTaskType] = useState(question.taskType || "GENERAL");
  const options = questionOptions(question.options);
  const interaction = questionInteractionData(question.interactionData);
  const flags = questionReviewFlags(question.reviewFlags);
  const confidence = Math.round((question.recognitionConfidence ?? 1) * 100);
  const reviewed = Boolean(question.reviewedAt);
  const providerInfo = recognitionProviderInfo(question);
  const importantFlags = flags.filter((flag) =>
    ["NO_OPTIONS", "POSSIBLE_VOCABULARY", "POSSIBLE_THEORY", "OCR_REVIEW", "COMPLEX_LAYOUT", "LEARNED_CORRECTION", "NEEDS_REVIEW", "TYPE_NORMALIZED", "INTERACTION_INCOMPLETE"].includes(flag),
  );
  const currentBody = {
    position: question.position,
    answer: question.answer || "",
    kind: question.kind,
    taskType: question.taskType || "GENERAL",
    interactionData: interaction,
    points: question.points,
    content: question.content || "",
    section: question.section || "",
    options,
  };
  const statusLabel = reviewed ? "Đã kiểm tra" : confidence >= 68 ? "Sẵn sàng xác nhận" : "Cần kiểm tra";
  const statusClass = reviewed
    ? "bg-emerald-50 text-emerald-700"
    : confidence >= 68
      ? "bg-blue-50 text-blue-700"
      : "bg-amber-50 text-amber-800";

  return (
    <article
      onClick={onActivate}
      className={`rounded-xl bg-white p-4 transition-[box-shadow,border-color] ${active ? "border border-[#123d68] shadow-[0_10px_28px_rgba(18,61,104,.1)]" : "border border-slate-200"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="text-sm text-[#092b4c]">
            Câu {question.position}
            {question.sourceLabel && question.sourceLabel !== String(question.position)
              ? ` (gốc: ${question.sourceLabel})`
              : ""}
          </strong>
          {question.sourcePage && <span className="ml-2 text-xs text-slate-400">Trang {question.sourcePage}</span>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <span className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-bold ${providerInfo.className}`} title={`${providerInfo.detail}${question.extractionBatch ? ` · cụm ${question.extractionBatch}` : ""}`}>
            {providerInfo.label}
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${statusClass}`}>
            {reviewed || confidence >= 68 ? <CheckCircle2 size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}
            {statusLabel}{showTechnical ? ` · ${confidence}%` : ""}
          </span>
        </div>
      </div>

      {!editing ? (
        <>
          {question.section && <p className="mt-3 text-xs font-semibold text-slate-500">{renderFormattedText(question.section)}</p>}
          <p className="mt-2 text-sm font-semibold leading-6 text-[#092b4c]">
            {renderFormattedText(
              cleanQuestionPrompt(
                question.content,
                question.section,
                question.taskType,
                question.position,
              ),
            )}
          </p>
          {options.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {enrichPronunciationOptions(options, question.taskType).map((option) => (
                <span key={option} className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-5 text-slate-700">
                  {renderFormattedText(option)}
                </span>
              ))}
            </div>
          )}
          {question.taskType === "MATCHING" && (
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3">
                <strong className="text-xs text-slate-500">Cột trái</strong>
                <ol className="mt-2 space-y-1.5">{interaction.matchingLeft.map((item, index) => <li key={`${index}-${item}`}>{index + 1}. {item}</li>)}</ol>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <strong className="text-xs text-slate-500">Cột phải</strong>
                <ol className="mt-2 space-y-1.5">{interaction.matchingRight.map((item, index) => <li key={`${index}-${item}`}>{String.fromCharCode(65 + index)}. {item}</li>)}</ol>
              </div>
            </div>
          )}
          {question.taskType === "ORDERING" && interaction.orderingItems.length > 0 && (
            <ol className="mt-3 space-y-2 text-sm">
              {interaction.orderingItems.map((item, index) => <li key={`${index}-${item}`} className="rounded-lg bg-slate-50 px-3 py-2">{index + 1}. {item}</li>)}
            </ol>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700">
              {questionKindLabels[question.kind] || question.kind}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-700">
              {questionTaskLabels[question.taskType] || "Dạng khác"}
            </span>
            <span className="font-semibold text-slate-500">
              Đáp án: <strong className="text-[#092b4c]">{question.answer || "Chưa nhập"}</strong>
            </span>
            {(showTechnical ? flags : importantFlags).map((flag) => (
              <span key={flag} className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600">
                {reviewFlagLabel(flag)}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {!reviewed ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSave(currentBody)}
                className="min-h-10 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                Câu này đúng
              </button>
            ) : (
              <span className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-50 px-3 text-sm font-bold text-emerald-700">
                <CheckCircle2 size={16} aria-hidden="true" /> Đã xác nhận
              </span>
            )}
            <button type="button" disabled={disabled} onClick={() => setEditing(true)} className="btn-outline min-h-10 px-4">
              Sửa nội dung
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (window.confirm(`Xác nhận “Câu ${question.position}” không phải là câu hỏi?`)) onDelete();
              }}
              className="min-h-10 px-3 text-sm font-semibold text-red-700 disabled:opacity-40"
            >
              Đây không phải câu hỏi
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.currentTarget));
            onSave({
              position: question.position,
              answer: serializedAnswer(String(values.taskType), values.structuredAnswer, values.answer),
              explanation: String(values.explanation || ""),
              kind: values.kind,
              taskType: values.taskType,
              interactionData: {
                matchingLeft: String(values.matchingLeft || "").split("\n").map((item) => item.trim()).filter(Boolean),
                matchingRight: String(values.matchingRight || "").split("\n").map((item) => item.trim()).filter(Boolean),
                orderingItems: String(values.orderingItems || "").split("\n").map((item) => item.trim()).filter(Boolean),
              },
              points: Number(values.points),
              content: values.content,
              section: values.section,
              options: String(values.options || "").split("\n").map((option) => option.trim()).filter(Boolean),
            });
            setEditing(false);
          }}
          className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-3"
        >
          <label className="text-xs font-semibold md:col-span-2">
            Phần / hướng dẫn
            <input name="section" defaultValue={question.section || ""} className="field-control mt-1 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Loại câu
            <select name="kind" defaultValue={question.kind} className="field-control mt-1 p-2 text-sm">
              <option value="SINGLE_CHOICE">Chọn một đáp án</option>
              <option value="MULTIPLE_CHOICE">Chọn nhiều đáp án</option>
              <option value="TRUE_FALSE">Đúng / Sai</option>
              <option value="SHORT_TEXT">Trả lời ngắn</option>
              <option value="ESSAY">Tự luận</option>
            </select>
          </label>
          <label className="text-xs font-semibold">
            Dạng bài
            <select name="taskType" value={editingTaskType} onChange={(event) => setEditingTaskType(event.target.value)} className="field-control mt-1 p-2 text-sm">
              {questionTaskOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {editingTaskType === "MATCHING" && (
            <>
              <label className="text-xs font-semibold">
                Cột trái
                <textarea name="matchingLeft" defaultValue={interaction.matchingLeft.join("\n")} required className="field-control mt-1 min-h-28 p-2 text-sm" />
              </label>
              <label className="text-xs font-semibold md:col-span-2">
                Cột phải
                <textarea name="matchingRight" defaultValue={interaction.matchingRight.join("\n")} required className="field-control mt-1 min-h-28 p-2 text-sm" />
              </label>
            </>
          )}
          {editingTaskType === "ORDERING" && (
            <label className="text-xs font-semibold md:col-span-3">
              Các mục cần sắp xếp
              <textarea name="orderingItems" defaultValue={interaction.orderingItems.join("\n")} required className="field-control mt-1 min-h-28 p-2 text-sm" />
            </label>
          )}
          <label className="text-xs font-semibold md:col-span-3">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>Nội dung câu hỏi (dùng __chữ__ để gạch chân, hoặc dán Ctrl+V ảnh trực tiếp)</span>
              <label className="cursor-pointer rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-bold text-[#123d68] hover:bg-blue-50">
                + Tải ảnh / Audio
                <input
                  type="file"
                  accept="image/*,audio/*,.mp3,.wav,.m4a,.ogg"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const ta = e.currentTarget
                      .closest("form")
                      ?.querySelector('textarea[name="content"]') as HTMLTextAreaElement | null;
                    await uploadInlineQuestionMedia(file, ta);
                    e.target.value = "";
                  }}
                />
              </label>
            </span>
            <textarea
              name="content"
              defaultValue={question.content || ""}
              required
              onPaste={async (e) => {
                const item = Array.from(e.clipboardData.items).find((i) =>
                  i.type.startsWith("image/"),
                );
                const file = item?.getAsFile();
                if (file) {
                  e.preventDefault();
                  await uploadInlineQuestionMedia(file, e.currentTarget);
                }
              }}
              className="field-control mt-1 min-h-20 p-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold md:col-span-3">
            Các lựa chọn (mỗi dòng một lựa chọn · ví dụ: A. l__a__yer)
            <textarea name="options" defaultValue={options.join("\n")} className="field-control mt-1 min-h-24 p-2 text-sm" />
          </label>
          {editingTaskType === "MATCHING" || editingTaskType === "ORDERING" ? (
            <label className="text-xs font-semibold md:col-span-2">
              {editingTaskType === "MATCHING" ? "Đáp án đúng theo thứ tự cột trái" : "Thứ tự đúng"} (mỗi dòng một mục)
              <textarea name="structuredAnswer" defaultValue={structuredAnswerLines(question.answer, editingTaskType)} className="field-control mt-1 min-h-24 p-2 text-sm" placeholder="Để trống nếu giáo viên sẽ chấm tay" />
            </label>
          ) : (
            <label className="text-xs font-semibold">
              Đáp án
              <input name="answer" defaultValue={question.answer || ""} placeholder="A / nội dung đáp án" className="field-control mt-1 p-2 text-sm" />
            </label>
          )}
          <label className="text-xs font-semibold">
            Điểm
            <input name="points" type="number" min="0.1" step="0.1" defaultValue={question.points} className="field-control mt-1 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold md:col-span-3">
            Giải thích đáp án (tùy chọn — hiển thị sau khi học sinh nộp bài)
            <textarea
              name="explanation"
              defaultValue={question.explanation || ""}
              placeholder="Ví dụ: Chọn B vì sau 'fancy' dùng V-ing..."
              className="field-control mt-1 min-h-20 p-2 text-sm"
            />
          </label>
          <div className="flex items-end gap-2 md:col-span-3">
            <button disabled={disabled} className="btn-primary min-h-10 flex-1 px-3">Lưu thay đổi</button>
            <button type="button" onClick={() => setEditing(false)} className="btn-outline min-h-10 px-3">Hủy</button>
          </div>
        </form>
      )}
    </article>
  );
}

