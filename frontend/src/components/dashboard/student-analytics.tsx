"use client";

import { cleanQuestionPrompt, stripFormattedText } from "@/lib/formatted-text";
import { Summary } from "./ui-primitives";
import {
  type Exam,
  type StaffAttempt,
  type StaffStudent,
  answeredCount,
  formatDate,
  isAttemptAnswerCorrect,
  objectRecord,
  questionTaskLabels,
  statusLabels,
} from "./types";

export function StudentsAnalyticsView({
  students,
  attempts,
  search,
  onSearchChange,
  filterMode,
  onFilterModeChange,
  onSelectStudent,
  onSelectAttempt,
}: {
  students: StaffStudent[];
  attempts: StaffAttempt[];
  search: string;
  onSearchChange: (val: string) => void;
  filterMode: "ALL" | "ACTIVE_ATTEMPTS" | "NEEDS_GRADING" | "ENROLLED";
  onFilterModeChange: (val: "ALL" | "ACTIVE_ATTEMPTS" | "NEEDS_GRADING" | "ENROLLED") => void;
  onSelectStudent: (id: string) => void;
  onSelectAttempt: (id: string) => void;
}) {
  const studentsWithAttempts = students.filter((s) => s.examAttempts.length > 0);
  const studentsNeedingGrade = students.filter((s) =>
    s.examAttempts.some((a) => a.status === "SUBMITTED"),
  );
  const studentsEnrolled = students.filter((s) => s.enrollments.length > 0);
  const guestAttempts = attempts.filter((a) => !a.user && !a.userId);

  const query = search.trim().toLocaleLowerCase("vi");
  const filteredStudents = students.filter((s) => {
    if (filterMode === "ACTIVE_ATTEMPTS" && s.examAttempts.length === 0) return false;
    if (filterMode === "NEEDS_GRADING" && !s.examAttempts.some((a) => a.status === "SUBMITTED"))
      return false;
    if (filterMode === "ENROLLED" && s.enrollments.length === 0) return false;
    if (query) {
      const matchName = s.fullName.toLocaleLowerCase("vi").includes(query);
      const matchEmail = s.email.toLocaleLowerCase("vi").includes(query);
      const matchCourse = s.enrollments.some((e) =>
        e.course.title.toLocaleLowerCase("vi").includes(query),
      );
      if (!matchName && !matchEmail && !matchCourse) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Summary
          value={students.length}
          label="Tổng số học viên"
          subtext="Tài khoản học viên đã đăng ký"
        />
        <Summary
          value={studentsWithAttempts.length}
          label="Đã tham gia luyện đề"
          subtext={`${students.reduce((sum, s) => sum + s.examAttempts.length, 0)} lượt làm bài từ học viên`}
        />
        <Summary
          value={studentsNeedingGrade.length}
          label="Học viên có bài chờ chấm"
          subtext={studentsNeedingGrade.length > 0 ? "Cần giáo viên chấm câu tự luận" : "Đã chấm hoàn tất"}
          highlight={studentsNeedingGrade.length > 0 ? "warning" : "normal"}
        />
        <Summary
          value={studentsEnrolled.length}
          label="Đang học khóa chính khóa"
          subtext="Đã được ghi danh vào lớp học"
        />
      </div>

      <div className="soft-card p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#092b4c]">
              Danh sách & Thống kê Học viên
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Xem số lượng đề từng bạn đã làm, điểm trung bình, tiến độ khóa học và phân tích điểm mạnh / điểm yếu.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            Hiển thị {filteredStudents.length}/{students.length} học viên
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:min-w-72 sm:flex-1">
            <label htmlFor="student-directory-search" className="block text-xs font-semibold text-slate-600">
              Tìm kiếm học viên
            </label>
            <input
              id="student-directory-search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Tìm theo họ tên, email hoặc tên khóa học..."
              className="field-control mt-1.5 p-2.5 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["ALL", `Tất cả (${students.length})`],
                ["ACTIVE_ATTEMPTS", `Đã làm đề (${studentsWithAttempts.length})`],
                ["NEEDS_GRADING", `Chờ chấm (${studentsNeedingGrade.length})`],
                ["ENROLLED", `Đang học khóa học (${studentsEnrolled.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onFilterModeChange(key)}
                className={`min-h-10 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                  filterMode === key
                    ? "bg-[#123d68] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          {filteredStudents.map((student) => {
            const finished = student.examAttempts.filter((a) => a.status !== "DRAFT");
            const drafts = student.examAttempts.filter((a) => a.status === "DRAFT");
            const pendingCount = student.examAttempts.filter((a) => a.status === "SUBMITTED").length;
            const scores10 = finished
              .map((a) => {
                const p = a.possible + a.manualPossible;
                const e = a.earned + a.manualEarned;
                return p > 0 ? (e / p) * 10 : null;
              })
              .filter((v): v is number => v !== null);
            const avg10 =
              scores10.length > 0
                ? (scores10.reduce((sum, v) => sum + v, 0) / scores10.length).toFixed(1)
                : null;
            const max10 = scores10.length > 0 ? Math.max(...scores10).toFixed(1) : null;
            const latestAttempt = student.examAttempts[0] || null;

            return (
              <div
                key={student.id}
                className="grid gap-4 py-4 text-sm transition hover:bg-slate-50/80 md:grid-cols-[1.3fr_1.2fr_1fr_1fr_auto] md:items-center"
              >
                <div>
                  <strong className="block text-[#092b4c]">{student.fullName}</strong>
                  <span className="block text-xs text-slate-500">{student.email}</span>
                </div>

                <div>
                  {student.enrollments.length > 0 ? (
                    <div className="space-y-1.5">
                      {student.enrollments.map((enr) => (
                        <div key={enr.id} className="text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-700">{enr.course.title}</span>
                            <span className="font-bold text-[#123d68]">{enr.progress}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full max-w-36 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#123d68]"
                              style={{ width: `${enr.progress}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Chưa ghi danh khóa học</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 md:block md:text-center">
                  <strong className="text-base tabular-nums text-[#092b4c]">
                    {student.examAttempts.length} đề
                  </strong>
                  <span className="block text-[11px] text-slate-500">
                    {finished.length} hoàn thành
                    {drafts.length > 0 ? ` · ${drafts.length} đang làm` : ""}
                  </span>
                  {pendingCount > 0 && (
                    <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      {pendingCount} bài chờ chấm
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 md:block md:text-center">
                  {avg10 ? (
                    <span
                      className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold tabular-nums ${
                        Number(avg10) >= 8
                          ? "bg-emerald-50 text-emerald-700"
                          : Number(avg10) >= 5
                            ? "bg-blue-50 text-[#123d68]"
                            : "bg-red-50 text-red-700"
                      }`}
                    >
                      TB: {avg10} / 10
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Chưa có điểm</span>
                  )}
                  {max10 && (
                    <span className="block text-[11px] font-semibold text-slate-500 md:mt-1">
                      Cao nhất: {max10}/10
                    </span>
                  )}
                  {latestAttempt && (
                    <span className="block truncate text-[11px] text-slate-400 md:max-w-40 md:mx-auto">
                      {latestAttempt.exam.title}
                    </span>
                  )}
                </div>

                <div className="md:text-right">
                  <button
                    type="button"
                    onClick={() => onSelectStudent(student.id)}
                    className="btn-outline min-h-9 px-3 text-xs font-bold"
                  >
                    Xem hồ sơ & lịch sử
                  </button>
                </div>
              </div>
            );
          })}
          {filteredStudents.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">
              Không tìm thấy học viên nào phù hợp với bộ lọc.
            </p>
          )}
        </div>
      </div>

      {guestAttempts.length > 0 && (
        <div className="soft-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#092b4c]">
                Lượt làm bài của Khách (Chưa đăng nhập tài khoản)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Các lượt làm bài tự do trên cổng công khai khi học sinh chỉ nhập họ tên tạm thời.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
              {guestAttempts.length} lượt khách
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {guestAttempts.slice(0, 9).map((guest) => {
              const totalEarned = guest.earned + guest.manualEarned;
              const totalPossible = guest.possible + guest.manualPossible;
              const scale10 = totalPossible > 0 ? ((totalEarned / totalPossible) * 10).toFixed(1) : null;
              return (
                <div key={guest.id} className="rounded-xl border border-slate-200 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-[#092b4c]">{guest.participantName || "Khách"}</strong>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${guest.status === "GRADED" ? "bg-emerald-50 text-emerald-700" : guest.status === "SUBMITTED" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>
                      {guest.status === "DRAFT" ? "Đang làm" : statusLabels[guest.status]}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-600">{guest.exam.title}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="font-bold text-[#123d68]">
                      {guest.status !== "DRAFT" && scale10 ? `${scale10}/10 điểm` : `${answeredCount(guest.answers)}/${guest.exam.questions.length} câu`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectAttempt(guest.id)}
                      className="font-bold text-[#d91f2a] hover:underline"
                    >
                      Xem bài →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function StudentAnalyticsModal({
  student,
  onSelectAttempt,
}: {
  student: StaffStudent;
  onSelectAttempt: (attemptId: string) => void;
}) {
  const finishedAttempts = student.examAttempts.filter((a) => a.status !== "DRAFT");
  const draftAttempts = student.examAttempts.filter((a) => a.status === "DRAFT");
  const pendingAttempts = student.examAttempts.filter((a) => a.status === "SUBMITTED");

  const scores10 = finishedAttempts
    .map((a) => {
      const p = a.possible + a.manualPossible;
      const e = a.earned + a.manualEarned;
      return p > 0 ? (e / p) * 10 : null;
    })
    .filter((v): v is number => v !== null);

  const avg10 =
    scores10.length > 0
      ? (scores10.reduce((sum, v) => sum + v, 0) / scores10.length).toFixed(1)
      : "—";
  const max10 = scores10.length > 0 ? Math.max(...scores10).toFixed(1) : "—";

  // Calculate skill breakdown by QuestionTaskType across finished attempts
  const skillStatsMap = new Map<
    string,
    { taskType: string; label: string; correct: number; total: number }
  >();
  let totalAutoQuestions = 0;
  let totalAutoCorrect = 0;

  for (const attempt of finishedAttempts) {
    const answers = objectRecord(attempt.answers);
    const manualScores = objectRecord(attempt.manualScores);
    for (const q of attempt.exam.questions) {
      const taskKey = q.taskType || "GENERAL";
      const label = questionTaskLabels[taskKey] || "Câu hỏi chung";
      const entry = skillStatsMap.get(taskKey) || {
        taskType: taskKey,
        label,
        correct: 0,
        total: 0,
      };
      const response = String(answers[String(q.position)] || "");
      const automatic = q.kind !== "ESSAY" && !!q.answer;
      if (automatic) {
        entry.total += 1;
        totalAutoQuestions += 1;
        if (isAttemptAnswerCorrect(response, q.answer || "", q.kind, q.taskType)) {
          entry.correct += 1;
          totalAutoCorrect += 1;
        }
        skillStatsMap.set(taskKey, entry);
      } else if (manualScores[String(q.position)] !== undefined && q.points > 0) {
        entry.total += 1;
        totalAutoQuestions += 1;
        if (Number(manualScores[String(q.position)]) >= q.points * 0.7) {
          entry.correct += 1;
          totalAutoCorrect += 1;
        }
        skillStatsMap.set(taskKey, entry);
      }
    }
  }

  const skillStats = Array.from(skillStatsMap.values())
    .filter((s) => s.total > 0)
    .map((s) => ({
      ...s,
      accuracy: Math.round((s.correct / s.total) * 100),
    }))
    .sort((a, b) => a.accuracy - b.accuracy); // Weakest skills first so teachers see what needs attention

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <span className="text-xs font-semibold text-slate-500">Tổng lượt luyện đề</span>
          <strong className="mt-1 block text-2xl font-extrabold text-[#092b4c]">
            {student.examAttempts.length} đề
          </strong>
          <span className="mt-1 block text-xs text-slate-500">
            {finishedAttempts.length} đã nộp · {draftAttempts.length} đang làm
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <span className="text-xs font-semibold text-slate-500">Điểm trung bình (Thang 10)</span>
          <strong className="mt-1 block text-2xl font-extrabold text-[#123d68]">
            {avg10}{scores10.length > 0 ? " / 10" : ""}
          </strong>
          <span className="mt-1 block text-xs text-slate-500">
            Cao nhất: {max10}{scores10.length > 0 ? " / 10" : ""}
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <span className="text-xs font-semibold text-slate-500">Tỷ lệ trả lời đúng</span>
          <strong className="mt-1 block text-2xl font-extrabold text-emerald-700">
            {totalAutoQuestions > 0
              ? `${Math.round((totalAutoCorrect / totalAutoQuestions) * 100)}%`
              : "—"}
          </strong>
          <span className="mt-1 block text-xs text-slate-500">
            {totalAutoCorrect}/{totalAutoQuestions} câu đã chấm
          </span>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <span className="text-xs font-semibold text-slate-500">Bài chờ giáo viên chấm</span>
          <strong className={`mt-1 block text-2xl font-extrabold ${pendingAttempts.length > 0 ? "text-amber-700" : "text-slate-700"}`}>
            {pendingAttempts.length} bài
          </strong>
          <span className="mt-1 block text-xs text-slate-500">
            Tham gia từ {new Date(student.createdAt).toLocaleDateString("vi-VN")}
          </span>
        </div>
      </div>

      {student.enrollments.length > 0 && (
        <section className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-[#092b4c]">
            Khóa học đang theo học tại trung tâm
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {student.enrollments.map((enr) => (
              <div key={enr.id} className="rounded-lg bg-slate-50 p-3">
                <div className="flex items-center justify-between text-sm">
                  <strong className="text-[#092b4c]">{enr.course.title}</strong>
                  <span className="font-extrabold text-[#123d68]">{enr.progress}%</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {enr.course.level || "Chương trình chuẩn"} · {enr.course.ageRange}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#123d68]"
                    style={{ width: `${enr.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {skillStats.length > 0 && (
        <section className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#092b4c]">
                Phân tích năng lực theo dạng bài (Điểm mạnh & Điểm yếu)
              </h3>
              <p className="text-xs text-slate-500">
                Tổng hợp từ các câu trả lời của học viên giúp giáo viên biết dạng bài nào cần ôn tập thêm.
              </p>
            </div>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {skillStats.map((skill) => {
              const badgeClass =
                skill.accuracy >= 75
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : skill.accuracy >= 50
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-red-50 text-red-700 border-red-200";
              const statusText =
                skill.accuracy >= 75
                  ? "Vững vàng"
                  : skill.accuracy >= 50
                    ? "Cần củng cố"
                    : "Hay sai · Cần kèm thêm";
              return (
                <div
                  key={skill.taskType}
                  className={`rounded-xl border p-3 ${badgeClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs font-extrabold">{skill.label}</strong>
                    <span className="text-sm font-black tabular-nums">{skill.accuracy}%</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] opacity-85">
                    <span>Đúng {skill.correct}/{skill.total} câu</span>
                    <span className="font-bold">{statusText}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h3 className="text-sm font-bold text-[#092b4c]">
          Lịch sử làm đề chi tiết ({student.examAttempts.length} lượt)
        </h3>
        <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
          {student.examAttempts.map((attempt) => {
            const totalEarned = attempt.earned + attempt.manualEarned;
            const totalPossible = attempt.possible + attempt.manualPossible;
            const scale10 =
              totalPossible > 0 ? ((totalEarned / totalPossible) * 10).toFixed(1) : null;
            return (
              <div
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[#092b4c]">{attempt.exam.title}</strong>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        attempt.status === "GRADED"
                          ? "bg-emerald-50 text-emerald-700"
                          : attempt.status === "SUBMITTED"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-blue-50 text-blue-700"
                      }`}
                    >
                      {attempt.status === "DRAFT"
                        ? "Đang làm"
                        : statusLabels[attempt.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {answeredCount(attempt.answers)}/{attempt.exam.questions.length} câu đã trả lời · Cập nhật {formatDate(attempt.updatedAt)}
                  </p>
                  {attempt.teacherFeedback && (
                    <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                      <strong>Nhận xét GV:</strong> {attempt.teacherFeedback}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {attempt.status !== "DRAFT" && (
                    <div className="text-right">
                      <strong className="block text-sm text-[#092b4c]">
                        {totalEarned}/{totalPossible} điểm
                      </strong>
                      {scale10 && (
                        <span className="block text-xs font-bold text-[#123d68]">
                          Thang 10: {scale10}/10
                        </span>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(attempt.id)}
                    className="btn-outline min-h-9 px-3 text-xs font-bold"
                  >
                    {attempt.status === "DRAFT" ? "Xem tiến độ" : "Xem chi tiết / Chấm bài"}
                  </button>
                </div>
              </div>
            );
          })}
          {student.examAttempts.length === 0 && (
            <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
              Học viên này chưa bắt đầu làm đề thi nào.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export function QuestionErrorAnalyticsPanel({
  attempts,
  exams,
  selectedExamId,
  onSelectExamId,
}: {
  attempts: StaffAttempt[];
  exams: Exam[];
  selectedExamId: string;
  onSelectExamId: (examId: string) => void;
}) {
  const submitted = attempts.filter(
    (a) =>
      a.status !== "DRAFT" &&
      (selectedExamId === "ALL" || a.exam.id === selectedExamId),
  );

  if (submitted.length === 0) return null;

  const questionMap = new Map<
    string,
    {
      key: string;
      examTitle: string;
      position: number;
      taskType: string;
      prompt: string;
      correctAnswer: string;
      wrongCount: number;
      totalCount: number;
      wrongChoices: Record<string, number>;
    }
  >();

  for (const attempt of submitted) {
    const answers = objectRecord(attempt.answers);
    for (const q of attempt.exam.questions) {
      if (q.kind === "ESSAY" || !q.answer) continue;
      const key = `${attempt.exam.id}-${q.position}`;
      const item = questionMap.get(key) || {
        key,
        examTitle: attempt.exam.title,
        position: q.position,
        taskType: q.taskType || "GENERAL",
        prompt: stripFormattedText(
          cleanQuestionPrompt(q.content, q.section, q.taskType, q.position),
        ),
        correctAnswer: q.answer,
        wrongCount: 0,
        totalCount: 0,
        wrongChoices: {},
      };
      const response = String(answers[String(q.position)] || "").trim();
      item.totalCount += 1;
      const isCorrect = isAttemptAnswerCorrect(
        response,
        q.answer,
        q.kind,
        q.taskType,
      );
      if (!isCorrect) {
        item.wrongCount += 1;
        const chosenLabel = response ? response.toUpperCase().slice(0, 20) : "Bỏ trống";
        item.wrongChoices[chosenLabel] = (item.wrongChoices[chosenLabel] || 0) + 1;
      }
      questionMap.set(key, item);
    }
  }

  const mostMissed = Array.from(questionMap.values())
    .filter((item) => item.wrongCount > 0)
    .map((item) => ({
      ...item,
      errorRate: Math.round((item.wrongCount / item.totalCount) * 100),
      topWrongChoice:
        Object.entries(item.wrongChoices).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    }))
    .sort((a, b) => b.errorRate - a.errorRate || b.wrongCount - a.wrongCount)
    .slice(0, 6);

  if (mostMissed.length === 0) return null;

  return (
    <details className="soft-card p-5">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 text-sm font-bold text-[#092b4c]">
        <span>
          Phân tích câu hỏi học viên hay làm sai nhất ({mostMissed.length} câu cần lưu ý chữa bài)
        </span>
        <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700">
          Gợi ý chữa đề trên lớp
        </span>
      </summary>
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Thống kê dựa trên <strong>{submitted.length} bài đã nộp</strong>. Các câu dưới đây có tỷ lệ học viên trả lời sai hoặc bỏ trống cao nhất:
          </span>
          {selectedExamId !== "ALL" && (
            <button
              type="button"
              onClick={() => onSelectExamId("ALL")}
              className="font-bold text-[#123d68] underline"
            >
              Xem trên tất cả đề ({exams.length})
            </button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {mostMissed.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-red-100 bg-red-50/30 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <strong className="text-sm text-[#092b4c]">
                    Câu {item.position} · {item.examTitle}
                  </strong>
                  <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {questionTaskLabels[item.taskType] || "Câu hỏi chung"}
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-red-100 px-2 py-1 font-extrabold text-red-800">
                  Sai {item.errorRate}% ({item.wrongCount}/{item.totalCount})
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-slate-700">{item.prompt}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                <span>
                  Đáp án đúng: <strong className="text-emerald-700">{item.correctAnswer}</strong>
                </span>
                {item.topWrongChoice && (
                  <span>
                    Hay nhầm sang: <strong className="text-red-700">{item.topWrongChoice}</strong>
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
