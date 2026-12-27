"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CircleHelp,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Search,
  Sun,
  Upload,
  UserRoundCheck,
  Users,
} from "lucide-react";
import {
  gradeLabel,
  gradesForLevel,
  materialCategories,
  schoolLevels,
} from "@/lib/content-options";
import { Modal } from "@/components/ui/modal";
import {
  WorkspaceGuidedTour,
  type GuidedTourStep,
} from "@/components/dashboard/workspace-guided-tour";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ChangePasswordModal } from "@/components/auth/change-password-modal";
import { applyThemeMode, readThemeMode, type ThemeMode } from "@/lib/appearance";
import { apiFetch } from "@/lib/api-client";
import { safeExternalUrl } from "@/lib/safe-url";
import dynamic from "next/dynamic";
import { Field, Summary } from "./ui-primitives";
import {
  type Role,
  type User,
  type Source,
  type StorageStats,
  type RecognitionLearningStats,
  type Exam,
  type Material,
  type Application,
  type Lead,
  type AdminCourse,
  type AdminUser,
  type StaffAttempt,
  type StaffStudent,
  api,
  statusLabels,
  sourceStatusLabels,
  answeredCount,
  formatDate,
} from "./types";

const AttemptReview = dynamic(
  () => import("./attempt-review").then((mod) => mod.AttemptReview),
  { ssr: false },
);
const StudentsAnalyticsView = dynamic(
  () => import("./student-analytics").then((mod) => mod.StudentsAnalyticsView),
  { ssr: false },
);
const StudentAnalyticsModal = dynamic(
  () => import("./student-analytics").then((mod) => mod.StudentAnalyticsModal),
  { ssr: false },
);
const QuestionErrorAnalyticsPanel = dynamic(
  () => import("./student-analytics").then((mod) => mod.QuestionErrorAnalyticsPanel),
  { ssr: false },
);
const AnswerEditor = dynamic(
  () => import("./answer-editor").then((mod) => mod.AnswerEditor),
  { ssr: false },
);

class RequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const returnTo = `${window.location.pathname}${window.location.search}`;
  const loginUrl = `/dang-nhap?returnTo=${encodeURIComponent(returnTo)}`;
  if (`${window.location.pathname}${window.location.search}` !== loginUrl)
    window.location.href = loginUrl;
}

async function request(path: string, init?: RequestInit) {
  const response = await apiFetch(`${api}${path}`, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      redirectToLogin();
      throw new RequestError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401);
    }
    if (response.status === 429 || response.status === 503)
      throw new RequestError("Bạn thao tác quá nhanh. Vui lòng đợi vài giây rồi thử lại.", response.status);
    throw new RequestError(body?.message || `Lỗi ${response.status}`, response.status);
  }
  return response.json();
}

export function ContentDashboard({ role }: { role: Role }) {
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("bp_allow_public_view");
    }
  }, []);

  const goToPublicSite = () => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("bp_allow_public_view", "true");
    }
    router.push("/");
  };
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState("overview");
  const [sources, setSources] = useState<Source[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [adminCourses, setAdminCourses] = useState<AdminCourse[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [students, setStudents] = useState<StaffStudent[]>([]);
  const [attempts, setAttempts] = useState<StaffAttempt[]>([]);
  const [storage, setStorage] = useState<StorageStats | null>(null);
  const [recognitionLearning, setRecognitionLearning] = useState<RecognitionLearningStats | null>(null);
  const [sourceFileNames, setSourceFileNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedExam, setSelectedExam] = useState<string | null>(null);
  const [selectedAttempt, setSelectedAttempt] = useState<string | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentFilterMode, setStudentFilterMode] = useState<"ALL" | "ACTIVE_ATTEMPTS" | "NEEDS_GRADING" | "ENROLLED">("ALL");
  const [attemptSearch, setAttemptSearch] = useState("");
  const [attemptExamFilter, setAttemptExamFilter] = useState("ALL");
  const [attemptStatusFilter, setAttemptStatusFilter] = useState<"ALL" | "SUBMITTED" | "GRADED" | "DRAFT">("ALL");
  const [analyticsExamId, setAnalyticsExamId] = useState<string>("ALL");
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [tourOpen, setTourOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [createExamModalOpen, setCreateExamModalOpen] = useState(false);
  const [createExamMode, setCreateExamMode] = useState<"DIRECT_FILE" | "SOURCE" | "QUICK_TEXT">("DIRECT_FILE");
  const [directFile, setDirectFile] = useState<File | null>(null);
  const [directProbe, setDirectProbe] = useState<{
    fileName: string;
    extension: string;
    mimeType: string;
    pageCount: number;
  } | null>(null);
  const [probingDirectFile, setProbingDirectFile] = useState(false);
  const [directTitle, setDirectTitle] = useState("");
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examSearch, setExamSearch] = useState("");
  const [examStatusFilter, setExamStatusFilter] = useState<"ALL" | "PUBLISHED" | "REVIEW" | "DRAFT">("ALL");
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [materialModalMode, setMaterialModalMode] = useState<"FILE" | "DRIVE">("FILE");
  const [materialSearch, setMaterialSearch] = useState("");
  const [materialCategoryFilter, setMaterialCategoryFilter] = useState("ALL");
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [userEnrollModalOpen, setUserEnrollModalOpen] = useState(false);
  const [userEnrollModalMode, setUserEnrollModalMode] = useState<"CREATE_USER" | "ENROLL">("CREATE_USER");
  const [lessonModalCourseId, setLessonModalCourseId] = useState<string | null>(null);
  const uploadLock = useRef(false);
  const selectedSource = sources.find((source) => source.id === selectedSourceId);

  const reload = useCallback(async () => {
    const [sourceList, examList, materialList, attemptList, studentList, storageInfo, learningInfo] = await Promise.all(
      [
        request("/staff/content/sources"),
        request("/staff/content/exams"),
        request("/staff/content/materials"),
        request("/staff/content/attempts"),
        request("/staff/content/students").catch(() => []),
        request("/staff/content/storage"),
        request("/staff/content/recognition-learning"),
      ],
    );
    setSources(sourceList);
    setExams(examList);
    setMaterials(materialList);
    setAttempts(attemptList);
    setStudents(Array.isArray(studentList) ? studentList : []);
    setStorage(storageInfo);
    setRecognitionLearning(learningInfo);
    if (role === "ADMIN") {
      const [applicationList, leadList, courseList, userList] = await Promise.all([
        request("/admin/content/applications"),
        request("/admin/leads"),
        request("/admin/courses"),
        request("/admin/users"),
      ]);
      setApplications(applicationList);
      setLeads(leadList);
      setAdminCourses(courseList);
      setAdminUsers(userList);
    }
  }, [role]);

  useEffect(() => {
    request("/portal/overview")
      .then(async (data) => {
        if (data.user.role !== role) {
          router.replace(
            data.user.role === "STUDENT"
              ? "/hoc-vien"
              : data.user.role === "ADMIN"
                ? "/admin"
                : "/giao-vien/dashboard",
          );
          return;
        }
        setUser(data.user);
        await reload();
      })
      .catch(() => router.replace("/dang-nhap"));
  }, [role, router, reload]);

  const reloadProgress = useCallback(async () => {
    const [sourceList, examList] = await Promise.all([
      request("/staff/content/sources"),
      request("/staff/content/exams"),
    ]);
    setSources(sourceList);
    setExams(examList);
  }, []);

  useEffect(() => {
    if (
      !sources.some((source) => ["QUEUED", "SCANNING", "PROCESSING"].includes(source.status)) &&
      !exams.some((exam) => ["QUEUED", "PROCESSING"].includes(exam.extractionStatus))
    ) return;
    const timer = window.setTimeout(() => void reloadProgress(), 2500);
    return () => window.clearTimeout(timer);
  }, [sources, exams, reloadProgress]);

  async function action(task: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task();
      await reload();
      setNotice(success);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Có lỗi xảy ra.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function sourceUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploadLock.current) return;
    uploadLock.current = true;
    const form = event.currentTarget;
    const body = new FormData(form);
    try {
      if (
        await action(
          () => request("/staff/content/sources", { method: "POST", body }),
          "Đã đưa tệp vào hàng đợi an toàn. Bạn có thể tiếp tục công việc khác trong lúc hệ thống xử lý.",
        )
      ) {
          form.reset();
          setSourceFileNames([]);
        }
    } finally {
      uploadLock.current = false;
    }
  }
  async function createExam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const rawSummary = String(data.get("summary") || "").trim();
    const audioUrl = String(data.get("audioUrl") || "").trim();
    const transcript = String(data.get("transcript") || "").trim();
    const fullSummary = [
      rawSummary,
      audioUrl ? `![Audio](${audioUrl})` : "",
      transcript ? `[TRANSCRIPT]\n${transcript}\n[/TRANSCRIPT]` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const body = {
      ...Object.fromEntries(data.entries()),
      summary: fullSummary,
      extractQuestions: data.get("extractQuestions") === "on",
      showAnswers: data.get("showAnswers") === "on",
    };
    if (
      await action(
        () =>
          request("/staff/content/exams", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        "Đã tạo bản nháp. Hệ thống đang chuyển nội dung thành câu hỏi web trong nền.",
      )
    ) {
      form.reset();
      setCreateExamModalOpen(false);
    }
  }
  async function handleDirectFilePick(file: File | null) {
    setDirectFile(file);
    setDirectProbe(null);
    setError("");
    if (!file) return;
    if (!directTitle.trim()) {
      setDirectTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120));
    }
    setProbingDirectFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await request("/staff/content/sources/probe", {
        method: "POST",
        body: fd,
      });
      setDirectProbe(res);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không đọc được tệp này.");
      setDirectFile(null);
    } finally {
      setProbingDirectFile(false);
    }
  }

  async function importExamDirect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!directFile) {
      setError("Vui lòng chọn tệp Excel (.xlsx), Word (.docx) hoặc PDF.");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const rawSummary = String(data.get("summary") || "").trim();
    const audioUrl = String(data.get("audioUrl") || "").trim();
    const transcript = String(data.get("transcript") || "").trim();
    const fullSummary = [
      rawSummary,
      audioUrl ? `![Audio](${audioUrl})` : "",
      transcript ? `[TRANSCRIPT]\n${transcript}\n[/TRANSCRIPT]` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const uploadForm = new FormData();
    uploadForm.append("file", directFile);
    uploadForm.append("title", String(data.get("title") || directTitle).trim());
    uploadForm.append("summary", fullSummary);
    uploadForm.append("schoolLevel", String(data.get("schoolLevel") || "MIDDLE"));
    uploadForm.append("grade", String(data.get("grade") || "9"));
    uploadForm.append("durationMinutes", String(data.get("durationMinutes") || "45"));
    uploadForm.append("startPage", String(data.get("startPage") || "1"));
    uploadForm.append(
      "endPage",
      String(data.get("endPage") || directProbe?.pageCount || "1"),
    );
    uploadForm.append("answerText", String(data.get("answerText") || ""));
    uploadForm.append("showAnswers", data.get("showAnswers") === "on" ? "true" : "false");
    uploadForm.append("extractQuestions", "true");

    const isExcel = directProbe?.extension === "xlsx";
    if (
      await action(
        () =>
          request("/staff/content/exams/import-file", {
            method: "POST",
            body: uploadForm,
          }),
        isExcel
          ? "Đã nhập đề từ Excel thành công! Bạn có thể mở Soạn câu hỏi để rà soát ngay."
          : "Đã tạo đề từ tệp! AI đang chuẩn hóa câu hỏi trong nền (1 lượt duy nhất, không lặp câu).",
      )
    ) {
      form.reset();
      setDirectFile(null);
      setDirectProbe(null);
      setDirectTitle("");
      setCreateExamModalOpen(false);
    }
  }

  async function quickCreateExam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const rawSummary = String(data.get("summary") || "").trim();
    const audioUrl = String(data.get("audioUrl") || "").trim();
    const transcript = String(data.get("transcript") || "").trim();
    const fullSummary = [
      rawSummary,
      audioUrl ? `![Audio](${audioUrl})` : "",
      transcript ? `[TRANSCRIPT]\n${transcript}\n[/TRANSCRIPT]` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const body = {
      title: String(data.get("title") || ""),
      summary: fullSummary,
      schoolLevel: String(data.get("schoolLevel") || "HIGH"),
      grade: Number(data.get("grade") || 10),
      durationMinutes: Number(data.get("durationMinutes") || 60),
      rawText: String(data.get("rawText") || ""),
      answerText: String(data.get("answerText") || ""),
      showAnswers: data.get("showAnswers") === "on",
    };
    if (
      await action(
        () =>
          request("/staff/content/exams/quick-import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        "Đã tạo đề nhanh và tự động bóc tách câu hỏi + đáp án thành công!",
      )
    ) {
      form.reset();
      setCreateExamModalOpen(false);
    }
  }
  async function updateExamMetadata(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingExamId) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const rawSummary = String(data.get("summary") || "").trim();
    const audioUrl = String(data.get("audioUrl") || "").trim();
    const transcript = String(data.get("transcript") || "").trim();
    const fullSummary = [
      rawSummary,
      audioUrl ? `![Audio](${audioUrl})` : "",
      transcript ? `[TRANSCRIPT]\n${transcript}\n[/TRANSCRIPT]` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const body = {
      title: String(data.get("title") || ""),
      summary: fullSummary,
      schoolLevel: String(data.get("schoolLevel") || "MIDDLE"),
      grade: Number(data.get("grade") || 8),
      durationMinutes: Number(data.get("durationMinutes") || 45),
      showAnswers: data.get("showAnswers") === "on",
    };
    if (
      await action(
        () =>
          request(`/staff/content/exams/${editingExamId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        "Đã cập nhật thông tin chi tiết đề thi.",
      )
    ) {
      setEditingExamId(null);
    }
  }
  async function createMaterial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (
      await action(
        () =>
          request("/staff/content/materials", {
            method: "POST",
            body: new FormData(form),
          }),
        "Đã tải tài liệu. Gửi duyệt để admin xuất bản.",
      )
    ) {
      form.reset();
      setMaterialModalOpen(false);
    }
  }
  async function createDriveLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const body = { ...values, type: "DOCUMENT" };
    if (
      await action(
        () =>
          request("/staff/materials", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
        "Đã lưu liên kết Drive ở bản nháp.",
      )
    ) {
      form.reset();
      setMaterialModalOpen(false);
    }
  }
  async function patch(path: string, data: object, message: string) {
    await action(
      () =>
        request(path, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
      message,
    );
  }
  async function remove(path: string) {
    await action(
      () => request(path, { method: "DELETE" }),
      "Đã xóa câu khỏi phiếu trả lời.",
    );
  }
  async function createAdminCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (
      await action(
        () =>
          request("/admin/courses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        "Đã tạo khóa học mới.",
      )
    ) {
      form.reset();
      setCourseModalOpen(false);
    }
  }
  async function addCourseLesson(
    courseId: string,
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (
      await action(
        () =>
          request(`/admin/courses/${courseId}/lessons`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        "Đã thêm bài học vào khóa học.",
      )
    ) {
      form.reset();
      setLessonModalCourseId(null);
    }
  }
  async function createAdminUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (
      await action(
        () =>
          request("/admin/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        "Đã tạo tài khoản thành công.",
      )
    ) {
      form.reset();
      setUserEnrollModalOpen(false);
    }
  }
  async function enrollStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (
      await action(
        () =>
          request("/admin/enrollments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
          }),
        "Đã ghi danh/cập nhật tiến độ học viên.",
      )
    ) {
      form.reset();
      setUserEnrollModalOpen(false);
    }
  }
  const nav = [
    ["overview", "Tổng quan", LayoutDashboard],
    ["students", "Học viên & Tiến độ", Users],
    ["exams", "Luyện đề", ClipboardList],
    ["attempts", "Bài làm học viên", FileCheck2],
    ["materials", "Thư viện tài liệu", BookOpen],
    ...(role === "ADMIN"
      ? ([
          ["courses", "Khóa học & Học viên", GraduationCap],
          ["applications", "Ứng tuyển giáo viên", UserRoundCheck],
          ["leads", "Đăng ký tư vấn", Users],
        ] as const)
      : []),
  ] as const;
  if (!user)
    return (
      <div className="container-shell py-20 text-sm font-semibold text-[var(--muted)]">
        Đang tải khu quản trị...
      </div>
    );
  const nameParts = user.fullName.trim().split(/\s+/).filter(Boolean);
  const userInitials =
    nameParts.length >= 2
      ? `${nameParts[0][0] ?? ""}${nameParts[nameParts.length - 1][0] ?? ""}`.toUpperCase()
      : (nameParts[0]?.slice(0, 2) ?? "AD").toUpperCase();
  const submittedOrGradedAttempts = attempts.filter((item) => item.status !== "DRAFT");
  const pendingGradingAttempts = attempts.filter((item) => item.status === "SUBMITTED");
  const draftAttempts = attempts.filter((item) => item.status === "DRAFT");
  const scoredScale10List = submittedOrGradedAttempts
    .map((item) => {
      const totalPossible = item.possible + item.manualPossible;
      const totalEarned = item.earned + item.manualEarned;
      return totalPossible > 0 ? (totalEarned / totalPossible) * 10 : null;
    })
    .filter((val): val is number => val !== null);
  const avgScoreScale10 =
    scoredScale10List.length > 0
      ? (scoredScale10List.reduce((sum, val) => sum + val, 0) / scoredScale10List.length).toFixed(1)
      : "—";
  const activeStudentCount = students.filter((student) => student.examAttempts.length > 0).length;
  const tourSteps: GuidedTourStep[] = [
    {
      id: "sidebar",
      target: "tour-sidebar-nav",
      tab: "overview",
      illustration: "sidebar",
      title: "Điều hướng không gian làm việc",
      description:
        "Chuyển đổi nhanh giữa bảng Tổng quan, Học viên, Luyện đề, Bài làm và Thư viện tài liệu tại thanh menu bên trái.",
    },
    {
      id: "overview-kpis",
      target: "tour-overview-kpis",
      tab: "overview",
      illustration: "overview",
      title: "Bảng chỉ số hoạt động trung tâm",
      description:
        "Theo dõi tức thì tổng số đề luyện tập, số bài chờ chấm tay, điểm trung bình thang 10 và tỷ lệ học viên đang hoạt động.",
    },
    {
      id: "students-analytics",
      target: "tour-students-panel",
      tab: "students",
      illustration: "students",
      title: "Hồ sơ năng lực Học viên 360°",
      description:
        "Tìm nhanh học viên theo tên/email, lọc nhóm cần chấm bài và bấm 'Xem chi tiết' để mở biểu đồ phân tích 7 kỹ năng.",
    },
    {
      id: "exam-sources",
      target: "tour-exam-sources-btn",
      tab: "exams",
      illustration: "sources",
      title: "Kho tệp nguồn & Mẫu Excel chuẩn",
      description:
        "Toàn bộ thao tác tải tệp PDF, Word, Excel hoặc tải file mẫu .xlsx đã được gom gọn vào hộp thoại này để trang không bị kéo dài.",
    },
    {
      id: "exam-create",
      target: "tour-exam-create-btn",
      tab: "exams",
      illustration: "create-exam",
      title: "Tạo đề luyện tập qua Hộp thoại",
      description:
        "Nhấn nút này để mở hộp thoại chọn tệp nguồn, cấu hình thời gian làm bài và tự động bóc tách câu hỏi + đáp án.",
    },
    {
      id: "exam-list",
      target: "tour-exam-list",
      tab: "exams",
      illustration: "exam-list",
      title: "Rà soát & Duyệt câu hỏi ngay đầu trang",
      description:
        "Danh sách đề hiển thị ngay lập tức kèm bộ lọc tìm kiếm. Nhấn 'Duyệt câu hỏi' để kiểm tra đáp án hoặc xuất bản.",
    },
    {
      id: "attempts-analytics",
      target: "tour-attempts-panel",
      tab: "attempts",
      illustration: "attempts",
      title: "Phân tích câu sai & Chấm bài",
      description:
        "Lọc bài làm theo từng đề thi, xem Top các câu hỏi học viên sai nhiều nhất để chữa bài trên lớp và chấm điểm phần tự luận.",
    },
    {
      id: "materials-modal",
      target: "tour-materials-create-btn",
      tab: "materials",
      illustration: "materials",
      title: "Đăng tài liệu gọn gàng & Xem lại hướng dẫn",
      description:
        "Tải tài liệu PDF/DOCX hoặc gắn link Google Drive trong hộp thoại 2 ngăn. Bạn luôn có thể nhấn nút (?) ở góc dưới thanh bên trái để mở lại hướng dẫn này!",
    },
  ];

  const startGuidedTour = () => {
    setSourceModalOpen(false);
    setCreateExamModalOpen(false);
    setMaterialModalOpen(false);
    setCourseModalOpen(false);
    setUserEnrollModalOpen(false);
    setLessonModalCourseId(null);
    setSelectedExam(null);
    setSelectedAttempt(null);
    setSelectedStudentId(null);
    setTourOpen(true);
  };

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar relative flex shrink-0 flex-col px-5 py-6">
        <button
          type="button"
          onClick={goToPublicSite}
          className="flex items-center gap-2.5 text-left transition hover:opacity-95"
          aria-label="Về trang chủ HannahCenter"
        >
          <span className="leading-none">
            <span className="font-display text-[21px] font-extrabold tracking-[-.02em] text-white">
              Hannah
            </span>
            <span className="font-display text-[21px] font-extrabold tracking-[-.02em] text-[#ffe27a]">
              Center.
            </span>
            <small className="mt-1 block text-[10px] font-extrabold uppercase tracking-[.16em] text-white/75">
              {role === "ADMIN" ? "HANNAH TOOL · ADMIN" : "HANNAH TOOL · TEACHER"}
            </small>
          </span>
        </button>
        <div className="mt-5 flex items-center gap-3 border-y border-white/20 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border-2 border-[#ffe27a]/60 bg-white font-display text-xs font-extrabold text-[#c81e30]">{userInitials}</span>
          <div className="min-w-0"><p className="truncate font-display text-sm font-extrabold text-white">{user.fullName}</p><p className="mt-0.5 truncate text-[11px] font-semibold text-white/80">{role === "ADMIN" ? "Quản trị hệ thống" : "Giáo viên chuyên môn"}</p></div>
        </div>
        <button
          type="button"
          onClick={goToPublicSite}
          className="mt-3.5 mb-2 flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-white/25 bg-white/12 px-3.5 py-2.5 font-display text-xs font-extrabold text-white transition hover:bg-white/22 hover:border-white/40"
        >
          <span className="flex items-center gap-2">
            <Globe size={15} className="text-[#ffe27a]" />
            <span>Xem website công khai</span>
          </span>
          <ExternalLink size={13} className="text-white/75" />
        </button>
        <nav
          data-tour="tour-sidebar-nav"
          className="mt-3 grid grid-cols-2 gap-1.5 lg:block"
          aria-label="Chức năng quản trị"
        >
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => {
                setTab(key);
                setNotice("");
                setError("");
              }}
              className={`mb-1 flex min-w-0 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left font-display text-sm font-extrabold transition-all lg:w-full ${tab === key ? "bg-white text-[#c81e30] shadow-[0_4px_0_rgba(159,27,42,0.35)]" : "text-white/85 hover:bg-white/14 hover:text-white"}`}
            >
              <Icon size={18} />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </nav>
        <div className="mt-6 flex items-center justify-between gap-2 border-t border-white/20 pt-4 lg:mt-auto">
          <button
            type="button"
            data-tour="tour-help-trigger"
            onClick={startGuidedTour}
            title="Hướng dẫn sử dụng (Spotlight Tour)"
            aria-label="Hướng dẫn sử dụng"
            className="flex min-h-10 items-center gap-2 rounded-2xl border-2 border-white/20 bg-white/12 px-3 py-2 font-display text-xs font-extrabold text-white transition hover:border-[#ffe27a]/60 hover:bg-white/20"
          >
            <CircleHelp size={17} className="text-[#ffe27a]" />
            <span>Hướng dẫn</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              if (typeof window !== "undefined") {
                window.sessionStorage.removeItem("bp_allow_public_view");
              }
              await fetch(`${api}/auth/logout`, {
                method: "POST",
                credentials: "include",
              });
              router.replace("/dang-nhap");
            }}
            className="flex min-h-10 items-center gap-2 rounded-2xl px-3 py-2 font-display text-xs font-extrabold text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <LogOut size={16} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
      <div className="workspace-main px-5 py-7 md:px-9 md:py-8">
        <div className="mx-auto max-w-[1400px]">
          <div className="workspace-topbar mb-7">
            <div><h1 className="workspace-title">{nav.find((item) => item[0] === tab)?.[1]}</h1><p className="workspace-subtitle">{tab === "overview" ? "Theo dõi nội dung, học viên và các việc cần xử lý trong một nơi." : tab === "students" ? "Tra cứu từng học viên, số đề đã luyện, phân tích điểm mạnh yếu và lịch sử làm bài." : tab === "exams" ? "Tạo đề từ PDF, rà soát câu hỏi và quản lý trạng thái xuất bản." : tab === "attempts" ? "Theo dõi tiến độ, kết quả tự động và các câu đang chờ chấm tay." : tab === "materials" ? "Tổ chức học liệu theo cấp học, danh mục và trạng thái duyệt." : "Xử lý thông tin mới và cập nhật trạng thái liên hệ."}</p></div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <NotificationBell />
              <button
                type="button"
                onClick={() => {
                  const current = readThemeMode();
                  const next: ThemeMode = current === "dark" ? "light" : "dark";
                  setThemeMode(next);
                  applyThemeMode(next);
                }}
                title="Đổi giao diện Sáng / Tối"
                aria-label="Đổi giao diện Sáng / Tối"
                className="btn-outline inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold"
              >
                {themeMode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
                <span className="hidden xl:inline">{themeMode === "dark" ? "Sáng" : "Tối"}</span>
              </button>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                title="Đổi mật khẩu tài khoản"
                className="btn-outline inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold"
              >
                <KeyRound size={15} />
                <span className="hidden sm:inline">Đổi mật khẩu</span>
              </button>
              <button
                type="button"
                onClick={startGuidedTour}
                title="Mở hướng dẫn sử dụng từng bước"
                className="btn-outline inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold"
              >
                <CircleHelp size={15} />
                <span>Hướng dẫn</span>
              </button>
              <button
                type="button"
                onClick={goToPublicSite}
                className="btn-outline hidden sm:inline-flex min-h-9 items-center gap-1.5 px-3 text-xs font-bold"
              >
                <Globe size={14} />
                <span>Trang chủ</span>
              </button>
              <span className="status-dot hidden lg:inline-flex rounded-full border border-[var(--line)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-bold text-emerald-700">Hoạt động</span>
            </div>
          </div>
          {notice && (
            <p
              role="status"
              className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"
            >
              {notice}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mb-5 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-800"
            >
              {error}
            </p>
          )}
          {tab === "overview" && (
            <div className="space-y-6">
              <div data-tour="tour-overview-kpis" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Summary
                  value={exams.length}
                  label="Đề luyện tập"
                  subtext={`${exams.filter((e) => e.status === "PUBLISHED").length} xuất bản · ${exams.filter((e) => e.status !== "PUBLISHED").length} nháp/chờ duyệt`}
                />
                <Summary
                  value={attempts.length}
                  label="Tổng lượt làm đề"
                  subtext={`${submittedOrGradedAttempts.length} đã nộp · ${draftAttempts.length} đang làm`}
                />
                <Summary
                  value={pendingGradingAttempts.length}
                  label="Bài chờ chấm tay"
                  subtext={pendingGradingAttempts.length > 0 ? "Cần giáo viên chấm điểm tự luận" : "Đã chấm hết bài nộp"}
                  highlight={pendingGradingAttempts.length > 0 ? "warning" : "normal"}
                />
                <Summary
                  value={avgScoreScale10}
                  label="Điểm TB (Thang 10)"
                  subtext={scoredScale10List.length > 0 ? `Tính trên ${scoredScale10List.length} bài đã nộp` : "Chưa có bài hoàn thành"}
                />
                <Summary
                  value={`${activeStudentCount}/${students.length}`}
                  label="Học viên luyện đề"
                  subtext={`${students.length} tài khoản học viên trong hệ thống`}
                />
                <Summary
                  value={
                    role === "ADMIN"
                      ? applications.filter((item) => item.status === "NEW").length
                      : sources.length
                  }
                  label={role === "ADMIN" ? "Hồ sơ mới" : "PDF nguồn"}
                  subtext={`${materials.length} tài liệu học tập`}
                />
              </div>

              <div className="workspace-panel grid gap-7 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
                <div>
                  <h2 className="text-xl font-bold text-[#092b4c]">Bắt đầu công việc</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">
                    Giáo viên tải PDF, chọn trang, nhập đáp án và gửi duyệt. Admin
                    kiểm tra lại PDF, đáp án rồi xuất bản. Tài liệu cũng cần duyệt
                    trước khi hiển thị công khai.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 md:justify-end">
                  <button
                    className="btn-primary"
                    onClick={() => setTab("exams")}
                  >
                    Tạo đề luyện tập
                  </button>
                  <button
                    className="btn-outline"
                    onClick={() => setTab("students")}
                  >
                    Xem tiến độ học viên
                  </button>
                  <button
                    className="btn-outline"
                    onClick={() => setTab("materials")}
                  >
                    Đăng tài liệu
                  </button>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="soft-card p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#092b4c]">
                        Bài nộp cần chấm điểm ngay
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Các bài có câu tự luận hoặc viết lại câu đang chờ giáo viên chấm tay.
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${pendingGradingAttempts.length > 0 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}>
                      {pendingGradingAttempts.length} bài chờ
                    </span>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {pendingGradingAttempts.slice(0, 5).map((item) => (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 text-sm">
                        <div className="min-w-0">
                          <strong className="block truncate text-[#092b4c]">
                            {item.user?.fullName || item.participantName || "Khách"}
                          </strong>
                          <span className="block truncate text-xs text-slate-600">
                            {item.exam.title} · Còn {item.pending} câu chờ chấm
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedAttempt(item.id)}
                          className="btn-primary min-h-9 shrink-0 px-3 text-xs"
                        >
                          Chấm ngay
                        </button>
                      </div>
                    ))}
                    {pendingGradingAttempts.length === 0 && (
                      <div className="rounded-xl bg-emerald-50/70 p-4 text-sm text-emerald-800">
                        Tất cả các bài đã nộp đều được chấm điểm đầy đủ.
                      </div>
                    )}
                  </div>
                </section>

                <section className="soft-card p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#092b4c]">
                        Hoạt động học viên gần đây
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Các lượt làm đề mới nhất của học viên và khách trên hệ thống.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("attempts")}
                      className="text-xs font-bold text-[#123d68] underline underline-offset-4"
                    >
                      Xem tất cả ({attempts.length})
                    </button>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {attempts.slice(0, 5).map((item) => {
                      const totalEarned = item.earned + item.manualEarned;
                      const totalPossible = item.possible + item.manualPossible;
                      const scale10 = totalPossible > 0 ? ((totalEarned / totalPossible) * 10).toFixed(1) : null;
                      const matchedStudent = students.find(
                        (s) => (item.user?.email && s.email === item.user.email) || (item.userId && s.id === item.userId),
                      );
                      return (
                        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-sm">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {matchedStudent ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedStudentId(matchedStudent.id)}
                                  className="font-bold text-[#092b4c] hover:text-[#d91f2a] hover:underline"
                                >
                                  {item.user?.fullName || matchedStudent.fullName}
                                </button>
                              ) : (
                                <strong className="text-[#092b4c]">
                                  {item.user?.fullName || item.participantName || "Khách"}
                                </strong>
                              )}
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${item.status === "GRADED" ? "bg-emerald-50 text-emerald-700" : item.status === "SUBMITTED" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>
                                {item.status === "DRAFT" ? "Đang làm" : statusLabels[item.status]}
                              </span>
                            </div>
                            <span className="mt-0.5 block truncate text-xs text-slate-500">
                              {item.exam.title} · {formatDate(item.updatedAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            {item.status !== "DRAFT" && scale10 && (
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-[#092b4c]">
                                {scale10}/10
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedAttempt(item.id)}
                              className="btn-outline min-h-8 px-2.5 text-xs"
                            >
                              Chi tiết
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {attempts.length === 0 && (
                      <p className="text-sm text-slate-500">Chưa có lượt làm đề nào được ghi nhận.</p>
                    )}
                  </div>
                </section>
              </div>

              <section className="soft-card p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#092b4c]">
                      Thống kê hiệu suất theo Đề thi
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Theo dõi số lượng học sinh tham gia, điểm trung bình (quy đổi thang 10) và tỷ lệ hoàn thành của từng đề.
                    </p>
                  </div>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                        <th className="py-3 pr-4 font-bold">Tên đề thi</th>
                        <th className="px-3 py-3 font-bold">Trạng thái</th>
                        <th className="px-3 py-3 font-bold text-center">Số câu</th>
                        <th className="px-3 py-3 font-bold text-center">Lượt làm bài</th>
                        <th className="px-3 py-3 font-bold text-center">Điểm TB (Thang 10)</th>
                        <th className="px-3 py-3 font-bold text-center">Cao / Thấp nhất</th>
                        <th className="py-3 pl-3 font-bold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {exams.map((exam) => {
                        const examAttempts = attempts.filter((a) => a.exam.id === exam.id);
                        const finished = examAttempts.filter((a) => a.status !== "DRAFT");
                        const pendingCount = examAttempts.filter((a) => a.status === "SUBMITTED").length;
                        const scores10 = finished
                          .map((a) => {
                            const p = a.possible + a.manualPossible;
                            const e = a.earned + a.manualEarned;
                            return p > 0 ? (e / p) * 10 : null;
                          })
                          .filter((v): v is number => v !== null);
                        const avg10 = scores10.length > 0 ? (scores10.reduce((s, v) => s + v, 0) / scores10.length).toFixed(1) : "—";
                        const max10 = scores10.length > 0 ? Math.max(...scores10).toFixed(1) : "—";
                        const min10 = scores10.length > 0 ? Math.min(...scores10).toFixed(1) : "—";

                        return (
                          <tr key={exam.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 pr-4">
                              <strong className="block text-[#092b4c]">{exam.title}</strong>
                              <span className="text-xs text-slate-500">{gradeLabel(exam.grade)}</span>
                            </td>
                            <td className="px-3 py-3.5">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${exam.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : exam.status === "REVIEW" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                                {statusLabels[exam.status] || exam.status}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-center font-semibold tabular-nums text-slate-700">
                              {exam.questions.length}
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <strong className="tabular-nums text-[#092b4c]">{examAttempts.length}</strong>
                              <span className="block text-[11px] text-slate-500">
                                {finished.length} nộp · {examAttempts.length - finished.length} nháp
                                {pendingCount > 0 ? ` · ${pendingCount} chờ chấm` : ""}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold tabular-nums ${scores10.length > 0 ? "bg-blue-50 text-[#123d68]" : "text-slate-400"}`}>
                                {avg10}{scores10.length > 0 ? " / 10" : ""}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-center text-xs font-semibold tabular-nums text-slate-600">
                              {scores10.length > 0 ? `${max10} / ${min10}` : "—"}
                            </td>
                            <td className="py-3.5 pl-3 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAttemptExamFilter(exam.id);
                                    setAnalyticsExamId(exam.id);
                                    setTab("attempts");
                                  }}
                                  className="btn-outline min-h-8 px-2.5 text-xs"
                                >
                                  Xem bài làm ({examAttempts.length})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedExam(exam.id)}
                                  className="btn-outline min-h-8 px-2.5 text-xs"
                                >
                                  Câu hỏi
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {exams.length === 0 && (
                    <p className="py-4 text-center text-sm text-slate-500">Chưa có đề luyện tập nào.</p>
                  )}
                </div>
              </section>

              {role === "ADMIN" && recognitionLearning && (
                <section className="workspace-panel p-6 md:p-8" aria-labelledby="recognition-learning-title">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 id="recognition-learning-title" className="text-lg font-bold text-[#092b4c]">
                        Dữ liệu cải thiện nhận diện đề
                      </h2>
                      <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                        Mỗi câu giáo viên sửa hoặc xóa được lưu làm mẫu có kiểm soát. Hệ thống chỉ tự áp dụng lại khi nhận đúng tệp và đúng nội dung gốc.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                      <span className="text-slate-500">
                        {recognitionLearning.lastCorrectionAt
                          ? `Cập nhật gần nhất ${new Date(recognitionLearning.lastCorrectionAt).toLocaleDateString("vi-VN")}`
                          : "Chưa có bản sửa được ghi nhận"}
                      </span>
                      <a
                        href={`${api}/staff/content/recognition-learning/export`}
                        className="text-[#123d68] underline underline-offset-4"
                      >
                        Tải bộ mẫu JSONL
                      </a>
                    </div>
                  </div>
                  <dl className="mt-5 grid gap-px overflow-hidden rounded-xl bg-slate-200 sm:grid-cols-4">
                    <div className="bg-white px-4 py-4">
                      <dt className="text-xs font-semibold text-slate-500">Mẫu đã tích lũy</dt>
                      <dd className="mt-1 text-xl font-extrabold tabular-nums text-[#092b4c]">{recognitionLearning.corrections}</dd>
                    </div>
                    <div className="bg-white px-4 py-4">
                      <dt className="text-xs font-semibold text-slate-500">Câu đã sửa</dt>
                      <dd className="mt-1 text-xl font-extrabold tabular-nums text-[#092b4c]">{recognitionLearning.updated}</dd>
                    </div>
                    <div className="bg-white px-4 py-4">
                      <dt className="text-xs font-semibold text-slate-500">Nhận diện nhầm đã loại</dt>
                      <dd className="mt-1 text-xl font-extrabold tabular-nums text-[#092b4c]">{recognitionLearning.deleted}</dd>
                    </div>
                    <div className="bg-white px-4 py-4">
                      <dt className="text-xs font-semibold text-slate-500">Tệp có phản hồi</dt>
                      <dd className="mt-1 text-xl font-extrabold tabular-nums text-[#092b4c]">{recognitionLearning.sourceFiles}</dd>
                    </div>
                  </dl>
                </section>
              )}
            </div>
          )}
          {tab === "students" && (
            <div data-tour="tour-students-panel">
              <StudentsAnalyticsView
                students={students}
                attempts={attempts}
                search={studentSearch}
                onSearchChange={setStudentSearch}
                filterMode={studentFilterMode}
                onFilterModeChange={setStudentFilterMode}
                onSelectStudent={(id) => setSelectedStudentId(id)}
                onSelectAttempt={(id) => setSelectedAttempt(id)}
              />
            </div>
          )}
          {tab === "exams" && (
            <div className="space-y-5">
              <div className="soft-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#092b4c]">
                      Quản lý Đề luyện tập & Kho tệp nguồn
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm text-slate-500">
                      Danh sách đề thi được ưu tiên hiển thị ngay đầu trang. Nhấn nút bên phải để mở hộp thoại tải tệp nguồn (PDF, Word, Excel, Ảnh) hoặc tạo đề luyện tập mới.
                    </p>
                    {storage && (
                      <div
                        className="mt-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs text-slate-600"
                        aria-label="Dung lượng kho tệp"
                      >
                        <strong className="text-[#092b4c]">Kho tệp:</strong>
                        <span>
                          {(storage.usedBytes / 1024 / 1024).toFixed(1)} MB /{" "}
                          {(storage.quotaBytes / 1024 / 1024 / 1024).toFixed(1)} GB
                        </span>
                        <span>·</span>
                        <span>
                          {sources.filter((s) => s.status === "READY").length}/{sources.length} tệp sẵn sàng
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-tour="tour-exam-sources-btn"
                      onClick={() => setSourceModalOpen(true)}
                      className="btn-outline inline-flex min-h-10 items-center gap-2 px-4 text-xs font-bold"
                    >
                      <FolderOpen size={16} />
                      <span>Kho tệp nguồn ({sources.length})</span>
                    </button>
                    <button
                      type="button"
                      data-tour="tour-exam-create-btn"
                      onClick={() => setCreateExamModalOpen(true)}
                      className="btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-xs font-bold"
                    >
                      <Plus size={16} />
                      <span>Tạo đề luyện tập mới</span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-[1fr_auto]">
                  <label className="relative block">
                    <span className="sr-only">Tìm kiếm đề luyện tập</span>
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      value={examSearch}
                      onChange={(event) => setExamSearch(event.target.value)}
                      placeholder="Tìm nhanh theo tên đề, khối lớp hoặc tên tệp nguồn..."
                      className="field-control pl-10 pr-3 py-2.5 text-sm"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["ALL", `Tất cả (${exams.length})`],
                        [
                          "PUBLISHED",
                          `Đã xuất bản (${exams.filter((e) => e.status === "PUBLISHED").length})`,
                        ],
                        [
                          "REVIEW",
                          `Chờ duyệt (${exams.filter((e) => e.status === "REVIEW").length})`,
                        ],
                        [
                          "DRAFT",
                          `Bản nháp (${exams.filter((e) => e.status === "DRAFT").length})`,
                        ],
                      ] as const
                    ).map(([statusKey, label]) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setExamStatusFilter(statusKey)}
                        className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                          examStatusFilter === statusKey
                            ? "bg-[#123d68] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div data-tour="tour-exam-list" className="soft-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[#092b4c]">
                    Danh sách đề luyện tập ({exams.length})
                  </h2>
                  <a
                    href={`${api}/staff/content/exam-template`}
                    download="hannah-tool-exam-template.xlsx"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#123d68] hover:underline"
                  >
                    <Download className="size-3.5" />
                    Tải file mẫu Excel chuẩn (.xlsx)
                  </a>
                </div>
                {!exams.length && (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-8 text-center">
                    <p className="text-sm text-slate-500">Chưa có đề luyện tập nào.</p>
                    <div className="mt-3 flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSourceModalOpen(true)}
                        className="btn-outline min-h-9 px-3 text-xs"
                      >
                        1. Tải tệp nguồn
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreateExamModalOpen(true)}
                        className="btn-primary min-h-9 px-3 text-xs"
                      >
                        2. Tạo đề mới
                      </button>
                    </div>
                  </div>
                )}
                {(() => {
                  const q = examSearch.trim().toLocaleLowerCase("vi");
                  const filteredExams = exams.filter((exam) => {
                    if (examStatusFilter !== "ALL" && exam.status !== examStatusFilter)
                      return false;
                    if (q) {
                      const titleMatch = exam.title.toLocaleLowerCase("vi").includes(q);
                      const fileMatch = exam.source.fileName
                        .toLocaleLowerCase("vi")
                        .includes(q);
                      const gradeMatch = gradeLabel(exam.grade)
                        .toLocaleLowerCase("vi")
                        .includes(q);
                      if (!titleMatch && !fileMatch && !gradeMatch) return false;
                    }
                    return true;
                  });
                  return (
                    <div className="mt-4 space-y-3">
                      {filteredExams.map((exam) => (
                        <article
                          key={exam.id}
                          className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-bold text-[#092b4c]">
                                {exam.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-500">
                                {gradeLabel(exam.grade)} ·{" "}
                                {exam.source.mimeType === "application/pdf"
                                  ? `Trang ${exam.startPage}–${exam.endPage}`
                                  : exam.source.fileName}{" "}
                                · {exam.questions.length} câu web ·{" "}
                                {statusLabels[exam.status]}
                              </p>
                              {exam.extractionStatus === "READY" && (
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                      exam.extractionProvider === "GEMINI"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : exam.extractionProvider === "LOCAL_FALLBACK"
                                          ? "bg-amber-50 text-amber-800"
                                          : "bg-slate-100 text-slate-600"
                                    }`}
                                    title={
                                      exam.extractionProvider === "GEMINI"
                                        ? `${exam.aiModel || "Gemini"} · ${exam.aiInputTokens || 0} token vào · ${exam.aiOutputTokens || 0} token ra`
                                        : exam.aiFallbackReason || undefined
                                    }
                                  >
                                    {exam.extractionProvider === "GEMINI"
                                      ? "Gemini hỗ trợ"
                                      : exam.extractionProvider === "LOCAL_FALLBACK"
                                        ? "Dự phòng nội bộ"
                                        : "Nhận diện nội bộ"}
                                  </span>
                                  <span
                                    className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                      exam.showAnswers !== false
                                        ? "bg-blue-50 text-blue-700"
                                        : "bg-amber-50 text-amber-800"
                                    }`}
                                  >
                                    {exam.showAnswers !== false
                                      ? "Hiện đáp án sau nộp"
                                      : "Đang ẩn đáp án"}
                                  </span>
                                </div>
                              )}
                              {exam.extractionStatus !== "READY" && (
                                <p
                                  className={`mt-2 text-xs font-bold ${
                                    exam.extractionStatus === "FAILED"
                                      ? "text-red-700"
                                      : "text-blue-700"
                                  }`}
                                >
                                  {exam.extractionStatus === "FAILED"
                                    ? "Trích xuất lỗi — có thể thử lại hoặc nhập câu thủ công"
                                    : `Đang xử lý câu hỏi · ${exam.extractionProgress}%`}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={`${api}/staff/content/exams/${exam.id}/file`}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-outline min-h-9 px-3"
                              >
                                {exam.source.mimeType === "application/pdf"
                                  ? "Xem PDF"
                                  : "Mở tệp nguồn"}
                              </a>
                              <button
                                disabled={
                                  busy ||
                                  exam.extractionStatus === "QUEUED" ||
                                  exam.extractionStatus === "PROCESSING"
                                }
                                onClick={() => setSelectedExam(exam.id)}
                                className="btn-outline min-h-9 px-3"
                              >
                                Duyệt câu hỏi
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setEditingExamId(exam.id)}
                                className="btn-outline min-h-9 px-3"
                              >
                                Sửa thông tin & Audio
                              </button>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  patch(
                                    `/staff/content/exams/${exam.id}/answer-visibility`,
                                    { showAnswers: exam.showAnswers === false },
                                    exam.showAnswers === false
                                      ? "Đã công bố đáp án chi tiết cho học viên."
                                      : "Đã ẩn đáp án chi tiết đối với học viên.",
                                  )
                                }
                                className="btn-outline min-h-9 px-3"
                              >
                                {exam.showAnswers === false
                                  ? "Công bố đáp án"
                                  : "Ẩn đáp án"}
                              </button>
                              <a
                                href={`${api}/staff/content/exams/${exam.id}/export-excel`}
                                className="btn-outline min-h-9 px-3"
                                title="Xuất đề này ra file Excel chuẩn để chỉnh nhanh hoặc sao lưu"
                              >
                                Xuất Excel
                              </a>
                              {exam.status !== "PUBLISHED" && (
                                <button
                                  disabled={
                                    busy ||
                                    exam.extractionStatus === "QUEUED" ||
                                    exam.extractionStatus === "PROCESSING"
                                  }
                                  onClick={() =>
                                    action(
                                      () =>
                                        request(
                                          `/staff/content/exams/${exam.id}/extract`,
                                          { method: "POST" },
                                        ),
                                      "Đã đưa yêu cầu trích xuất lại vào hàng đợi nền.",
                                    )
                                  }
                                  className="btn-outline min-h-9 px-3"
                                >
                                  Trích xuất lại
                                </button>
                              )}
                              {exam.status !== "PUBLISHED" &&
                                (role === "ADMIN" || exam.status === "DRAFT") && (
                                  <button
                                    disabled={
                                      busy || exam.extractionStatus !== "READY"
                                    }
                                    onClick={() => {
                                      const missingAns = exam.questions.filter(
                                        (q) => q.kind !== "ESSAY" && !q.answer?.trim(),
                                      ).length;
                                      const brokenOpts = exam.questions.filter(
                                        (q) =>
                                          (q.kind === "SINGLE_CHOICE" ||
                                            q.kind === "MULTIPLE_CHOICE") &&
                                          (!Array.isArray(q.options) || q.options.length < 2),
                                      ).length;
                                      if (missingAns > 0 || brokenOpts > 0) {
                                        const issues = [
                                          missingAns > 0 ? `${missingAns} câu thiếu đáp án đúng` : "",
                                          brokenOpts > 0 ? `${brokenOpts} câu trắc nghiệm thiếu lựa chọn A–D` : "",
                                        ]
                                          .filter(Boolean)
                                          .join(" và ");
                                        if (
                                          !window.confirm(
                                            `Cảnh báo chất lượng đề "${exam.title}": hiện còn ${issues}.\n\nNếu ${role === "ADMIN" ? "xuất bản" : "gửi duyệt"} ngay, học sinh nộp bài sẽ không được chấm tự động các câu thiếu đáp án. Bạn vẫn muốn tiếp tục?`,
                                          )
                                        ) {
                                          return;
                                        }
                                      }
                                      void patch(
                                        `/staff/content/exams/${exam.id}/status`,
                                        {
                                          status:
                                            role === "ADMIN"
                                              ? "PUBLISHED"
                                              : "REVIEW",
                                        },
                                        role === "ADMIN"
                                          ? "Đã xuất bản đề."
                                          : "Đã gửi đề chờ admin duyệt.",
                                      );
                                    }}
                                    className="btn-primary min-h-9 px-3"
                                  >
                                    {role === "ADMIN" ? "Xuất bản" : "Gửi duyệt"}
                                  </button>
                                )}
                              {exam.status === "REVIEW" && (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    patch(
                                      `/staff/content/exams/${exam.id}/status`,
                                      { status: "DRAFT" },
                                      role === "ADMIN"
                                        ? "Đã trả đề về bản nháp cho giáo viên chỉnh sửa."
                                        : "Đã rút đề về bản nháp.",
                                    )
                                  }
                                  className="btn-outline min-h-9 px-3"
                                >
                                  {role === "ADMIN"
                                    ? "Trả về bản nháp"
                                    : "Rút về bản nháp"}
                                </button>
                              )}
                              {role === "ADMIN" && exam.status === "PUBLISHED" && (
                                <button
                                  onClick={() =>
                                    patch(
                                      `/staff/content/exams/${exam.id}/status`,
                                      { status: "DRAFT" },
                                      "Đã gỡ đề về bản nháp.",
                                    )
                                  }
                                  className="btn-outline min-h-9 px-3"
                                >
                                  Gỡ đề
                                </button>
                              )}
                            </div>
                          </div>
                          {(exam.extractionStatus === "QUEUED" ||
                            exam.extractionStatus === "PROCESSING") && (
                            <div
                              className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
                              role="progressbar"
                              aria-label={`Tiến độ trích xuất ${exam.title}`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={exam.extractionProgress}
                            >
                              <div
                                className="h-full rounded-full bg-[#123d68] transition-[width] duration-500"
                                style={{ width: `${exam.extractionProgress}%` }}
                              />
                            </div>
                          )}
                          {exam.extractionError && (
                            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
                              {exam.extractionError}
                            </p>
                          )}
                          {Array.isArray(exam.extractionWarnings) &&
                            exam.extractionWarnings.length > 0 && (
                              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                                Lưu ý trích xuất:{" "}
                                {exam.extractionWarnings.join(" · ")}
                              </p>
                            )}
                        </article>
                      ))}
                      {exams.length > 0 && filteredExams.length === 0 && (
                        <p className="py-6 text-center text-sm text-slate-500">
                          Không tìm thấy đề luyện tập nào khớp với bộ lọc.
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Modal 1: Kho tệp nguồn & Tải tệp lên */}
                <Modal
                  open={sourceModalOpen}
                  size="lg"
                  title="1. Tải tệp đề nguồn một lần"
                  description="Nhận PDF, DOCX, Excel mẫu, JPG và PNG. Có thể chọn nhiều ảnh để ghép thành một đề. Tệp được quét mã độc và xử lý nền; tối đa 15 MB/tệp, 50 MB/lượt ảnh."
                  onClose={() => setSourceModalOpen(false)}
                >
                  <div className="space-y-5">
                    {storage && (
                      <div
                        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600"
                        aria-label="Dung lượng kho tệp"
                      >
                        <strong className="text-[#092b4c]">Kho tệp</strong>
                        <span>
                          {(storage.usedBytes / 1024 / 1024).toFixed(1)} MB /{" "}
                          {(storage.quotaBytes / 1024 / 1024 / 1024).toFixed(1)} GB
                        </span>
                        <span>
                          {storage.sources} đề nguồn · {storage.materials} tài liệu
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/80 to-slate-50 p-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#123d68] text-white">
                          <FileSpreadsheet className="size-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#092b4c]">
                            Mẫu Excel nhập đề thi chuẩn hóa
                          </p>
                          <p className="text-xs text-slate-500">
                            Gồm sheet hướng dẫn chi tiết, 5 câu mẫu (ngữ âm, từ vựng, ngữ pháp, viết lại câu, hình ảnh) và khớp đáp án 100%.
                          </p>
                        </div>
                      </div>
                      <a
                        href={`${api}/staff/content/exam-template`}
                        download="mau-nhap-de-thi.xlsx"
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-[#123d68] shadow-sm transition hover:bg-blue-50"
                      >
                        <Download className="size-4" />
                        Tải file mẫu Excel (.xlsx)
                      </a>
                    </div>

                    <form
                      onSubmit={sourceUpload}
                      className="flex flex-wrap items-end gap-3"
                    >
                      <label className="min-w-72 flex-1 text-sm font-semibold">
                        <span className="block">Chọn tệp đề</span>
                        <span className="field-control mt-2 flex min-h-12 cursor-pointer items-center gap-3 p-2">
                          <span className="rounded-lg bg-[#123d68] px-3 py-2 text-xs font-bold text-white">
                            Chọn tệp
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-normal text-slate-600">
                            {sourceFileNames.length === 0
                              ? "Chưa chọn tệp"
                              : sourceFileNames.length === 1
                                ? sourceFileNames[0]
                                : `${sourceFileNames.length} ảnh đã chọn`}
                          </span>
                        </span>
                        <input
                          type="file"
                          name="file"
                          accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                          multiple
                          required
                          className="sr-only"
                          onChange={(event) =>
                            setSourceFileNames(
                              Array.from(event.target.files || []).map(
                                (file) => file.name,
                              ),
                            )
                          }
                        />
                      </label>
                      <button
                        disabled={busy}
                        className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busy ? "Đang tải lên..." : "Tải lên"}
                      </button>
                    </form>

                    {sources.length > 0 ? (
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 text-sm text-slate-600">
                        {sources.map((source) => (
                          <div key={source.id} className="py-3.5">
                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                              <span className="min-w-0 break-words font-semibold text-[#092b4c]">
                                {source.fileName}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  source.status === "READY"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : source.status === "FAILED" ||
                                        source.status === "QUARANTINED"
                                      ? "bg-red-50 text-red-700"
                                      : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {source.statusMessage ||
                                  sourceStatusLabels[source.status]}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500">
                              <span>
                                {source.mimeType === "application/pdf"
                                  ? `${source.pageCount} trang`
                                  : "Nhập toàn bộ tệp"}
                              </span>
                              <span>
                                {(source.sizeBytes / 1024 / 1024).toFixed(1)} MB
                              </span>
                            </div>
                            {source.status !== "READY" &&
                              source.status !== "FAILED" &&
                              source.status !== "QUARANTINED" && (
                                <div
                                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                                  role="progressbar"
                                  aria-valuenow={source.progress}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-label={`Tiến độ xử lý ${source.fileName}`}
                                >
                                  <div
                                    className="h-full rounded-full bg-[#123d68] transition-[width] duration-500"
                                    style={{ width: `${source.progress}%` }}
                                  />
                                </div>
                              )}
                            {source.lastError && (
                              <p className="mt-2 text-xs leading-5 text-red-700">
                                {source.lastError}
                              </p>
                            )}
                            <div className="mt-2.5 flex flex-wrap items-center gap-3">
                              {source.status === "READY" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSourceId(source.id);
                                    setCreateExamMode("SOURCE");
                                    setSourceModalOpen(false);
                                    setCreateExamModalOpen(true);
                                  }}
                                  className="text-xs font-extrabold text-[#123d68] underline underline-offset-4"
                                >
                                  Tạo đề từ tệp này →
                                </button>
                              )}
                              {(source.status === "FAILED" ||
                                source.status === "QUARANTINED") && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="text-xs font-bold text-[#123d68] underline underline-offset-4"
                                  onClick={() =>
                                    action(
                                      () =>
                                        request(
                                          `/staff/content/sources/${source.id}/retry`,
                                          { method: "POST" },
                                        ),
                                      "Đã đưa tệp vào hàng đợi xử lý lại.",
                                    )
                                  }
                                >
                                  Thử lại
                                </button>
                              )}
                              {source._count.exams === 0 ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  className="text-xs font-bold text-red-700 underline underline-offset-4"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Xóa tệp “${source.fileName}”? Thao tác này không thể hoàn tác.`,
                                      )
                                    )
                                      void action(
                                        () =>
                                          request(
                                            `/staff/content/sources/${source.id}`,
                                            { method: "DELETE" },
                                          ),
                                        "Đã xóa tệp nguồn không còn sử dụng.",
                                      );
                                  }}
                                >
                                  Xóa tệp
                                </button>
                              ) : (
                                <span className="text-xs text-slate-500">
                                  Đang dùng cho {source._count.exams} đề
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">
                        Chưa có tệp nguồn nào trong kho.
                      </p>
                    )}
                  </div>
                </Modal>

                {/* Modal 2: Tạo đề luyện tập mới (1 bước trực tiếp / Kho tệp / Dán nhanh) */}
                <Modal
                  open={createExamModalOpen}
                  size="lg"
                  title="Tạo đề luyện tập mới"
                  description="Nhập trực tiếp 1 bước từ Excel / Word / PDF (khuyên dùng), lấy từ kho tệp đã tải hoặc dán văn bản đề thi."
                  onClose={() => setCreateExamModalOpen(false)}
                >
                  <div className="mb-4 flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1.5">
                    <button
                      type="button"
                      onClick={() => setCreateExamMode("DIRECT_FILE")}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                        createExamMode === "DIRECT_FILE"
                          ? "bg-white text-[#092b4c] shadow-sm"
                          : "text-slate-600 hover:text-[#092b4c]"
                      }`}
                    >
                      📄 Nhập file trực tiếp (1 bước)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateExamMode("SOURCE")}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                        createExamMode === "SOURCE"
                          ? "bg-white text-[#092b4c] shadow-sm"
                          : "text-slate-600 hover:text-[#092b4c]"
                      }`}
                    >
                      Từ kho tệp đã tải
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateExamMode("QUICK_TEXT")}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                        createExamMode === "QUICK_TEXT"
                          ? "bg-white text-[#092b4c] shadow-sm"
                          : "text-slate-600 hover:text-[#092b4c]"
                      }`}
                    >
                      ⚡ Dán nhanh văn bản
                    </button>
                  </div>

                  {createExamMode === "DIRECT_FILE" ? (
                    <form
                      onSubmit={importExamDirect}
                      className="grid gap-4 md:grid-cols-2"
                    >
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-5 text-emerald-950 md:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold">
                            3 cửa nhập chuẩn hóa (hỗ trợ đoạn văn điền từ Cloze, gạch chân & lời giải)
                          </span>
                          <a
                            href={`${api}/staff/content/exam-template`}
                            download="hannah-tool-exam-template.xlsx"
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#123d68] shadow-xs ring-1 ring-emerald-200 hover:bg-emerald-50"
                          >
                            <Download className="size-3.5" />
                            Tải mẫu Excel chuẩn (.xlsx)
                          </a>
                        </div>
                        <p className="mt-1.5 text-emerald-900/90">
                          • <strong>Excel (.xlsx)</strong>: nhập tức thì 100% chuẩn cấu trúc, gộp đoạn văn chung bằng cột <code>Mã bài đọc</code> (P1, P2...).<br />
                          • <strong>Word (.docx) & PDF</strong>: trích xuất 1 lượt duy nhất (≤12 trang/lượt, không lặp câu), tự giữ <code>(1) _____</code> cho bài điền từ đoạn văn và phần gạch chân.
                        </p>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-[#092b4c]">
                          Chọn tệp đề thi (.xlsx, .docx hoặc .pdf)
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 px-4 py-4 transition hover:border-[#123d68]/60 hover:bg-slate-50">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-[#092b4c]">
                                {directFile
                                  ? directFile.name
                                  : "Nhấn để chọn file Excel (.xlsx), Word (.docx) hoặc PDF"}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {probingDirectFile
                                  ? "Đang kiểm tra tệp và đếm số trang..."
                                  : directProbe
                                    ? directProbe.extension === "pdf"
                                      ? `PDF hợp lệ · ${directProbe.pageCount} trang · ${(directFile ? (directFile.size / 1024 / 1024).toFixed(2) : "0")} MB`
                                      : directProbe.extension === "xlsx"
                                        ? "Bảng Excel chuẩn · Nhập câu hỏi tức thì (< 1 giây)"
                                        : "Tệp Word (.docx) hợp lệ · Giữ định dạng gạch chân & đoạn văn Cloze"
                                    : "Hỗ trợ tối đa 1 file mỗi lượt nhập trực tiếp."}
                              </p>
                            </div>
                            <span className="btn-outline min-h-9 shrink-0 px-3.5 text-xs">
                              {directFile ? "Đổi tệp" : "Chọn tệp"}
                            </span>
                            <input
                              type="file"
                              accept=".xlsx,.docx,.pdf"
                              className="sr-only"
                              onChange={(event) => {
                                const picked = event.target.files?.[0] || null;
                                void handleDirectFilePick(picked);
                              }}
                            />
                          </div>
                        </label>
                      </div>

                      {directProbe?.extension === "pdf" &&
                      directProbe.pageCount > 1 ? (
                        <>
                          <Field
                            name="startPage"
                            label={`Từ trang (tổng ${directProbe.pageCount} trang)`}
                            type="number"
                            min="1"
                            max={String(directProbe.pageCount)}
                            defaultValue="1"
                            required
                          />
                          <Field
                            name="endPage"
                            label="Đến trang (khuyên ≤ 12 trang/đề để trích 1 lượt)"
                            type="number"
                            min="1"
                            max={String(directProbe.pageCount)}
                            defaultValue={String(
                              Math.min(directProbe.pageCount, 12),
                            )}
                            required
                          />
                        </>
                      ) : (
                        <>
                          <input type="hidden" name="startPage" value="1" />
                          <input
                            type="hidden"
                            name="endPage"
                            value={String(directProbe?.pageCount || 1)}
                          />
                        </>
                      )}

                      <label className="text-sm font-semibold">
                        Tên đề
                        <input
                          name="title"
                          required
                          value={directTitle}
                          onChange={(event) => setDirectTitle(event.target.value)}
                          placeholder="Ví dụ: Đề thi thử vào Lớp 10 THPT 2026 - Mã 924"
                          className="field-control mt-2 p-3"
                        />
                      </label>
                      <Field
                        name="summary"
                        label="Mô tả ngắn"
                        placeholder="Ví dụ: 40 câu trắc nghiệm · Có đoạn văn Cloze & Đọc hiểu"
                      />
                      <LevelFields />
                      <label className="text-sm font-semibold">
                        Thời gian làm bài
                        <select
                          name="durationMinutes"
                          defaultValue="60"
                          className="field-control mt-2 p-3"
                        >
                          {[15, 30, 45, 60, 90, 120].map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {minutes} phút
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        name="audioUrl"
                        label="Link Audio bài nghe (không bắt buộc)"
                        placeholder="https://... hoặc /api/public-content/question-media/..."
                      />
                      <label className="text-sm font-semibold md:col-span-2">
                        Transcript / Lời thoại bài nghe (không bắt buộc — chỉ hiện sau khi nộp bài)
                        <textarea
                          name="transcript"
                          className="field-control mt-2 min-h-16 p-3"
                          placeholder="Nhập lời thoại bài nghe (Transcript) nếu là đề nghe..."
                        />
                      </label>
                      <label className="text-sm font-semibold md:col-span-2">
                        Đáp án hàng loạt bổ sung (không bắt buộc — bỏ trống nếu file đã có đáp án)
                        <input
                          name="answerText"
                          className="field-control mt-2 p-3 text-sm"
                          placeholder="Ví dụ: 1:D, 2:A, 3:C"
                        />
                      </label>
                      <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm md:col-span-2">
                        <input
                          type="checkbox"
                          name="showAnswers"
                          defaultChecked
                          className="mt-1 size-4 accent-[#0b3157]"
                        />
                        <span>
                          <strong className="block text-[#092b4c]">
                            Công bố đáp án chi tiết ngay sau khi học viên nộp bài
                          </strong>
                          <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                            Đề sau khi nhập sẽ ở trạng thái Bản nháp để bạn rà soát nhanh trước khi xuất bản cho học sinh.
                          </span>
                        </span>
                      </label>
                      <div className="flex items-center justify-end gap-3 md:col-span-2">
                        <button
                          type="button"
                          onClick={() => setCreateExamModalOpen(false)}
                          className="btn-outline min-h-10 px-4 text-xs"
                        >
                          Đóng
                        </button>
                        <button
                          disabled={busy || probingDirectFile || !directFile}
                          className="btn-primary min-h-10 px-5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {busy
                            ? "Đang nhập đề..."
                            : directProbe?.extension === "xlsx"
                              ? "Nhập đề Excel ngay"
                              : "Nhập đề & Chuẩn hóa AI"}
                        </button>
                      </div>
                    </form>
                  ) : createExamMode === "SOURCE" ? (
                    <>
                      <div className="mb-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                        <span>
                          Chọn tệp đã tải lên ở trạng thái <strong>Sẵn sàng</strong> để bắt đầu tạo đề.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCreateExamModalOpen(false);
                            setSourceModalOpen(true);
                          }}
                          className="font-bold text-[#123d68] underline underline-offset-4"
                        >
                          + Tải tệp nguồn mới
                        </button>
                      </div>
                      <form
                        onSubmit={createExam}
                        className="grid gap-4 md:grid-cols-2"
                      >
                        <label className="text-sm font-semibold md:col-span-2">
                          Tệp nguồn
                          <select
                            name="sourceId"
                            required
                            value={selectedSourceId}
                            onChange={(event) =>
                              setSelectedSourceId(event.target.value)
                            }
                            className="field-control mt-2 p-3"
                          >
                            <option value="">Chọn file</option>
                            {sources
                              .filter((source) => source.status === "READY")
                              .map((source) => (
                                <option key={source.id} value={source.id}>
                                  {source.fileName} (
                                  {source.mimeType === "application/pdf"
                                    ? `${source.pageCount} trang`
                                    : "toàn bộ tệp"}
                                  )
                                </option>
                              ))}
                          </select>
                        </label>
                        <Field name="title" label="Tên đề" required />
                        <Field name="summary" label="Mô tả" />
                        <LevelFields />
                        {selectedSource?.mimeType === "application/pdf" ? (
                          <>
                            <Field
                              name="startPage"
                              label="Từ trang"
                              type="number"
                              min="1"
                              required
                            />
                            <Field
                              name="endPage"
                              label="Đến trang"
                              type="number"
                              min="1"
                              required
                            />
                          </>
                        ) : (
                          <>
                            <input type="hidden" name="startPage" value="1" />
                            <input type="hidden" name="endPage" value="1" />
                            <div className="surface-inset p-4 text-sm leading-6 text-slate-600 md:col-span-2">
                              DOCX, Excel và ảnh được nhập toàn bộ. Với Excel, bạn có thể{" "}
                              <a
                                href={`${api}/staff/content/exam-template`}
                                className="font-bold text-[#123d68] underline underline-offset-4"
                              >
                                tải file mẫu tại đây
                              </a>
                              .
                            </div>
                          </>
                        )}
                        <label className="text-sm font-semibold">
                          Thời gian làm bài
                          <select
                            name="durationMinutes"
                            defaultValue="45"
                            className="field-control mt-2 p-3"
                          >
                            {[15, 30, 45, 60, 90, 120].map((minutes) => (
                              <option key={minutes} value={minutes}>
                                {minutes} phút
                              </option>
                            ))}
                          </select>
                        </label>
                        <Field
                          name="audioUrl"
                          label="Link Audio bài nghe (không bắt buộc)"
                          placeholder="https://... hoặc /api/public-content/question-media/..."
                        />
                        <label className="text-sm font-semibold md:col-span-2">
                          Transcript / Lời thoại bài nghe (không bắt buộc — chỉ hiện sau khi nộp bài)
                          <textarea
                            name="transcript"
                            className="field-control mt-2 min-h-20 p-3"
                            placeholder="Nhập lời thoại bài nghe (Transcript) để học viên đối chiếu sau khi nộp bài..."
                          />
                        </label>
                        <label className="text-sm font-semibold md:col-span-2">
                          Đáp án hàng loạt (không bắt buộc)
                          <textarea
                            name="answerText"
                            className="field-control mt-2 min-h-24 p-3"
                            placeholder="1:D, 2:A, 3:C"
                          />
                        </label>
                        <label className="flex items-start gap-3 rounded-xl bg-blue-50 p-4 text-sm md:col-span-2">
                          <input
                            type="checkbox"
                            name="extractQuestions"
                            defaultChecked
                            className="mt-1 size-4 accent-[#0b3157]"
                          />
                          <span>
                            <strong className="block text-[#092b4c]">
                              Tự động chuyển tệp thành câu hỏi web
                            </strong>
                            <span className="mt-1 block leading-6 text-slate-600">
                              PDF có lớp chữ và Excel mẫu cho kết quả tốt nhất. OCR từ
                              ảnh hoặc PDF scan có thể cần sửa lại nhiều hơn.
                            </span>
                          </span>
                        </label>
                        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm md:col-span-2">
                          <input
                            type="checkbox"
                            name="showAnswers"
                            defaultChecked
                            className="mt-1 size-4 accent-[#0b3157]"
                          />
                          <span>
                            <strong className="block text-[#092b4c]">
                              Công bố đáp án chi tiết ngay sau khi học viên nộp bài
                            </strong>
                            <span className="mt-1 block leading-6 text-slate-600">
                              Bỏ chọn nếu đây là kỳ thi/bài kiểm tra cần bảo mật đáp án. Bạn có thể bật công bố đáp án bất cứ lúc nào sau khi ca thi kết thúc.
                            </span>
                          </span>
                        </label>
                        <div className="flex items-center justify-end gap-3 md:col-span-2">
                          <button
                            type="button"
                            onClick={() => setCreateExamModalOpen(false)}
                            className="btn-outline min-h-10 px-4 text-xs"
                          >
                            Đóng
                          </button>
                          <button
                            disabled={
                              busy ||
                              !sources.some((source) => source.status === "READY")
                            }
                            className="btn-primary min-h-10 px-5 text-xs"
                          >
                            Tạo bản nháp
                          </button>
                        </div>
                      </form>
                    </>
                  ) : (
                    <form
                      onSubmit={quickCreateExam}
                      className="grid gap-4 md:grid-cols-2"
                    >
                      <Field name="title" label="Tên đề" required placeholder="Ví dụ: Đề thi thử vào Lớp 10 THPT Hưng Yên 2026-2027" />
                      <Field name="summary" label="Mô tả" placeholder="Ví dụ: Mã đề 924 · 40 câu trắc nghiệm" />
                      <LevelFields />
                      <label className="text-sm font-semibold">
                        Thời gian làm bài
                        <select
                          name="durationMinutes"
                          defaultValue="60"
                          className="field-control mt-2 p-3"
                        >
                          {[15, 30, 45, 60, 90, 120].map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {minutes} phút
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        name="audioUrl"
                        label="Link Audio bài nghe (không bắt buộc)"
                        placeholder="https://... hoặc tải file ở mục Sửa thông tin"
                      />
                      <label className="text-sm font-semibold md:col-span-2">
                        Dán toàn bộ văn bản đề thi (Word / PDF kèm lời giải chi tiết sau --- THE END ---) hoặc Bảng copy từ Excel
                        <textarea
                          name="rawText"
                          required
                          className="field-control mt-2 min-h-56 p-3 font-mono text-xs leading-6"
                          placeholder={"Question 1: He said that he _______ to Ha Long Bay...\nA. would go   B. goes   C. will go   D. went\n...\n------ THE END -----\nQuestion 1: ...\nĐáp án: A"}
                        />
                      </label>
                      <label className="text-sm font-semibold md:col-span-2">
                        Transcript / Lời thoại bài nghe (không bắt buộc)
                        <textarea
                          name="transcript"
                          className="field-control mt-2 min-h-20 p-3 text-sm"
                          placeholder="Lời thoại bài nghe (học viên chỉ xem được sau khi nộp bài)..."
                        />
                      </label>
                      <label className="text-sm font-semibold md:col-span-2">
                        Đáp án bổ sung (không bắt buộc nếu trong văn bản đã có lời giải / đáp án)
                        <input
                          name="answerText"
                          className="field-control mt-2 p-3 text-sm"
                          placeholder="Ví dụ: 1:A, 2:D, 3:D"
                        />
                      </label>
                      <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm md:col-span-2">
                        <input
                          type="checkbox"
                          name="showAnswers"
                          defaultChecked
                          className="mt-1 size-4 accent-[#0b3157]"
                        />
                        <span>
                          <strong className="block text-[#092b4c]">
                            Công bố đáp án chi tiết ngay sau khi học viên nộp bài
                          </strong>
                        </span>
                      </label>
                      <div className="flex items-center justify-end gap-3 md:col-span-2">
                        <button
                          type="button"
                          onClick={() => setCreateExamModalOpen(false)}
                          className="btn-outline min-h-10 px-4 text-xs"
                        >
                          Đóng
                        </button>
                        <button
                          disabled={busy}
                          className="btn-primary min-h-10 px-5 text-xs"
                        >
                          {busy ? "Đang tạo đề..." : "Tạo đề nhanh ngay"}
                        </button>
                      </div>
                    </form>
                  )}
                </Modal>

                {editingExamId &&
                  (() => {
                    const examToEdit = exams.find((e) => e.id === editingExamId);
                    if (!examToEdit) return null;
                    const rawSum = examToEdit.summary || "";
                    const audioMatch = rawSum.match(/!?\[Audio\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/i);
                    const existingAudio = audioMatch ? audioMatch[1] : "";
                    const transMatch = rawSum.match(/\[TRANSCRIPT\]([\s\S]*?)(?:\[\/TRANSCRIPT\]|$)/i);
                    const existingTranscript = transMatch ? transMatch[1].trim() : "";
                    const cleanSum = rawSum
                      .replace(/!?\[Audio\]\((?:https?:\/\/[^\s)]+|\/[^\s)]+)\)/gi, "")
                      .replace(/\[TRANSCRIPT\][\s\S]*?(?:\[\/TRANSCRIPT\]|$)/gi, "")
                      .trim();
                    return (
                      <Modal
                        open
                        size="lg"
                        title={`Sửa thông tin đề · ${examToEdit.title}`}
                        description="Chỉnh sửa tên đề, mô tả, khối lớp, thời lượng làm bài, file Audio nghe và Transcript (kể cả sau khi đề đã xuất bản)."
                        onClose={() => setEditingExamId(null)}
                      >
                        <form
                          onSubmit={updateExamMetadata}
                          className="grid gap-4 md:grid-cols-2"
                        >
                          <Field
                            name="title"
                            label="Tên đề thi"
                            defaultValue={examToEdit.title}
                            required
                          />
                          <Field
                            name="summary"
                            label="Mô tả ngắn"
                            defaultValue={cleanSum}
                          />
                          <label className="text-sm font-semibold">
                            Cấp học
                            <select
                              name="schoolLevel"
                              defaultValue={examToEdit.schoolLevel}
                              className="field-control mt-2 p-3"
                            >
                              {schoolLevels.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm font-semibold">
                            Khối lớp
                            <select
                              name="grade"
                              defaultValue={String(examToEdit.grade)}
                              className="field-control mt-2 p-3"
                            >
                              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((g) => (
                                <option key={g} value={g}>
                                  Lớp {g}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-sm font-semibold">
                            Thời gian làm bài (phút)
                            <input
                              type="number"
                              name="durationMinutes"
                              min="1"
                              max="240"
                              defaultValue={examToEdit.durationMinutes || 45}
                              required
                              className="field-control mt-2 p-3"
                            />
                          </label>
                          <div className="text-sm font-semibold">
                            <span>Audio bài nghe (.mp3, .wav, .m4a hoặc link)</span>
                            <div className="mt-2 flex gap-2">
                              <input
                                id="edit-exam-audio-url"
                                name="audioUrl"
                                defaultValue={existingAudio}
                                placeholder="https://... hoặc tải tệp âm thanh bên cạnh"
                                className="field-control flex-1 p-3 text-sm"
                              />
                              <label className="btn-outline inline-flex min-h-11 shrink-0 cursor-pointer items-center px-3 text-xs font-bold">
                                <span>Tải file nghe</span>
                                <input
                                  type="file"
                                  accept=".mp3,.wav,.m4a,.ogg,audio/*"
                                  className="sr-only"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const fd = new FormData();
                                    fd.append("file", file);
                                    await action(async () => {
                                      const res = await request("/staff/content/question-media", {
                                        method: "POST",
                                        body: fd,
                                      });
                                      const inputEl = document.getElementById(
                                        "edit-exam-audio-url",
                                      ) as HTMLInputElement | null;
                                      if (inputEl && res?.url) {
                                        inputEl.value = res.url;
                                      }
                                    }, "Đã tải file âm thanh bài nghe lên hệ thống.");
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                          <label className="text-sm font-semibold md:col-span-2">
                            Transcript / Lời thoại bài nghe (chỉ hiển thị cho học viên sau khi nộp bài)
                            <textarea
                              name="transcript"
                              defaultValue={existingTranscript}
                              className="field-control mt-2 min-h-32 p-3 text-sm"
                              placeholder="Nhập lời thoại bài nghe (Transcript) tại đây..."
                            />
                          </label>
                          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm md:col-span-2">
                            <input
                              type="checkbox"
                              name="showAnswers"
                              defaultChecked={examToEdit.showAnswers !== false}
                              className="mt-1 size-4 accent-[#0b3157]"
                            />
                            <span>
                              <strong className="block text-[#092b4c]">
                                Công bố đáp án & Transcript ngay sau khi học viên nộp bài
                              </strong>
                            </span>
                          </label>
                          <div className="flex items-center justify-end gap-3 md:col-span-2">
                            <button
                              type="button"
                              onClick={() => setEditingExamId(null)}
                              className="btn-outline min-h-10 px-4 text-xs"
                            >
                              Hủy
                            </button>
                            <button
                              disabled={busy}
                              className="btn-primary min-h-10 px-5 text-xs"
                            >
                              Lưu thông tin đề
                            </button>
                          </div>
                        </form>
                      </Modal>
                    );
                  })()}

                {selectedExam &&
                  (() => {
                    const exam = exams.find((item) => item.id === selectedExam);
                    return exam ? (
                      <Modal
                        open
                        size="xl"
                        title={`Duyệt câu hỏi · ${exam.title}`}
                        description={`${gradeLabel(exam.grade)} · ${exam.questions.length} câu web · ${statusLabels[exam.status]}`}
                        onClose={() => setSelectedExam(null)}
                      >
                        <AnswerEditor
                          exam={exam}
                          busy={busy}
                          role={role}
                          onConfirmTrusted={() =>
                            action(
                              () =>
                                request(
                                  `/staff/content/exams/${exam.id}/questions/confirm-trusted`,
                                  { method: "POST" },
                                ),
                              "Đã xác nhận các câu hệ thống nhận diện rõ ràng.",
                            )
                          }
                          onBulk={(answerText) =>
                            patch(
                              `/staff/content/exams/${exam.id}/keys`,
                              { answerText },
                              "Đã lưu đáp án.",
                            )
                          }
                          onQuestion={(body) =>
                            patch(
                              `/staff/content/exams/${exam.id}/questions`,
                              body,
                              "Đã lưu câu.",
                            )
                          }
                          onDelete={(position) =>
                            remove(
                              `/staff/content/exams/${exam.id}/questions/${position}`,
                            )
                          }
                        />
                      </Modal>
                    ) : null;
                  })()}
              </div>
            </div>
          )}
          {tab === "attempts" && (
            <div className="space-y-4">
              <div data-tour="tour-attempts-panel" className="soft-card p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#092b4c]">
                      Theo dõi và chấm bài
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Bài nháp cho biết tiến độ đang làm; bài đã nộp nhưng chưa
                      có đáp án tự động sẽ chờ giáo viên nhập điểm.
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                    {attempts.length} bài làm
                  </span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-xs font-semibold text-slate-600">
                    Tìm theo tên / email học viên
                    <input
                      value={attemptSearch}
                      onChange={(event) => setAttemptSearch(event.target.value)}
                      placeholder="Nhập tên học viên hoặc email..."
                      className="field-control mt-1.5 p-2.5 text-sm"
                    />
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Lọc theo đề thi
                    <select
                      value={attemptExamFilter}
                      onChange={(event) => {
                        setAttemptExamFilter(event.target.value);
                        setAnalyticsExamId(event.target.value);
                      }}
                      className="field-control mt-1.5 p-2.5 text-sm"
                    >
                      <option value="ALL">Tất cả đề thi ({exams.length})</option>
                      {exams.map((exam) => (
                        <option key={exam.id} value={exam.id}>
                          {exam.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="text-xs font-semibold text-slate-600 sm:col-span-2 lg:col-span-1">
                    <span>Trạng thái bài làm</span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(
                        [
                          ["ALL", `Tất cả (${attempts.length})`],
                          ["SUBMITTED", `Chờ chấm (${attempts.filter((a) => a.status === "SUBMITTED").length})`],
                          ["GRADED", `Đã chấm (${attempts.filter((a) => a.status === "GRADED").length})`],
                          ["DRAFT", `Đang làm (${attempts.filter((a) => a.status === "DRAFT").length})`],
                        ] as const
                      ).map(([statusKey, label]) => (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => setAttemptStatusFilter(statusKey)}
                          className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${attemptStatusFilter === statusKey ? "bg-[#123d68] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <QuestionErrorAnalyticsPanel
                attempts={attempts}
                exams={exams}
                selectedExamId={analyticsExamId}
                onSelectExamId={(val) => {
                  setAnalyticsExamId(val);
                  setAttemptExamFilter(val);
                }}
              />

              {(() => {
                const q = attemptSearch.trim().toLocaleLowerCase("vi");
                const filteredAttempts = attempts.filter((item) => {
                  if (attemptExamFilter !== "ALL" && item.exam.id !== attemptExamFilter) return false;
                  if (attemptStatusFilter !== "ALL" && item.status !== attemptStatusFilter) return false;
                  if (q) {
                    const name = (item.user?.fullName || item.participantName || "Khách").toLocaleLowerCase("vi");
                    const email = (item.user?.email || "").toLocaleLowerCase("vi");
                    const examTitle = item.exam.title.toLocaleLowerCase("vi");
                    if (!name.includes(q) && !email.includes(q) && !examTitle.includes(q)) return false;
                  }
                  return true;
                });

                return (
                  <>
                    {filteredAttempts.map((attemptItem) => {
                      const totalEarned = attemptItem.earned + attemptItem.manualEarned;
                      const totalPossible = attemptItem.possible + attemptItem.manualPossible;
                      const scale10 = totalPossible > 0 ? ((totalEarned / totalPossible) * 10).toFixed(1) : null;
                      const matchedStudent = students.find(
                        (s) =>
                          (attemptItem.user?.email && s.email === attemptItem.user.email) ||
                          (attemptItem.userId && s.id === attemptItem.userId),
                      );
                      return (
                        <article key={attemptItem.id} className="soft-card p-5">
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-extrabold text-[#092b4c]">
                                  {attemptItem.user?.fullName ||
                                    attemptItem.participantName ||
                                    "Khách"}
                                </h3>
                                {attemptItem.user?.email && (
                                  <span className="text-xs text-slate-400">({attemptItem.user.email})</span>
                                )}
                                <span
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase ${attemptItem.status === "GRADED" ? "bg-emerald-50 text-emerald-700" : attemptItem.status === "SUBMITTED" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}
                                >
                                  {attemptItem.status === "DRAFT"
                                    ? "Đang làm"
                                    : statusLabels[attemptItem.status]}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-slate-600">
                                {attemptItem.exam.title}
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                {answeredCount(attemptItem.answers)}/
                                {attemptItem.exam.questions.length} câu đã trả lời · Cập
                                nhật {formatDate(attemptItem.updatedAt)}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              {attemptItem.status !== "DRAFT" && (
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
                              {matchedStudent && (
                                <button
                                  type="button"
                                  className="btn-outline min-h-10 px-3 text-xs"
                                  onClick={() => setSelectedStudentId(matchedStudent.id)}
                                >
                                  Hồ sơ học viên
                                </button>
                              )}
                              <button
                                className="btn-outline min-h-10 px-4"
                                onClick={() => setSelectedAttempt(attemptItem.id)}
                              >
                                {attemptItem.status === "DRAFT"
                                  ? "Xem tiến độ"
                                  : "Xem / chấm bài"}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                    {!filteredAttempts.length && attempts.length > 0 && (
                      <div className="soft-card p-8 text-center text-sm text-slate-500">
                        Không tìm thấy bài làm nào khớp với bộ lọc hiện tại.
                      </div>
                    )}
                  </>
                );
              })()}
              {!attempts.length && (
                <div className="soft-card p-8 text-center text-sm text-slate-500">
                  Chưa có học viên hoặc khách bắt đầu làm đề.
                </div>
              )}
            </div>
          )}
          {tab === "materials" && (
            <div className="space-y-5">
              <div className="soft-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#092b4c]">
                      Thư viện Tài liệu học tập ({materials.length})
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm text-slate-500">
                      Quản lý và duyệt học liệu ngay trên một màn hình gọn gàng. Nhấn nút bên phải để tải tệp PDF/DOCX hoặc gắn liên kết Google Drive mới.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMaterialModalMode("DRIVE");
                        setMaterialModalOpen(true);
                      }}
                      className="btn-outline inline-flex min-h-10 items-center gap-2 px-4 text-xs font-bold"
                    >
                      <ExternalLink size={15} />
                      <span>Gắn link Google Drive</span>
                    </button>
                    <button
                      type="button"
                      data-tour="tour-materials-create-btn"
                      onClick={() => {
                        setMaterialModalMode("FILE");
                        setMaterialModalOpen(true);
                      }}
                      className="btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-xs font-bold"
                    >
                      <Upload size={15} />
                      <span>Đăng tài liệu mới</span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
                  <label className="relative block">
                    <span className="sr-only">Tìm kiếm tài liệu</span>
                    <Search
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      value={materialSearch}
                      onChange={(event) => setMaterialSearch(event.target.value)}
                      placeholder="Tìm theo tên tài liệu, danh mục hoặc khối lớp..."
                      className="field-control pl-10 pr-3 py-2.5 text-sm"
                    />
                  </label>
                  <select
                    aria-label="Lọc theo danh mục"
                    value={materialCategoryFilter}
                    onChange={(event) =>
                      setMaterialCategoryFilter(event.target.value)
                    }
                    className="field-control px-3 py-2.5 text-sm"
                  >
                    <option value="ALL">
                      Tất cả danh mục ({materials.length})
                    </option>
                    {materialCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="soft-card p-6">
                <h2 className="text-lg font-bold text-[#092b4c]">
                  Tài liệu đã đăng
                </h2>
                {(() => {
                  const q = materialSearch.trim().toLocaleLowerCase("vi");
                  const filteredMaterials = materials.filter((item) => {
                    if (
                      materialCategoryFilter !== "ALL" &&
                      item.category !== materialCategoryFilter
                    )
                      return false;
                    if (q) {
                      const titleMatch = item.title
                        .toLocaleLowerCase("vi")
                        .includes(q);
                      const catMatch = item.category
                        .toLocaleLowerCase("vi")
                        .includes(q);
                      if (!titleMatch && !catMatch) return false;
                    }
                    return true;
                  });
                  return (
                    <div className="mt-4 space-y-3">
                      {filteredMaterials.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-slate-300"
                        >
                          <div>
                            <strong className="text-[#092b4c]">
                              {item.title}
                            </strong>
                            <p className="mt-1 text-xs text-slate-500">
                              {item.fileName || "Liên kết Google Drive"} ·{" "}
                              {item.grade !== null
                                ? gradeLabel(item.grade)
                                : item.category}{" "}
                              · {statusLabels[item.status] || item.status}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(item.fileName || item.driveUrl) && (
                              <a
                                href={
                                  item.fileName
                                    ? `${api}/staff/content/materials/${item.id}/file`
                                    : safeExternalUrl(item.driveUrl) || "#"
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="btn-outline min-h-9 px-3 text-xs"
                              >
                                {item.fileName ? "Xem tệp ↗" : "Mở Drive ↗"}
                              </a>
                            )}
                            {item.status !== "PUBLISHED" &&
                              (role === "ADMIN" || item.status === "DRAFT") && (
                                <button
                                  disabled={busy}
                                  className="btn-primary min-h-9 px-3"
                                  onClick={() =>
                                    patch(
                                      `/staff/content/materials/${item.id}/status`,
                                      {
                                        status:
                                          role === "ADMIN"
                                            ? "PUBLISHED"
                                            : "REVIEW",
                                      },
                                      role === "ADMIN"
                                        ? "Đã xuất bản tài liệu."
                                        : "Đã gửi tài liệu chờ duyệt.",
                                    )
                                  }
                                >
                                  {role === "ADMIN" ? "Xuất bản" : "Gửi duyệt"}
                                </button>
                              )}
                            {item.status === "REVIEW" && (
                              <button
                                disabled={busy}
                                className="btn-outline min-h-9 px-3"
                                onClick={() =>
                                  patch(
                                    `/staff/content/materials/${item.id}/status`,
                                    { status: "DRAFT" },
                                    role === "ADMIN"
                                      ? "Đã trả tài liệu về bản nháp."
                                      : "Đã rút tài liệu về bản nháp.",
                                  )
                                }
                              >
                                {role === "ADMIN"
                                  ? "Trả về bản nháp"
                                  : "Rút về bản nháp"}
                              </button>
                            )}
                            {role === "ADMIN" &&
                              item.status === "PUBLISHED" && (
                                <button
                                  className="btn-outline min-h-9 px-3"
                                  onClick={() =>
                                    patch(
                                      `/staff/content/materials/${item.id}/status`,
                                      { status: "DRAFT" },
                                      "Đã gỡ tài liệu.",
                                    )
                                  }
                                >
                                  Gỡ
                                </button>
                              )}
                          </div>
                        </div>
                      ))}
                      {!materials.length && (
                        <p className="text-sm text-slate-500">
                          Chưa có tài liệu.
                        </p>
                      )}
                      {materials.length > 0 &&
                        filteredMaterials.length === 0 && (
                          <p className="py-4 text-center text-sm text-slate-500">
                            Không có tài liệu nào khớp với bộ lọc.
                          </p>
                        )}
                    </div>
                  );
                })()}
              </div>

              {/* Modal Đăng Tài liệu (Tệp PDF/DOCX hoặc Google Drive) */}
              <Modal
                open={materialModalOpen}
                size="lg"
                title={
                  materialModalMode === "FILE"
                    ? "Đăng tài liệu PDF/DOCX"
                    : "Hoặc dùng liên kết Google Drive"
                }
                description={
                  materialModalMode === "FILE"
                    ? "Tệp được lưu trên máy chủ; tài liệu sẽ chỉ công khai sau khi admin duyệt."
                    : "Dùng khi tài liệu đã có trên Drive của trung tâm. Kiểm tra quyền chia sẻ trước khi gửi duyệt."
                }
                onClose={() => setMaterialModalOpen(false)}
              >
                <div className="mb-5 flex gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMaterialModalMode("FILE")}
                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                      materialModalMode === "FILE"
                        ? "bg-white text-[#092b4c] shadow-sm"
                        : "text-slate-600 hover:text-[#092b4c]"
                    }`}
                  >
                    Tải tệp PDF / DOCX
                  </button>
                  <button
                    type="button"
                    onClick={() => setMaterialModalMode("DRIVE")}
                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                      materialModalMode === "DRIVE"
                        ? "bg-white text-[#092b4c] shadow-sm"
                        : "text-slate-600 hover:text-[#092b4c]"
                    }`}
                  >
                    Liên kết Google Drive
                  </button>
                </div>

                {materialModalMode === "FILE" ? (
                  <form
                    onSubmit={createMaterial}
                    className="grid gap-4 md:grid-cols-2"
                  >
                    <Field name="title" label="Tên tài liệu" required />
                    <CategoryField />
                    <LevelFields />
                    <label className="text-sm font-semibold md:col-span-2">
                      Mô tả
                      <textarea
                        name="summary"
                        className="field-control mt-2 min-h-20 p-3"
                      />
                    </label>
                    <label className="text-sm font-semibold md:col-span-2">
                      Tệp PDF/DOCX
                      <input
                        name="file"
                        type="file"
                        accept=".pdf,.docx,application/pdf"
                        required
                        className="field-control mt-2 p-2"
                      />
                    </label>
                    <div className="flex justify-end gap-2 md:col-span-2">
                      <button
                        type="button"
                        onClick={() => setMaterialModalOpen(false)}
                        className="btn-outline min-h-10 px-4 text-xs"
                      >
                        Đóng
                      </button>
                      <button
                        disabled={busy}
                        className="btn-primary min-h-10 px-5 text-xs"
                      >
                        Tải tài liệu
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    onSubmit={createDriveLink}
                    className="grid gap-4 md:grid-cols-2"
                  >
                    <Field name="title" label="Tên tài liệu" required />
                    <CategoryField />
                    <DriveLevelField />
                    <Field
                      name="driveUrl"
                      label="Liên kết Drive"
                      type="url"
                      required
                    />
                    <label className="text-sm font-semibold md:col-span-2">
                      Mô tả
                      <textarea
                        name="summary"
                        required
                        className="field-control mt-2 min-h-20 p-3"
                      />
                    </label>
                    <div className="flex justify-end gap-2 md:col-span-2">
                      <button
                        type="button"
                        onClick={() => setMaterialModalOpen(false)}
                        className="btn-outline min-h-10 px-4 text-xs"
                      >
                        Đóng
                      </button>
                      <button
                        disabled={busy}
                        className="btn-primary min-h-10 px-5 text-xs"
                      >
                        Lưu liên kết
                      </button>
                    </div>
                  </form>
                )}
              </Modal>
            </div>
          )}
          {tab === "courses" && role === "ADMIN" && (
            <div className="space-y-5">
              <div className="soft-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#092b4c]">
                      Quản lý Khóa học & Tài khoản Học viên
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm text-slate-500">
                      Theo dõi danh sách khóa học và danh bạ tài khoản ngay đầu trang. Sử dụng các nút bên phải để mở hộp thoại tạo khóa học, cấp tài khoản hoặc ghi danh.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUserEnrollModalMode("CREATE_USER");
                        setUserEnrollModalOpen(true);
                      }}
                      className="btn-outline inline-flex min-h-10 items-center gap-2 px-3.5 text-xs font-bold"
                    >
                      <Plus size={15} />
                      <span>Tạo tài khoản mới</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserEnrollModalMode("ENROLL");
                        setUserEnrollModalOpen(true);
                      }}
                      className="btn-outline inline-flex min-h-10 items-center gap-2 px-3.5 text-xs font-bold"
                    >
                      <Users size={15} />
                      <span>Ghi danh học viên</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCourseModalOpen(true)}
                      className="btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-xs font-bold"
                    >
                      <Plus size={15} />
                      <span>Tạo khóa học mới</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="soft-card p-6">
                <h2 className="text-lg font-bold text-[#092b4c]">
                  Danh sách khóa học ({adminCourses.length})
                </h2>
                <div className="mt-4 divide-y divide-slate-200">
                  {adminCourses.map((course) => (
                    <div key={course.id} className="py-5 first:pt-1 last:pb-1">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <strong className="text-base text-[#092b4c]">
                            {course.title}
                          </strong>
                          <p className="mt-1 text-xs text-slate-500">
                            {[course.ageRange, course.level, course.duration].filter(Boolean).join(" · ")} ·{" "}
                            <span className="tabular-nums">
                              {course._count.enrollments} học viên
                            </span>{" "}
                            ·{" "}
                            <span className="tabular-nums">
                              {course.lessons.length} bài học
                            </span>{" "}
                            · {statusLabels[course.status] || course.status}
                          </p>
                          <p className="mt-2 max-w-2xl text-sm text-slate-600">
                            {course.summary}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setLessonModalCourseId(course.id)}
                            className="btn-outline min-h-9 px-3 text-xs"
                          >
                            + Thêm bài học
                          </button>
                          <button
                            disabled={busy}
                            className="btn-outline min-h-9 px-3 text-xs"
                            onClick={() =>
                              patch(
                                `/admin/courses/${course.id}/status`,
                                {
                                  status:
                                    course.status === "PUBLISHED"
                                      ? "DRAFT"
                                      : "PUBLISHED",
                                },
                                course.status === "PUBLISHED"
                                  ? "Đã chuyển khóa học về bản nháp."
                                  : "Đã xuất bản khóa học.",
                              )
                            }
                          >
                            {course.status === "PUBLISHED" ? "Gỡ xuất bản" : "Xuất bản"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {!adminCourses.length && (
                    <p className="text-sm text-slate-500">Chưa có khóa học nào.</p>
                  )}
                </div>
              </div>

              <div className="soft-card p-6">
                <h2 className="text-lg font-bold text-[#092b4c]">
                  Tài khoản hệ thống ({adminUsers.length})
                </h2>
                <div className="mt-4 divide-y divide-slate-200">
                  {adminUsers.map((account) => (
                    <div
                      key={account.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm first:pt-1 last:pb-1"
                    >
                      <div>
                        <strong className="text-[#092b4c]">{account.fullName}</strong>{" "}
                        <span className="text-slate-500">· {account.email}</span>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {account.role === "ADMIN"
                            ? "Quản trị viên"
                            : account.role === "TEACHER"
                              ? "Giáo viên"
                              : "Học viên"}
                          {account.gradeLevel ? ` · ${account.gradeLevel}` : ""}
                          {account.phone ? ` · ${account.phone}` : ""}
                        </p>
                      </div>
                      {account.enrollments.length > 0 && (
                        <p className="text-xs font-semibold text-[#123d68] tabular-nums">
                          {account.enrollments
                            .map((en) => `${en.course.title} (${en.progress ?? 0}%)`)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Modal Tạo khóa học mới */}
              <Modal
                open={courseModalOpen}
                size="lg"
                title="Tạo khóa học mới"
                description="Khóa học xuất bản sẽ hiển thị trên trang Khóa học công khai và mở ghi danh cho học viên."
                onClose={() => setCourseModalOpen(false)}
              >
                <form
                  onSubmit={createAdminCourse}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <Field name="title" label="Tên khóa học" required />
                  <Field
                    name="ageRange"
                    label="Độ tuổi / Nhóm lớp"
                    defaultValue="11–15 tuổi"
                    required
                  />
                  <Field
                    name="level"
                    label="Khối / Cấp độ"
                    defaultValue="Lớp 6 - 9"
                    required
                  />
                  <Field
                    name="duration"
                    label="Thời lượng"
                    defaultValue="24 buổi"
                    required
                  />
                  <label className="text-sm font-semibold sm:col-span-2">
                    Tóm tắt chương trình
                    <textarea
                      name="summary"
                      required
                      className="field-control mt-2 min-h-20 p-3"
                    />
                  </label>
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => setCourseModalOpen(false)}
                      className="btn-outline min-h-10 px-4 text-xs"
                    >
                      Đóng
                    </button>
                    <button
                      disabled={busy}
                      className="btn-primary min-h-10 px-5 text-xs"
                    >
                      Lưu khóa học
                    </button>
                  </div>
                </form>
              </Modal>

              {/* Modal Tạo tài khoản & Ghi danh học viên */}
              <Modal
                open={userEnrollModalOpen}
                size="lg"
                title="Tạo tài khoản & Ghi danh học viên"
                description="Cấp tài khoản mới cho học viên/giáo viên hoặc ghi danh học viên vào khóa học đang mở."
                onClose={() => setUserEnrollModalOpen(false)}
              >
                <div className="mb-5 flex gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setUserEnrollModalMode("CREATE_USER")}
                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                      userEnrollModalMode === "CREATE_USER"
                        ? "bg-white text-[#092b4c] shadow-sm"
                        : "text-slate-600 hover:text-[#092b4c]"
                    }`}
                  >
                    Cấp tài khoản mới
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserEnrollModalMode("ENROLL")}
                    className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                      userEnrollModalMode === "ENROLL"
                        ? "bg-white text-[#092b4c] shadow-sm"
                        : "text-slate-600 hover:text-[#092b4c]"
                    }`}
                  >
                    Ghi danh vào khóa học
                  </button>
                </div>

                {userEnrollModalMode === "CREATE_USER" ? (
                  <form
                    onSubmit={createAdminUser}
                    className="grid gap-4 sm:grid-cols-2"
                  >
                    <Field name="fullName" label="Họ và tên" required />
                    <Field
                      name="email"
                      label="Email đăng nhập"
                      type="email"
                      required
                    />
                    <Field
                      name="password"
                      label="Mật khẩu khởi tạo"
                      type="password"
                      required
                    />
                    <label className="text-sm font-semibold">
                      Vai trò
                      <select
                        name="role"
                        defaultValue="STUDENT"
                        className="field-control mt-2 px-3"
                      >
                        <option value="STUDENT">Học viên</option>
                        <option value="TEACHER">Giáo viên</option>
                        <option value="ADMIN">Quản trị viên</option>
                      </select>
                    </label>
                    <Field name="phone" label="Số điện thoại" />
                    <Field name="gradeLevel" label="Khối lớp (Ví dụ: Lớp 8)" />
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => setUserEnrollModalOpen(false)}
                        className="btn-outline min-h-10 px-4 text-xs"
                      >
                        Đóng
                      </button>
                      <button
                        disabled={busy}
                        className="btn-primary min-h-10 px-5 text-xs"
                      >
                        Tạo tài khoản
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    onSubmit={enrollStudent}
                    className="grid gap-4 sm:grid-cols-2"
                  >
                    <label className="text-sm font-semibold sm:col-span-2">
                      Học viên
                      <select
                        name="userId"
                        required
                        className="field-control mt-2 px-3"
                      >
                        <option value="">Chọn học viên</option>
                        {adminUsers
                          .filter((item) => item.role === "STUDENT")
                          .map((student) => (
                            <option key={student.id} value={student.id}>
                              {student.fullName} ({student.email})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Khóa học
                      <select
                        name="courseId"
                        required
                        className="field-control mt-2 px-3"
                      >
                        <option value="">Chọn khóa học</option>
                        {adminCourses.map((course) => (
                          <option key={course.id} value={course.id}>
                            {course.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="progress"
                      label="Tiến độ (%)"
                      type="number"
                      defaultValue="0"
                      min="0"
                      max="100"
                    />
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => setUserEnrollModalOpen(false)}
                        className="btn-outline min-h-10 px-4 text-xs"
                      >
                        Đóng
                      </button>
                      <button
                        disabled={busy}
                        className="btn-primary min-h-10 px-5 text-xs"
                      >
                        Ghi danh / Cập nhật tiến độ
                      </button>
                    </div>
                  </form>
                )}
              </Modal>

              {/* Modal Thêm bài học vào khóa học */}
              {lessonModalCourseId &&
                (() => {
                  const targetCourse = adminCourses.find(
                    (c) => c.id === lessonModalCourseId,
                  );
                  return targetCourse ? (
                    <Modal
                      open
                      size="md"
                      title={`Thêm bài học · ${targetCourse.title}`}
                      description="Bổ sung bài học mới kèm tài liệu Drive hoặc video bài giảng cho khóa học."
                      onClose={() => setLessonModalCourseId(null)}
                    >
                      <form
                        onSubmit={(event) =>
                          addCourseLesson(targetCourse.id, event)
                        }
                        className="grid gap-4 sm:grid-cols-2"
                      >
                        <Field name="title" label="Tên bài học mới" required />
                        <Field
                          name="summary"
                          label="Nội dung trọng tâm"
                          required
                        />
                        <Field
                          name="driveUrl"
                          label="Link tài liệu (tùy chọn)"
                          type="url"
                          placeholder="https://drive.google.com/..."
                        />
                        <Field
                          name="youtubeUrl"
                          label="Link video (tùy chọn)"
                          type="url"
                          placeholder="https://youtube.com/..."
                        />
                        <div className="flex justify-end gap-2 sm:col-span-2">
                          <button
                            type="button"
                            onClick={() => setLessonModalCourseId(null)}
                            className="btn-outline min-h-10 px-4 text-xs"
                          >
                            Đóng
                          </button>
                          <button
                            disabled={busy}
                            className="btn-primary min-h-10 px-5 text-xs"
                          >
                            + Thêm bài học
                          </button>
                        </div>
                      </form>
                    </Modal>
                  ) : null;
                })()}
            </div>
          )}
          {tab === "applications" && role === "ADMIN" && (
            <div className="soft-card overflow-x-auto p-6">
              <h2 className="text-lg font-bold text-[#092b4c]">
                Hồ sơ ứng tuyển
              </h2>
              <div className="mt-4 space-y-3">
                {applications.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-4">
                      <div>
                        <strong className="text-[#092b4c]">
                          {item.fullName}
                        </strong>
                        <p className="mt-1 text-sm">
                          {item.phone} · {item.email}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.area} · {item.experience}
                        </p>
                        {item.message && (
                          <p className="mt-3 text-sm text-slate-600">
                            {item.message}
                          </p>
                        )}
                      </div>
                      <label className="text-xs font-semibold">
                        Trạng thái
                        <select
                          value={item.status}
                          onChange={(event) =>
                            patch(
                              `/admin/content/applications/${item.id}/status`,
                              { status: event.target.value },
                              "Đã cập nhật hồ sơ.",
                            )
                          }
                          className="field-control mt-2 p-2"
                        >
                          {[
                            "NEW",
                            "CONTACTED",
                            "INTERVIEW",
                            "HIRED",
                            "REJECTED",
                          ].map((status) => (
                            <option key={status} value={status}>
                              {statusLabels[status]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </article>
                ))}
                {!applications.length && (
                  <p className="text-sm text-slate-500">
                    Chưa có hồ sơ ứng tuyển.
                  </p>
                )}
              </div>
            </div>
          )}
          {tab === "leads" && role === "ADMIN" && (
            <div className="soft-card p-6">
              <h2 className="text-lg font-bold text-[#092b4c]">
                Đăng ký tư vấn
              </h2>
              <div className="mt-4 space-y-3">
                {leads.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-sm"
                  >
                    <div>
                      <strong className="text-[#092b4c]">{item.parentName}</strong> ·{" "}
                      <span className="tabular-nums">{item.phone}</span>
                      <p className="mt-1 text-slate-500">
                        Học viên: {item.studentName}
                        {item.studentGrade ? ` (${item.studentGrade})` : ""} ·{" "}
                        {item.interestedCourse}
                      </p>
                      {item.note && (
                        <p className="mt-1.5 text-xs text-slate-600">{item.note}</p>
                      )}
                    </div>
                    <label className="text-xs font-semibold">
                      Trạng thái
                      <select
                        value={item.status}
                        onChange={(event) =>
                          patch(
                            `/admin/leads/${item.id}/${event.target.value}`,
                            {},
                            "Đã cập nhật trạng thái tư vấn.",
                          )
                        }
                        className="field-control mt-2 p-2"
                      >
                        {["NEW", "CONTACTED", "ENROLLED", "CLOSED"].map((status) => (
                          <option key={status} value={status}>
                            {statusLabels[status] || status}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ))}
                {!leads.length && (
                  <p className="text-sm text-slate-500">Chưa có đăng ký.</p>
                )}
              </div>
            </div>
          )}
          {selectedStudentId &&
            (() => {
              const studentItem = students.find((s) => s.id === selectedStudentId);
              return studentItem ? (
                <Modal
                  open
                  size="xl"
                  title={`Hồ sơ học tập · ${studentItem.fullName}`}
                  description={`${studentItem.email} · ${studentItem.examAttempts.length} lượt luyện đề`}
                  onClose={() => setSelectedStudentId(null)}
                >
                  <StudentAnalyticsModal
                    student={studentItem}
                    onSelectAttempt={(attemptId) => {
                      setSelectedStudentId(null);
                      setSelectedAttempt(attemptId);
                    }}
                  />
                </Modal>
              ) : null;
            })()}
          {selectedAttempt &&
            (() => {
              const directAttempt = attempts.find((item) => item.id === selectedAttempt);
              const fallbackStudentAttempt = !directAttempt
                ? students
                    .flatMap((s) =>
                      s.examAttempts.map((a) => ({
                        ...a,
                        participantName: s.fullName,
                        user: { id: s.id, fullName: s.fullName, email: s.email },
                      })),
                    )
                    .find((item) => item.id === selectedAttempt)
                : null;
              const attemptItem: StaffAttempt | undefined = directAttempt || fallbackStudentAttempt || undefined;
              return attemptItem ? (
                <Modal
                  open
                  size="xl"
                  title={
                    attemptItem.user?.fullName ||
                    attemptItem.participantName ||
                    "Bài làm của khách"
                  }
                  description={`${attemptItem.exam.title} · ${answeredCount(attemptItem.answers)}/${attemptItem.exam.questions.length} câu đã trả lời`}
                  onClose={() => setSelectedAttempt(null)}
                >
                  <AttemptReview
                    attempt={attemptItem}
                    busy={busy}
                    onGrade={(scores, feedback) =>
                      patch(
                        `/staff/content/attempts/${attemptItem.id}/grade`,
                        { scores, feedback },
                        "Đã lưu điểm chấm tay và nhận xét.",
                      )
                    }
                  />
                </Modal>
              ) : null;
            })()}
          <ChangePasswordModal
            open={passwordModalOpen}
            onClose={() => setPasswordModalOpen(false)}
          />
          <WorkspaceGuidedTour
            open={tourOpen}
            steps={tourSteps}
            currentTab={tab}
            onSelectTab={(nextTab) => {
              setTab(nextTab);
              setNotice("");
              setError("");
            }}
            onClose={() => setTourOpen(false)}
          />
        </div>
      </div>
    </div>
  );
}


function LevelFields() {
  const [level, setLevel] = useState("PRIMARY");
  const grades = gradesForLevel(level);
  return (
    <>
      <label className="text-sm font-semibold">
        Cấp học
        <select
          name="schoolLevel"
          required
          value={level}
          onChange={(event) => setLevel(event.target.value)}
          className="field-control mt-2 p-3"
        >
          {schoolLevels.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Lớp
        <select name="grade" required className="field-control mt-2 p-3">
          {grades.map((grade) => (
            <option key={grade} value={grade}>
              {gradeLabel(grade)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function CategoryField() {
  return (
    <label className="text-sm font-semibold">
      Danh mục
      <select name="category" required className="field-control mt-2 p-3">
        <option value="">Chọn danh mục</option>
        {materialCategories.map((category) => (
          <option key={category} value={category}>
            {category}
          </option>
        ))}
      </select>
    </label>
  );
}

function DriveLevelField() {
  return (
    <label className="text-sm font-semibold">
      Cấp học / lớp
      <select name="level" required className="field-control mt-2 p-3">
        <option value="">Chọn lớp</option>
        {schoolLevels.flatMap((level) =>
          level.grades.map((grade) => (
            <option key={`${level.value}-${grade}`} value={gradeLabel(grade)}>
              {level.label} · {gradeLabel(grade)}
            </option>
          )),
        )}
      </select>
    </label>
  );
}

