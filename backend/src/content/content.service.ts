import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AttemptStatus,
  ContentStatus,
  ExamAccess,
  ExtractionProvider,
  NotificationType,
  Prisma,
  QuestionKind,
  QuestionTaskType,
  Role,
  SchoolLevel,
  SourceImportStatus,
} from "@prisma/client";
import { PDFDocument } from "pdf-lib";
import { createHash, randomUUID } from "crypto";
import { createReadStream } from "fs";
import { access, mkdir, readFile, rename, rm, writeFile } from "fs/promises";
import { join, resolve } from "path";
import { PrismaService } from "../prisma/prisma.service";
import {
  ImportedQuestion,
  createExamTemplate,
  exportExamToExcel,
  extractDocxFormattedText,
  extractPdfWithOcr,
  inspectExamSource,
  probeExamSource,
} from "./importers/question-importer";
import { normalizeAndValidateQuestions } from "./importers/exam-normalizer";
import { parseQuestionTextLayout } from "./importers/pdf-question-parser";
import { AntivirusService, MalwareDetectedError } from "./antivirus.service";
import {
  GeminiImportResult,
  GeminiImportService,
} from "./importers/gemini-import.service";
import {
  applyCorrectionMemory,
  questionSignature,
  snapshotQuestion,
} from "./importers/recognition-learning";
import { RealtimeService } from "../realtime/realtime.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  cleanAnswers,
  cleanInteractionData,
  isScoringAnswerMatch,
  manualScoresRecord,
  normalizedScoringAnswer,
  parseKeys,
} from "./scoring.util";
export { isScoringAnswerMatch, normalizedScoringAnswer };


export type Upload = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
const root = resolve(process.env.UPLOAD_DIR || join(process.cwd(), "uploads"));
function safeFilePath(fileKey: string) {
  const fullPath = resolve(root, fileKey);
  if (!fullPath.startsWith(`${root}/`) && !fullPath.startsWith(`${root}\\`) && fullPath !== root) {
    throw new NotFoundException();
  }
  return fullPath;
}
const slug = (text: string) =>
  `${
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 65) || "noi-dung"
  }-${randomUUID().slice(0, 8)}`;

const cp1252ToByte: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

export function normalizeOriginalFilename(raw: string | null | undefined): string {
  const input = String(raw ?? "").trim();
  if (!input) return "";
  if (/[ÃÂÄÅÆá»áº]/.test(input)) {
    const bytes: number[] = [];
    let validBytes = true;
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      if (code <= 0xff) {
        bytes.push(code);
      } else if (cp1252ToByte[code] !== undefined) {
        bytes.push(cp1252ToByte[code]);
      } else {
        validBytes = false;
        break;
      }
    }
    if (validBytes) {
      const decoded = Buffer.from(bytes).toString("utf8");
      if (!decoded.includes("\uFFFD") && decoded.length < input.length) {
        return decoded.normalize("NFC");
      }
    }
  }
  return input.normalize("NFC");
}
function safeFile(file: Upload, pdfOnly = false) {
  const maxMb = Number(process.env.UPLOAD_MAX_FILE_MB || 15);
  if (!file || !file.buffer || file.size > maxMb * 1024 * 1024 || file.size < 8)
    throw new BadRequestException(`Tệp không hợp lệ hoặc vượt ${maxMb} MB.`);
  const pdf = file.buffer.subarray(0, 5).toString() === "%PDF-";
  const docx =
    file.buffer.subarray(0, 2).toString() === "PK" &&
    /\.docx$/i.test(file.originalname);
  if (pdfOnly ? !pdf : !pdf && !docx)
    throw new BadRequestException(
      pdfOnly ? "Chỉ chấp nhận PDF." : "Chỉ chấp nhận PDF/DOCX.",
    );
  return pdf
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
}
async function save(
  buffer: Uint8Array,
  extension: "pdf" | "docx" | "xlsx" | "png" | "jpg" | "webp" | "mp3" | "wav" | "ogg" | "m4a",
  folder = "sources",
) {
  await mkdir(join(root, folder), { recursive: true });
  const key = `${folder}/${randomUUID()}.${extension}`;
  await writeFile(join(root, key), buffer);
  return key;
}

const numberSetting = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

async function withTimeout<T>(task: Promise<T>, milliseconds: number) {
  let timer: NodeJS.Timeout;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("IMPORT_TIMEOUT")), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
function assertLevel(level: string, grade: number) {
  if (
    !Object.values(SchoolLevel).includes(level as SchoolLevel) ||
    !Number.isInteger(grade) ||
    grade < 0 ||
    grade > 12 ||
    (level === "PRESCHOOL" && grade !== 0) ||
    (level === "PRIMARY" && grade > 5) ||
    (level === "PRIMARY" && grade < 1) ||
    (level === "MIDDLE" && (grade < 6 || grade > 9)) ||
    (level === "HIGH" && grade < 10)
  )
    throw new BadRequestException("Cấp học/lớp không hợp lệ.");
}

const hashGuestToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly antivirus: AntivirusService,
    private readonly geminiImport: GeminiImportService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  private async extractPdfWithGemini(
    buffer: Buffer,
    onProgress?: (completed: number, total: number) => Promise<void>,
  ): Promise<GeminiImportResult> {
    const pagesPerRequest = Math.max(
      1,
      Math.min(20, numberSetting("AI_IMPORT_PAGES_PER_REQUEST", 12)),
    );
    const rawOverlap = Number(process.env.AI_IMPORT_PAGE_OVERLAP);
    const overlap = Math.max(
      0,
      Math.min(pagesPerRequest - 1, Number.isFinite(rawOverlap) ? rawOverlap : 0),
    );
    try {
      const source = await PDFDocument.load(buffer);
      if (source.getPageCount() <= pagesPerRequest)
        return this.geminiImport.extractPdf(buffer);

      const successful: Extract<GeminiImportResult, { status: "SUCCESS" }>[] = [];
      const fallbackReasons: string[] = [];
      const offsets: number[] = [];
      const step = Math.max(1, pagesPerRequest - overlap);
      for (let offset = 0; offset < source.getPageCount(); offset += step) {
        offsets.push(offset);
        if (offset + pagesPerRequest >= source.getPageCount()) break;
      }
      for (const [batchIndex, offset] of offsets.entries()) {
        const chunk = await PDFDocument.create();
        const indices = Array.from(
          { length: Math.min(pagesPerRequest, source.getPageCount() - offset) },
          (_, index) => offset + index,
        );
        const pages = await chunk.copyPages(source, indices);
        pages.forEach((page) => chunk.addPage(page));
        const chunkBytes = Buffer.from(await chunk.save());
        let result = await this.geminiImport.extractPdf(chunkBytes);
        if (result.status !== "SUCCESS") {
          try {
            const local = await extractPdfWithOcr(chunkBytes, 1, indices.length);
            fallbackReasons.push(`Cụm ${batchIndex + 1}: ${result.reason}`);
            successful.push({
              status: "SUCCESS",
              model: result.model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
              questions: local.questions.map((question) => ({
                ...question,
                sourcePage: (question.sourcePage || 1) + offset,
                extractionBatch: batchIndex + 1,
                recognitionProvider: ExtractionProvider.LOCAL_FALLBACK,
                recognitionModel: null,
              })),
              warnings: [
                `Cụm ${batchIndex + 1} dùng nhận diện nội bộ vì Gemini không khả dụng.`,
                ...local.warnings,
              ],
              usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
            });
            await onProgress?.(batchIndex + 1, offsets.length);
            continue;
          } catch {
            return result;
          }
        }
        const suspicious = result.questions.some(
          (question) =>
            (question.recognitionConfidence ?? 0) < 0.78 ||
            question.reviewFlags?.includes("NO_OPTIONS"),
        );
        if (
          suspicious &&
          process.env.AI_IMPORT_REVIEW_ENABLED === "true"
        ) {
          const reviewed = await this.geminiImport.extractPdf(
            chunkBytes,
            {
              model:
                process.env.GEMINI_REVIEW_MODEL ||
                process.env.GEMINI_MODEL ||
                "gemini-3.5-flash-lite",
            },
          );
          if (reviewed.status === "SUCCESS") {
            const quality = (questions: ImportedQuestion[]) =>
              questions.reduce(
                (score, question) =>
                  score +
                  (question.recognitionConfidence ?? 0) -
                  (question.reviewFlags?.includes("NO_OPTIONS") ? 1 : 0),
                0,
              );
            if (quality(reviewed.questions) > quality(result.questions))
              result = {
                ...reviewed,
                warnings: [
                  ...reviewed.warnings,
                  `Cụm ${batchIndex + 1} đã được kiểm tra lần hai vì có câu chưa chắc chắn.`,
                ],
              };
          }
        }
        successful.push({
          ...result,
          questions: result.questions.map((question) => ({
            ...question,
            sourcePage: (question.sourcePage || 1) + offset,
            extractionBatch: batchIndex + 1,
          })),
        });
        await onProgress?.(batchIndex + 1, offsets.length);
      }

      const merged = normalizeAndValidateQuestions(
        successful.flatMap((result) => result.questions),
        { deduplicate: true },
      );
      const questions = merged.questions.slice(0, 500);
      return {
        status: "SUCCESS",
        model: successful[0]?.model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        questions,
        warnings: [...new Set([
          ...successful.flatMap((result) => result.warnings),
          ...merged.warnings,
          ...fallbackReasons,
        ])],
        usage: {
          inputTokens: successful.reduce((sum, result) => sum + result.usage.inputTokens, 0),
          outputTokens: successful.reduce((sum, result) => sum + result.usage.outputTokens, 0),
          totalTokens: successful.reduce((sum, result) => sum + result.usage.totalTokens, 0),
        },
      };
    } catch {
      // Unit tests and legacy rows can contain non-PDF placeholder bytes. The
      // Gemini service still validates/falls back safely for those inputs.
      return this.geminiImport.extractPdf(buffer);
    }
  }

  async uploadSource(file: Upload, userId: string) {
    const maxBytes = numberSetting("UPLOAD_MAX_FILE_MB", 15) * 1024 * 1024;
    if (!file || !file.buffer || file.size > maxBytes || file.size < 8)
      throw new BadRequestException(`Tệp không hợp lệ hoặc vượt ${numberSetting("UPLOAD_MAX_FILE_MB", 15)} MB.`);
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const [recentSources, recentMaterials] = await Promise.all([
      this.prisma.examSource.count({ where: { uploadedById: userId, createdAt: { gte: since } } }),
      this.prisma.material.count({ where: { createdById: userId, createdAt: { gte: since } } }),
    ]);
    if (recentSources + recentMaterials >= numberSetting("UPLOADS_PER_USER_PER_HOUR", 20))
      throw new BadRequestException("Bạn đã đạt giới hạn tải lên trong một giờ. Vui lòng thử lại sau.");
    const checksum = createHash("sha256").update(file.buffer).digest("hex");
    const duplicate = await this.prisma.examSource.findFirst({
      where: { uploadedById: userId, checksum, status: { not: SourceImportStatus.FAILED } },
      orderBy: { createdAt: "desc" },
    });
    if (duplicate) return { ...duplicate, duplicate: true };
    await this.assertStorageQuota(userId, file.size);
    const imported = await probeExamSource(file);
    const fileKey = await save(file.buffer, imported.extension, "quarantine");
    const cleanFileName = normalizeOriginalFilename(file.originalname).slice(0, 180);
    return this.prisma.examSource.create({
      data: {
        fileKey,
        fileName: cleanFileName,
        mimeType: imported.mimeType,
        pageCount: imported.pageCount,
        sizeBytes: file.size,
        checksum,
        status: SourceImportStatus.QUEUED,
        progress: 5,
        statusMessage: "Đang chờ kiểm tra an toàn",
        uploadedById: userId,
      },
    });
  }

  async uploadSources(files: Upload[], userId: string) {
    if (!files?.length) throw new BadRequestException("Chưa chọn tệp đề.");
    if (files.length === 1) return this.uploadSource(files[0], userId);
    if (files.length > numberSetting("UPLOAD_MAX_IMAGE_FILES", 20))
      throw new BadRequestException(`Chỉ được chọn tối đa ${numberSetting("UPLOAD_MAX_IMAGE_FILES", 20)} ảnh.`);
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    if (totalBytes > numberSetting("UPLOAD_MAX_BATCH_MB", 50) * 1024 * 1024)
      throw new BadRequestException(`Một lượt ảnh chỉ được tối đa ${numberSetting("UPLOAD_MAX_BATCH_MB", 50)} MB.`);
    const output = await PDFDocument.create();
    for (const file of files) {
      const probe = await probeExamSource(file);
      if (!probe.mimeType.startsWith("image/"))
        throw new BadRequestException("Khi chọn nhiều tệp, tất cả phải là ảnh JPG hoặc PNG.");
      const embedded = probe.mimeType === "image/png"
        ? await output.embedPng(file.buffer)
        : await output.embedJpg(file.buffer);
      const page = output.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    }
    const buffer = Buffer.from(await output.save());
    return this.uploadSource({
      buffer,
      size: buffer.length,
      mimetype: "application/pdf",
      originalname: `${normalizeOriginalFilename(files[0].originalname).replace(/\.[^.]+$/, "").slice(0, 120)}-va-${files.length - 1}-anh.pdf`,
    }, userId);
  }

  private async assertStorageQuota(userId: string, incomingBytes: number) {
    const [allSources, userSources, allMaterials, userMaterials] = await Promise.all([
      this.prisma.examSource.aggregate({ _sum: { sizeBytes: true } }),
      this.prisma.examSource.aggregate({ where: { uploadedById: userId }, _sum: { sizeBytes: true } }),
      this.prisma.material.aggregate({ _sum: { sizeBytes: true } }),
      this.prisma.material.aggregate({ where: { createdById: userId }, _sum: { sizeBytes: true } }),
    ]);
    const total = (allSources._sum.sizeBytes || 0) + (allMaterials._sum.sizeBytes || 0);
    const byUser = (userSources._sum.sizeBytes || 0) + (userMaterials._sum.sizeBytes || 0);
    const totalQuota = numberSetting("UPLOAD_TOTAL_QUOTA_MB", 10240) * 1024 * 1024;
    const userQuota = numberSetting("UPLOAD_USER_QUOTA_MB", 2048) * 1024 * 1024;
    if (total + incomingBytes > totalQuota)
      throw new BadRequestException("Kho lưu trữ của trung tâm đã đầy. Vui lòng dọn tệp cũ hoặc tăng dung lượng.");
    if (byUser + incomingBytes > userQuota)
      throw new BadRequestException("Bạn đã dùng hết dung lượng tải lên được cấp.");
  }

  async processNextSource() {
    const next = await this.prisma.examSource.findFirst({
      where: { status: SourceImportStatus.QUEUED },
      orderBy: { createdAt: "asc" },
    });
    if (!next) return false;
    const claimed = await this.prisma.examSource.updateMany({
      where: { id: next.id, status: SourceImportStatus.QUEUED },
      data: { status: SourceImportStatus.SCANNING, progress: 15, statusMessage: "Đang quét mã độc" },
    });
    if (!claimed.count) return false;
    try {
      const buffer = await readFile(join(root, next.fileKey));
      await this.antivirus.scan(buffer);
      await this.prisma.examSource.update({
        where: { id: next.id },
        data: { status: SourceImportStatus.PROCESSING, progress: 45, statusMessage: "Đang nhận dạng nội dung" },
      });
      const imported = await withTimeout(
        inspectExamSource({ buffer, originalname: next.fileName, mimetype: next.mimeType }),
        numberSetting("IMPORT_TIMEOUT_MS", 180000),
      );
      const cleanKey = next.fileKey.replace(/^quarantine\//, "sources/");
      await mkdir(join(root, "sources"), { recursive: true });
      if (cleanKey !== next.fileKey) await rename(join(root, next.fileKey), join(root, cleanKey));
      await this.prisma.examSource.update({
        where: { id: next.id },
        data: {
          fileKey: cleanKey,
          pageCount: imported.pageCount,
          mimeType: imported.mimeType,
          importDraft: imported.questions as unknown as Prisma.InputJsonValue,
          importWarnings: imported.warnings as Prisma.InputJsonValue,
          status: SourceImportStatus.READY,
          progress: 100,
          statusMessage: "Sẵn sàng tạo đề",
          lastError: null,
          processedAt: new Date(),
        },
      });
    } catch (error) {
      const quarantined = error instanceof MalwareDetectedError;
      const message = error instanceof Error && error.message !== "IMPORT_TIMEOUT"
        ? error.message
        : "Xử lý tệp quá thời gian cho phép; hãy giảm dung lượng hoặc số trang.";
      await this.prisma.examSource.update({
        where: { id: next.id },
        data: {
          status: quarantined ? SourceImportStatus.QUARANTINED : SourceImportStatus.FAILED,
          progress: 100,
          statusMessage: quarantined ? "Tệp đã bị cách ly" : "Không thể xử lý tệp",
          lastError: message.slice(0, 500),
        },
      });
    }
    return true;
  }

  async processNextExam() {
    const next = await this.prisma.exam.findFirst({
      where: { extractionStatus: SourceImportStatus.QUEUED },
      include: {
        source: true,
        questions: { orderBy: { position: "asc" } },
      },
      orderBy: { createdAt: "asc" },
    });
    if (!next) return false;
    const claimed = await this.prisma.exam.updateMany({
      where: { id: next.id, extractionStatus: SourceImportStatus.QUEUED },
      data: {
        extractionStatus: SourceImportStatus.PROCESSING,
        extractionProgress: 25,
        extractionError: null,
        extractionWarnings: ["Đang đọc nội dung và nhận dạng câu hỏi."],
      },
    });
    if (!claimed.count) return false;
    let extractionProvider: ExtractionProvider = ExtractionProvider.LOCAL;
    let aiModel: string | null = null;
    let aiInputTokens: number | null = null;
    let aiOutputTokens: number | null = null;
    let aiFallbackReason: string | null = null;
    try {
      let extracted: { questions: ImportedQuestion[]; warnings: string[] };
      if (next.source.mimeType === "application/pdf") {
        // The exam file has already been cropped to the teacher-selected page
        // range. Sending only that file reduces Gemini tokens and avoids
        // extracting unrelated pages from the source document.
        const croppedPdf = await readFile(join(root, next.fileKey));
        const ai = await this.extractPdfWithGemini(
          croppedPdf,
          async (completed, total) => {
            await this.prisma.exam.updateMany({
              where: {
                id: next.id,
                extractionStatus: SourceImportStatus.PROCESSING,
              },
              data: {
                extractionProgress: Math.min(
                  80,
                  30 + Math.round((completed / total) * 50),
                ),
                extractionWarnings: [
                  `Đã xử lý cụm ${completed}/${total}; đang kiểm tra và ghép câu hỏi.`,
                ],
              },
            });
          },
        );
        if (ai.status === "SUCCESS") {
          const usedLocalFallback = ai.questions.some(
            (question) =>
              question.recognitionProvider === ExtractionProvider.LOCAL_FALLBACK,
          );
          extractionProvider = usedLocalFallback
            ? ExtractionProvider.LOCAL_FALLBACK
            : ExtractionProvider.GEMINI;
          aiModel = ai.model;
          aiInputTokens = ai.usage.inputTokens;
          aiOutputTokens = ai.usage.outputTokens;
          aiFallbackReason = usedLocalFallback
            ? "Một số cụm trang không dùng được Gemini và đã tự chuyển sang nhận diện nội bộ."
            : null;
          extracted = {
            questions: ai.questions.map((question) => ({
              ...question,
              recognitionProvider:
                question.recognitionProvider || ExtractionProvider.GEMINI,
              recognitionModel:
                question.recognitionProvider === ExtractionProvider.LOCAL_FALLBACK
                  ? null
                  : ai.model,
              sourcePage: question.sourcePage
                ? Math.min(
                    next.endPage,
                    Math.max(next.startPage, next.startPage + question.sourcePage - 1),
                  )
                : next.startPage,
            })),
            warnings: [...ai.warnings],
          };
        } else {
          if (ai.status !== "DISABLED") {
            extractionProvider = ExtractionProvider.LOCAL_FALLBACK;
            aiModel = ai.model;
            aiFallbackReason = ai.reason;
          }
          extracted = await withTimeout(
            extractPdfWithOcr(
              new Uint8Array(await readFile(join(root, next.source.fileKey))),
              next.startPage,
              next.endPage,
            ),
            numberSetting("IMPORT_TIMEOUT_MS", 180000),
          );
          extracted.questions = extracted.questions.map((question) => ({
            ...question,
            recognitionProvider:
              ai.status === "DISABLED"
                ? ExtractionProvider.LOCAL
                : ExtractionProvider.LOCAL_FALLBACK,
            recognitionModel: null,
          }));
          if (ai.status !== "DISABLED") extracted.warnings.unshift(ai.reason);
        }
      } else if (next.source.mimeType.includes("wordprocessingml")) {
        const docxBuffer = await readFile(join(root, next.source.fileKey));
        const formatted = await extractDocxFormattedText(docxBuffer);
        const ai = await this.geminiImport.extractText(formatted.text);
        if (ai.status === "SUCCESS") {
          extractionProvider = ExtractionProvider.GEMINI;
          aiModel = ai.model;
          aiInputTokens = ai.usage.inputTokens;
          aiOutputTokens = ai.usage.outputTokens;
          extracted = {
            questions: ai.questions.map((question) => ({
              ...question,
              recognitionProvider: ExtractionProvider.GEMINI,
              recognitionModel: ai.model,
              sourcePage: 1,
            })),
            warnings: [...ai.warnings, ...formatted.messages],
          };
        } else {
          if (ai.status !== "DISABLED") {
            extractionProvider = ExtractionProvider.LOCAL_FALLBACK;
            aiModel = ai.model;
            aiFallbackReason = ai.reason;
          }
          const provider =
            ai.status === "DISABLED"
              ? ExtractionProvider.LOCAL
              : ExtractionProvider.LOCAL_FALLBACK;
          extracted = {
            questions: Array.isArray(next.source.importDraft)
              ? (next.source.importDraft as unknown as ImportedQuestion[]).map(
                  (question) => ({
                    ...question,
                    recognitionProvider: provider,
                    recognitionModel: null,
                  }),
                )
              : [],
            warnings: [
              ...(ai.status !== "DISABLED" ? [ai.reason] : []),
              ...(Array.isArray(next.source.importWarnings)
                ? next.source.importWarnings.map(String)
                : []),
            ],
          };
        }
      } else {
        extracted = {
            questions: Array.isArray(next.source.importDraft)
              ? (next.source.importDraft as unknown as ImportedQuestion[]).map(
                  (question) => ({
                    ...question,
                    recognitionProvider: ExtractionProvider.LOCAL,
                    recognitionModel: null,
                  }),
                )
              : [],
            warnings: Array.isArray(next.source.importWarnings)
              ? next.source.importWarnings.map(String)
              : [],
          };
      }
      const correctionMemory = await this.prisma.recognitionCorrection.findMany({
        where: { sourceChecksum: next.source.checksum },
        select: { signature: true, action: true, correctedData: true },
        orderBy: { updatedAt: "desc" },
      });
      const learned = applyCorrectionMemory(extracted.questions, correctionMemory);
      const validated = normalizeAndValidateQuestions(learned.questions, {
        deduplicate: true,
      });
      extracted.questions = validated.questions;
      extracted.warnings = [...new Set([...extracted.warnings, ...validated.warnings])];
      if (learned.applied || learned.suppressed)
        extracted.warnings.push(
          `Đã áp dụng ${learned.applied} bản sửa và loại ${learned.suppressed} câu nhận diện nhầm từ lần giáo viên duyệt trước.`,
        );
      if (extracted.questions.length > 500)
        extracted.warnings.push(
          `Tệp nhận diện ${extracted.questions.length} câu; hệ thống chỉ nhập 500 câu đầu tiên cho một đề.`,
        );
      const existingBySignature = new Map(
        next.questions.map((question) => [questionSignature(question), question]),
      );
      const existingBySource = new Map<string, typeof next.questions>();
      for (const question of next.questions) {
        const key = `${question.sourcePage || 0}|${question.sourceLabel || ""}|${question.kind}`;
        existingBySource.set(key, [...(existingBySource.get(key) || []), question]);
      }
      const matchedExistingIds = new Set<string>();
      const questionData = extracted.questions.slice(0, 500).map((question) => {
        const sourceKey = `${question.sourcePage || 0}|${question.sourceLabel || ""}|${question.kind}`;
        const sourceMatches = existingBySource.get(sourceKey) || [];
        const existing =
          existingBySignature.get(questionSignature(question)) ||
          (sourceMatches.length === 1 ? sourceMatches[0] : undefined);
        if (existing) matchedExistingIds.add(existing.id);
        return {
        examId: next.id,
        position: question.position,
        kind: question.kind,
        taskType: question.taskType || existing?.taskType || QuestionTaskType.GENERAL,
        answer: existing?.answer || question.answer || null,
        explanation: existing?.explanation || question.explanation || null,
        points: existing?.points || question.points || 1,
        sourceLabel: question.sourceLabel || null,
        section: question.section || null,
        content: question.content || `Câu ${question.position}`,
        options: question.options as Prisma.InputJsonValue,
        interactionData: question.interactionData
          ? question.interactionData as Prisma.InputJsonValue
          : Prisma.JsonNull,
        sourcePage: question.sourcePage || null,
        recognitionConfidence: question.recognitionConfidence ?? 0.5,
        recognitionProvider:
          question.recognitionProvider || extractionProvider,
        recognitionModel: question.recognitionModel || null,
        extractionBatch: question.extractionBatch || null,
        reviewFlags: (question.reviewFlags ?? ["LEGACY_IMPORT", "LOW_CONFIDENCE"]) as Prisma.InputJsonValue,
        sourceBounds: question.sourceBounds
          ? (question.sourceBounds as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        reviewedAt: question.reviewFlags?.includes("LEARNED_CORRECTION")
          ? new Date()
          : null as Date | null,
        };
      });
      for (const existing of next.questions) {
        // Only teacher-confirmed/manual questions survive a fresh extraction.
        // Auto-detected rows that disappeared are stale false positives (for
        // example vocabulary entries or answer grids) and must be removed.
        if (
          existing.reviewedAt &&
          !matchedExistingIds.has(existing.id)
        )
          questionData.push({
            examId: next.id,
            position: questionData.length + 1,
            kind: existing.kind,
            taskType: existing.taskType,
            answer: existing.answer,
            explanation: existing.explanation,
            points: existing.points,
            sourceLabel: existing.sourceLabel,
            section: existing.section,
            content: existing.content || `Câu ${existing.position}`,
            options: (existing.options || []) as Prisma.InputJsonValue,
            interactionData: existing.interactionData || Prisma.JsonNull,
            sourcePage: existing.sourcePage,
            recognitionConfidence: existing.recognitionConfidence,
            recognitionProvider: existing.recognitionProvider,
            recognitionModel: existing.recognitionModel,
            extractionBatch: existing.extractionBatch,
            reviewFlags: (existing.reviewFlags || []) as Prisma.InputJsonValue,
            sourceBounds: existing.sourceBounds || Prisma.JsonNull,
            reviewedAt: existing.reviewedAt,
          });
      }
      questionData.sort((a, b) => a.position - b.position);
      await this.prisma.$transaction(async (tx) => {
        await tx.examQuestion.deleteMany({ where: { examId: next.id } });
        if (questionData.length)
          await tx.examQuestion.createMany({ data: questionData.slice(0, 500) });
        await tx.exam.update({
          where: { id: next.id },
          data: {
            extractionStatus: SourceImportStatus.READY,
            extractionProgress: 100,
            extractionError: null,
            extractedAt: new Date(),
            extractionWarnings: extracted.warnings as Prisma.InputJsonValue,
            extractionProvider,
            aiModel,
            aiInputTokens,
            aiOutputTokens,
            aiFallbackReason,
          },
        });
      });
    } catch (error) {
      const message = error instanceof Error && error.message !== "IMPORT_TIMEOUT"
        ? error.message
        : "Trích xuất câu hỏi quá thời gian cho phép; hãy chọn ít trang hơn.";
      await this.prisma.exam.update({
        where: { id: next.id },
        data: {
          extractionStatus: SourceImportStatus.FAILED,
          extractionProgress: 100,
          extractionError: message.slice(0, 500),
          extractionWarnings: ["Không thể hoàn tất trích xuất. Bạn có thể thử lại hoặc nhập câu thủ công."],
          extractionProvider,
          aiModel,
          aiInputTokens,
          aiOutputTokens,
          aiFallbackReason,
        },
      });
    }
    return true;
  }

  async storageStats() {
    const [source, material, byStatus] = await Promise.all([
      this.prisma.examSource.aggregate({ _sum: { sizeBytes: true }, _count: true }),
      this.prisma.material.aggregate({ _sum: { sizeBytes: true }, _count: true }),
      this.prisma.examSource.groupBy({ by: ["status"], _count: true }),
    ]);
    const usedBytes = (source._sum.sizeBytes || 0) + (material._sum.sizeBytes || 0);
    return {
      usedBytes,
      quotaBytes: numberSetting("UPLOAD_TOTAL_QUOTA_MB", 10240) * 1024 * 1024,
      sources: source._count,
      materials: material._count,
      byStatus,
    };
  }

  async cleanupUnusedSources() {
    const cutoff = new Date(Date.now() - numberSetting("SOURCE_RETENTION_DAYS", 30) * 86400000);
    const items = await this.prisma.examSource.findMany({
      where: {
        createdAt: { lt: cutoff },
        exams: { none: {} },
        status: { in: [SourceImportStatus.FAILED, SourceImportStatus.QUARANTINED] },
      },
      select: { id: true, fileKey: true },
      take: 100,
    });
    for (const item of items) {
      await rm(join(root, item.fileKey), { force: true }).catch(() => undefined);
      await this.prisma.examSource.delete({ where: { id: item.id } });
    }
    return items.length;
  }

  async sources(userId: string, role: Role) {
    const items = await this.prisma.examSource.findMany({
      where: role === Role.ADMIN ? {} : { uploadedById: userId },
      include: { _count: { select: { exams: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return items.map((item) => ({
      ...item,
      fileName: normalizeOriginalFilename(item.fileName),
    }));
  }

  async retrySource(id: string, userId: string, role: Role) {
    const source = await this.prisma.examSource.findUnique({ where: { id } });
    if (!source) throw new NotFoundException();
    if (role !== Role.ADMIN && source.uploadedById !== userId) throw new ForbiddenException();
    if (source.status !== SourceImportStatus.FAILED && source.status !== SourceImportStatus.QUARANTINED)
      throw new BadRequestException("Chỉ có thể thử lại tệp đang lỗi hoặc bị cách ly.");
    return this.prisma.examSource.update({
      where: { id },
      data: { status: SourceImportStatus.QUEUED, progress: 5, statusMessage: "Đang chờ kiểm tra lại", lastError: null },
    });
  }

  async deleteSource(id: string, userId: string, role: Role) {
    const source = await this.prisma.examSource.findUnique({ where: { id }, include: { _count: { select: { exams: true } } } });
    if (!source) throw new NotFoundException();
    if (role !== Role.ADMIN && source.uploadedById !== userId) throw new ForbiddenException();
    if (source._count.exams) throw new BadRequestException("Tệp đang được một đề sử dụng nên không thể xóa.");
    if (source.status === SourceImportStatus.QUEUED || source.status === SourceImportStatus.SCANNING || source.status === SourceImportStatus.PROCESSING)
      throw new BadRequestException("Hãy đợi tệp xử lý xong rồi mới xóa.");
    await this.prisma.examSource.delete({ where: { id } });
    await rm(join(root, source.fileKey), { force: true }).catch(() => undefined);
    return { deleted: true };
  }

  async createExam(
    data: {
      sourceId: string;
      title: string;
      summary?: string;
      schoolLevel: string;
      grade: number;
      startPage: number;
      endPage: number;
      durationMinutes?: number;
      answerText?: string;
      extractQuestions?: boolean;
      showAnswers?: boolean;
    },
    userId: string,
    role: Role,
  ) {
    if (
      !data ||
      typeof data.title !== "string" ||
      !data.title.trim() ||
      data.title.length > 160 ||
      typeof data.sourceId !== "string" ||
      (data.answerText && typeof data.answerText !== "string")
    )
      throw new BadRequestException("Thông tin đề không hợp lệ.");
    assertLevel(data.schoolLevel, Number(data.grade));
    const source = await this.prisma.examSource.findUnique({
      where: { id: data.sourceId },
    });
    if (!source) throw new NotFoundException("Không tìm thấy PDF nguồn.");
    if (role !== Role.ADMIN && source.uploadedById !== userId)
      throw new ForbiddenException();
    if (source.status !== SourceImportStatus.READY)
      throw new BadRequestException(
        source.status === SourceImportStatus.FAILED || source.status === SourceImportStatus.QUARANTINED
          ? source.lastError || "Tệp nguồn không thể sử dụng."
          : "Tệp vẫn đang được kiểm tra và nhận dạng; vui lòng đợi hoàn tất.",
      );
    const start = source.mimeType === "application/pdf" ? Number(data.startPage) : 1,
      end = source.mimeType === "application/pdf" ? Number(data.endPage) : 1,
      duration = Number(data.durationMinutes ?? 45);
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 1 ||
      end < start ||
      end > source.pageCount ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 240
    )
      throw new BadRequestException("Khoảng trang/thời lượng không hợp lệ.");
    const keys = parseKeys(data.answerText || "");
    const sourceBytes = await readFile(join(root, source.fileKey));
    let fileKey = source.fileKey;
    let extracted: { questions: ImportedQuestion[]; warnings: string[] };
    const aiEnabled =
      process.env.AI_IMPORT_ENABLED === "true" &&
      Boolean(process.env.GEMINI_API_KEY?.trim());
    const queueExtraction =
      (source.mimeType === "application/pdf" ||
        (source.mimeType.includes("wordprocessingml") && aiEnabled)) &&
      data.extractQuestions !== false;
    if (source.mimeType === "application/pdf") {
      const pdf = await PDFDocument.load(sourceBytes);
      const output = await PDFDocument.create();
      const pages = await output.copyPages(
        pdf,
        Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index),
      );
      pages.forEach((page) => output.addPage(page));
      fileKey = await save(await output.save(), "pdf");
      extracted = queueExtraction
        ? { questions: [], warnings: ["Tệp đang được xử lý nền; bạn có thể rời trang và quay lại sau."] }
        : { questions: [], warnings: [] };
    } else if (queueExtraction) {
      extracted = {
        questions: [],
        warnings: ["Tệp Word đang được AI chuẩn hóa câu hỏi trong nền; bạn có thể rời trang và quay lại sau."],
      };
    } else {
      const draft = Array.isArray(source.importDraft)
        ? (source.importDraft as unknown as ImportedQuestion[])
        : [];
      extracted = data.extractQuestions === false
        ? { questions: [], warnings: [] }
        : {
            questions: draft,
            warnings: Array.isArray(source.importWarnings)
              ? source.importWarnings.map(String)
              : [],
          };
    }
    if (extracted.questions.length > 500)
      extracted.warnings.push(
        `PDF nhận diện ${extracted.questions.length} câu; hệ thống chỉ nhập 500 câu đầu tiên cho một đề.`,
      );
    const questionData = extracted.questions.slice(0, 500).map((question) => ({
      ...question,
      options: question.options as Prisma.InputJsonValue,
      interactionData: question.interactionData
        ? question.interactionData as Prisma.InputJsonValue
        : Prisma.JsonNull,
      recognitionConfidence: question.recognitionConfidence ?? 0.5,
      reviewFlags: (question.reviewFlags ?? ["LEGACY_IMPORT", "LOW_CONFIDENCE"]) as Prisma.InputJsonValue,
      sourceBounds: question.sourceBounds
        ? (question.sourceBounds as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      answer: keys.get(question.position) || question.answer || null,
      explanation: question.explanation || null,
      points: question.points || 1,
    }));
    for (const [position, answer] of keys) {
      if (!questionData.some((question) => question.position === position))
        questionData.push({
          position,
          sourceLabel: String(position),
          section: null,
          content: `Câu ${position}`,
          options: [] as Prisma.InputJsonValue,
          interactionData: Prisma.JsonNull,
          kind: /^[A-D]$/i.test(answer)
            ? QuestionKind.SINGLE_CHOICE
            : QuestionKind.SHORT_TEXT,
          sourcePage: start,
          recognitionConfidence: 1,
          reviewFlags: [] as Prisma.InputJsonValue,
          sourceBounds: Prisma.JsonNull,
          answer,
          explanation: null,
          points: 1,
        });
    }
    questionData.sort((a, b) => a.position - b.position);
    return this.prisma.exam.create({
      data: {
        slug: slug(data.title),
        title: data.title.slice(0, 160),
        summary: (data.summary || "").slice(0, 12000),
        schoolLevel: data.schoolLevel as SchoolLevel,
        grade: Number(data.grade),
        durationMinutes: duration,
        showAnswers: data.showAnswers !== false,
        sourceId: source.id,
        startPage: start,
        endPage: end,
        fileKey,
        createdById: userId,
        extractedAt: queueExtraction ? null : (extracted.questions.length ? new Date() : null),
        extractionWarnings: extracted.warnings as Prisma.InputJsonValue,
        extractionStatus: queueExtraction ? SourceImportStatus.QUEUED : SourceImportStatus.READY,
        extractionProgress: queueExtraction ? 5 : 100,
        extractionError: null,
        questions: {
          create: questionData,
        },
      },
      include: { questions: { orderBy: { position: "asc" } } },
    });
  }

  async staffExams(userId: string, role: Role) {
    const items = await this.prisma.exam.findMany({
      where: role === Role.ADMIN ? {} : { createdById: userId },
      include: {
        questions: { orderBy: { position: "asc" } },
        source: { select: { fileName: true, mimeType: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return items.map((exam) => ({
      ...exam,
      source: {
        ...exam.source,
        fileName: normalizeOriginalFilename(exam.source.fileName),
      },
    }));
  }

  examTemplate() {
    return createExamTemplate();
  }

  private async recalculateExamAttempts(examId: string) {
    const [exam, attempts] = await Promise.all([
      this.prisma.exam.findUnique({
        where: { id: examId },
        include: { questions: { orderBy: { position: "asc" } } },
      }),
      this.prisma.examAttempt.findMany({
        where: {
          examId,
          status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.GRADED] },
        },
      }),
    ]);
    if (!exam || attempts.length === 0) return;
    for (const attempt of attempts) {
      const answers = cleanAnswers(attempt.answers || {});
      const manual = manualScoresRecord(attempt.manualScores);
      const score = this.scoreAttempt(
        exam.questions,
        answers,
        manual,
        exam.showAnswers,
      );
      await this.prisma.examAttempt.update({
        where: { id: attempt.id },
        data: {
          earned: score.earned,
          possible: score.possible,
          manualEarned: score.manualEarned,
          manualPossible: score.manualPossible,
          pending: score.pending,
          status:
            score.pending > 0 ? AttemptStatus.SUBMITTED : AttemptStatus.GRADED,
        },
      });
    }
  }

  async updateExamDetails(
    examId: string,
    body: {
      title?: string;
      summary?: string;
      schoolLevel?: string;
      grade?: number;
      durationMinutes?: number;
      showAnswers?: boolean;
    },
    userId: string,
    role: Role,
  ) {
    const exam = await this.ownedExam(examId, userId, role);
    const data: Prisma.ExamUpdateInput = {};
    if (typeof body.title === "string") {
      const cleanTitle = body.title.trim();
      if (cleanTitle.length < 3)
        throw new BadRequestException("Tên đề cần ít nhất 3 ký tự.");
      data.title = cleanTitle.slice(0, 160);
    }
    if (typeof body.summary === "string") {
      data.summary = body.summary.trim().slice(0, 12000);
    }
    if (body.schoolLevel !== undefined) {
      if (!Object.values(SchoolLevel).includes(body.schoolLevel as SchoolLevel))
        throw new BadRequestException("Cấp học không hợp lệ.");
      data.schoolLevel = body.schoolLevel as SchoolLevel;
    }
    if (body.grade !== undefined) {
      const g = Number(body.grade);
      if (!Number.isInteger(g) || g < 0 || g > 12)
        throw new BadRequestException("Khối lớp không hợp lệ.");
      data.grade = g;
    }
    if (body.durationMinutes !== undefined) {
      const d = Number(body.durationMinutes);
      if (!Number.isInteger(d) || d < 1 || d > 240)
        throw new BadRequestException("Thời lượng làm bài cần từ 1 đến 240 phút.");
      data.durationMinutes = d;
    }
    if (typeof body.showAnswers === "boolean") {
      data.showAnswers = body.showAnswers;
    }
    const updated = await this.prisma.exam.update({
      where: { id: exam.id },
      data,
      include: {
        questions: { orderBy: { position: "asc" } },
        source: { select: { fileName: true, mimeType: true } },
      },
    });
    this.realtime.invalidatePublicCache("exams:");
    if (updated.status === ContentStatus.PUBLISHED) {
      this.realtime.emitPublic("EXAM_UPDATED", { id: updated.id, slug: updated.slug });
    }
    return updated;
  }

  async quickCreateExamFromText(
    body: {
      title: string;
      summary?: string;
      schoolLevel: string;
      grade: number;
      durationMinutes?: number;
      showAnswers?: boolean;
      rawText: string;
      answerText?: string;
      autoPublish?: boolean;
    },
    userId: string,
    role: Role,
  ) {
    if (
      !body.title?.trim() ||
      !Object.values(SchoolLevel).includes(body.schoolLevel as SchoolLevel) ||
      !Number.isInteger(Number(body.grade)) ||
      Number(body.grade) < 0 ||
      Number(body.grade) > 12
    ) {
      throw new BadRequestException("Thông tin đề chưa hợp lệ.");
    }
    const rawText = (body.rawText || "").trim();
    if (rawText.length < 10) {
      throw new BadRequestException("Vui lòng dán nội dung câu hỏi hoặc bảng Excel.");
    }
    const duration = Number(body.durationMinutes ?? 45);
    if (!Number.isInteger(duration) || duration < 1 || duration > 240) {
      throw new BadRequestException("Thời lượng làm bài không hợp lệ.");
    }
    const keys = parseKeys(body.answerText || "");

    // Support both raw exam text (Question 1: ... A. ... B. ...) AND tab-separated Excel copy-paste rows
    let questions: ImportedQuestion[] = [];
    let warnings: string[] = [];
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const tabLines = lines.filter((l) => l.includes("\t"));
    if (tabLines.length >= 2 && lines[0].includes("\t")) {
      const cols = lines[0]
        .split("\t")
        .map((c) => c.trim().toLocaleLowerCase("vi"));
      const hasHeader = cols.some((c) =>
        ["nội dung", "noi dung", "câu hỏi", "cau hoi", "content", "question"].some(
          (k) => c.includes(k),
        ),
      );
      const startIdx = hasHeader ? 1 : 0;
      const contentIdx = hasHeader
        ? cols.findIndex((c) =>
            ["nội dung", "noi dung", "câu hỏi", "cau hoi", "content"].some((k) =>
              c.includes(k),
            ),
          )
        : 0;
      const sectionIdx = hasHeader
        ? cols.findIndex((c) => ["phần", "phan", "section", "chủ đề"].some((k) => c.includes(k)))
        : -1;
      const aIdx = hasHeader ? cols.findIndex((c) => c === "a" || c.endsWith(" a")) : 1;
      const bIdx = hasHeader ? cols.findIndex((c) => c === "b" || c.endsWith(" b")) : 2;
      const cIdx = hasHeader ? cols.findIndex((c) => c === "c" || c.endsWith(" c")) : 3;
      const dIdx = hasHeader ? cols.findIndex((c) => c === "d" || c.endsWith(" d")) : 4;
      const ansIdx = hasHeader
        ? cols.findIndex((c) => ["đáp án", "dap an", "answer", "key"].some((k) => c.includes(k)))
        : 5;

      for (let i = startIdx; i < lines.length; i++) {
        const parts = lines[i].split("\t").map((p) => p.trim());
        const cText = parts[contentIdx >= 0 ? contentIdx : 0] || "";
        if (!cText) continue;
        const rawOpts = [
          aIdx >= 0 ? parts[aIdx] : "",
          bIdx >= 0 ? parts[bIdx] : "",
          cIdx >= 0 ? parts[cIdx] : "",
          dIdx >= 0 ? parts[dIdx] : "",
        ];
        const opts = rawOpts
          .map((v, idx) => {
            if (!v) return "";
            const letter = String.fromCharCode(65 + idx);
            const stripped = v.replace(new RegExp(`^${letter}[.):\\-]\\s*`, "i"), "").trim();
            return `${letter}. ${stripped || v}`;
          })
          .filter(Boolean);
        const ans = ansIdx >= 0 && parts[ansIdx] ? parts[ansIdx] : undefined;
        questions.push({
          position: questions.length + 1,
          sourceLabel: String(questions.length + 1),
          section: sectionIdx >= 0 && parts[sectionIdx] ? parts[sectionIdx] : null,
          content: cText,
          options: opts,
          kind: opts.length >= 2 ? QuestionKind.SINGLE_CHOICE : QuestionKind.SHORT_TEXT,
          answer: ans
            ? ans.match(/^([A-H])(?:\b|[.):-])/i)?.[1]?.toUpperCase() || ans
            : null,
          points: 1,
          sourcePage: 1,
          recognitionConfidence: 1,
          reviewFlags: [],
          sourceBounds: null,
        });
      }
    }

    if (questions.length === 0) {
      const parsed = parseQuestionTextLayout(rawText, 1);
      questions = parsed.questions;
      warnings = parsed.warnings;
    }

    const validatedQuick = normalizeAndValidateQuestions(questions, {
      deduplicate: true,
    });
    questions = validatedQuick.questions;
    warnings = [...new Set([...warnings, ...validatedQuick.warnings])];

    if (questions.length === 0) {
      throw new BadRequestException(
        "Không nhận diện được câu hỏi nào từ văn bản đã dán. Hãy đảm bảo mỗi câu bắt đầu bằng 'Câu 1:', 'Question 1:' hoặc '1.' kèm các phương án A. B. C. D.",
      );
    }

    // Create a lightweight virtual PDF source so schema relation is satisfied cleanly
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([595, 842]);
    const pdfBytes = Buffer.from(await pdfDoc.save());
    const fileKey = await save(pdfBytes, "pdf", "sources");
    const checksum = createHash("sha256").update(rawText).digest("hex");

    const source = await this.prisma.examSource.create({
      data: {
        fileKey,
        fileName: `${slug(body.title)}.txt`,
        mimeType: "text/plain",
        pageCount: 1,
        sizeBytes: Buffer.byteLength(rawText, "utf8"),
        checksum,
        status: SourceImportStatus.READY,
        progress: 100,
        statusMessage: "Tạo nhanh từ văn bản",
        importDraft: questions as unknown as Prisma.InputJsonValue,
        importWarnings: warnings as Prisma.InputJsonValue,
        processedAt: new Date(),
        uploadedById: userId,
      },
    });

    const questionData = questions.slice(0, 500).map((q, idx) => {
      const pos = idx + 1;
      return {
        position: pos,
        sourceLabel: q.sourceLabel || String(pos),
        section: q.section || null,
        content: q.content.slice(0, 8000),
        options: (q.options || []) as Prisma.InputJsonValue,
        interactionData: q.interactionData
          ? (q.interactionData as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        kind: q.kind || QuestionKind.SINGLE_CHOICE,
        taskType: q.taskType || QuestionTaskType.GENERAL,
        sourcePage: 1,
        recognitionConfidence: 1,
        recognitionProvider: ExtractionProvider.MANUAL,
        reviewFlags: (q.reviewFlags || []) as Prisma.InputJsonValue,
        sourceBounds: Prisma.JsonNull,
        answer: keys.get(pos) || q.answer || null,
        explanation: q.explanation || null,
        points: q.points || 1,
        reviewedAt: (q.reviewFlags || []).length ? null : new Date(),
      };
    });

    const targetStatus =
      body.autoPublish && role === Role.ADMIN
        ? ContentStatus.PUBLISHED
        : ContentStatus.DRAFT;

    return this.prisma.exam.create({
      data: {
        slug: slug(body.title),
        title: body.title.trim().slice(0, 160),
        summary: (body.summary || "").trim().slice(0, 12000),
        schoolLevel: body.schoolLevel as SchoolLevel,
        grade: Number(body.grade),
        durationMinutes: duration,
        showAnswers: body.showAnswers !== false,
        status: targetStatus,
        sourceId: source.id,
        startPage: 1,
        endPage: 1,
        fileKey,
        createdById: userId,
        extractedAt: new Date(),
        extractionWarnings: warnings as Prisma.InputJsonValue,
        extractionStatus: SourceImportStatus.READY,
        extractionProgress: 100,
        extractionError: null,
        questions: {
          create: questionData,
        },
      },
      include: {
        questions: { orderBy: { position: "asc" } },
        source: { select: { fileName: true, mimeType: true } },
      },
    });
  }

  async probeUploadedFile(file: Upload) {
    const maxBytes = numberSetting("UPLOAD_MAX_FILE_MB", 15) * 1024 * 1024;
    if (!file || !file.buffer || file.size > maxBytes || file.size < 8) {
      throw new BadRequestException(
        `Tệp không hợp lệ hoặc vượt ${numberSetting("UPLOAD_MAX_FILE_MB", 15)} MB.`,
      );
    }
    const probe = await probeExamSource(file);
    return {
      fileName: normalizeOriginalFilename(file.originalname).slice(0, 180),
      extension: probe.extension,
      mimeType: probe.mimeType,
      pageCount: probe.pageCount,
      sizeBytes: file.size,
    };
  }

  async importExamFileDirect(
    file: Upload,
    data: {
      title: string;
      summary?: string;
      schoolLevel: string;
      grade: number;
      startPage?: number;
      endPage?: number;
      durationMinutes?: number;
      answerText?: string;
      showAnswers?: boolean;
      extractQuestions?: boolean;
    },
    userId: string,
    role: Role,
  ) {
    const maxBytes = numberSetting("UPLOAD_MAX_FILE_MB", 15) * 1024 * 1024;
    if (!file || !file.buffer || file.size > maxBytes || file.size < 8) {
      throw new BadRequestException(
        `Tệp không hợp lệ hoặc vượt ${numberSetting("UPLOAD_MAX_FILE_MB", 15)} MB.`,
      );
    }
    if (!data?.title?.trim() || data.title.length > 160) {
      throw new BadRequestException("Vui lòng nhập tên đề thi hợp lệ.");
    }
    assertLevel(data.schoolLevel, Number(data.grade));
    await this.assertStorageQuota(userId, file.size);
    await this.antivirus.scan(file.buffer);

    const probed = await probeExamSource(file);
    const cleanFileName = normalizeOriginalFilename(file.originalname).slice(0, 180);
    const checksum = createHash("sha256").update(file.buffer).digest("hex");

    let source = await this.prisma.examSource.findFirst({
      where: {
        uploadedById: userId,
        checksum,
        status: SourceImportStatus.READY,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!source) {
      const inspected = await withTimeout(
        inspectExamSource({
          buffer: file.buffer,
          originalname: cleanFileName,
          mimetype: probed.mimeType,
        }),
        numberSetting("IMPORT_TIMEOUT_MS", 180000),
      );
      const fileKey = await save(file.buffer, inspected.extension, "sources");
      const validatedDraft = normalizeAndValidateQuestions(inspected.questions, {
        deduplicate: inspected.extension !== "xlsx",
      });
      source = await this.prisma.examSource.create({
        data: {
          fileKey,
          fileName: cleanFileName,
          mimeType: inspected.mimeType,
          pageCount: inspected.pageCount,
          sizeBytes: file.size,
          checksum,
          importDraft: validatedDraft.questions as unknown as Prisma.InputJsonValue,
          importWarnings: [
            ...new Set([...inspected.warnings, ...validatedDraft.warnings]),
          ] as Prisma.InputJsonValue,
          status: SourceImportStatus.READY,
          progress: 100,
          statusMessage: "Sẵn sàng tạo đề",
          processedAt: new Date(),
          uploadedById: userId,
        },
      });
    }

    const startPage =
      source.mimeType === "application/pdf"
        ? Math.max(1, Math.min(source.pageCount, Number(data.startPage || 1)))
        : 1;
    const endPage =
      source.mimeType === "application/pdf"
        ? Math.max(
            startPage,
            Math.min(source.pageCount, Number(data.endPage || source.pageCount)),
          )
        : 1;

    return this.createExam(
      {
        sourceId: source.id,
        title: data.title,
        summary: data.summary,
        schoolLevel: data.schoolLevel,
        grade: Number(data.grade),
        startPage,
        endPage,
        durationMinutes: data.durationMinutes ? Number(data.durationMinutes) : 45,
        answerText: data.answerText,
        extractQuestions: data.extractQuestions !== false,
        showAnswers: data.showAnswers !== false,
      },
      userId,
      role,
    );
  }

  async exportExamExcel(id: string, userId: string, role: Role) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: "asc" } } },
    });
    if (!exam) throw new NotFoundException("Không tìm thấy đề thi.");
    if (role !== Role.ADMIN && exam.createdById !== userId) {
      throw new ForbiddenException();
    }
    const buffer = await exportExamToExcel(exam);
    const safeName = `${exam.slug || "de-thi"}.xlsx`;
    return { buffer, fileName: safeName };
  }

  async uploadQuestionMedia(file: Upload, userId: string) {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException("Chưa chọn tệp hình ảnh hoặc âm thanh.");
    }
    await this.assertStorageQuota(userId, file.size);
    await this.antivirus.scan(file.buffer);
    const name = file.originalname.toLowerCase();
    const isPng = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpg = file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    const isWebp =
      file.buffer.subarray(0, 4).toString() === "RIFF" &&
      file.buffer.subarray(8, 12).toString() === "WEBP";
    const isMp3 =
      file.buffer.subarray(0, 3).toString() === "ID3" ||
      (file.buffer[0] === 0xff && (file.buffer[1] & 0xe0) === 0xe0) ||
      name.endsWith(".mp3");
    const isWav =
      file.buffer.subarray(0, 4).toString() === "RIFF" &&
      file.buffer.subarray(8, 12).toString() === "WAVE";
    const isOgg = file.buffer.subarray(0, 4).toString() === "OggS";
    const isM4a =
      file.buffer.subarray(4, 8).toString() === "ftyp" || name.endsWith(".m4a");

    let ext: "png" | "jpg" | "webp" | "wav" | "ogg" | "m4a" | "mp3" = "png";
    let mediaType: "image" | "audio" = "image";
    if (isPng) {
      ext = "png";
      mediaType = "image";
    } else if (isJpg) {
      ext = "jpg";
      mediaType = "image";
    } else if (isWebp) {
      ext = "webp";
      mediaType = "image";
    } else if (isWav) {
      ext = "wav";
      mediaType = "audio";
    } else if (isOgg) {
      ext = "ogg";
      mediaType = "audio";
    } else if (isM4a && !isPng && !isJpg) {
      ext = "m4a";
      mediaType = "audio";
    } else if (isMp3) {
      ext = "mp3";
      mediaType = "audio";
    } else {
      throw new BadRequestException(
        "Chỉ hỗ trợ hình ảnh (PNG, JPG, WEBP) hoặc âm thanh (MP3, WAV, M4A, OGG).",
      );
    }

    const fileKey = await save(file.buffer, ext, "media");
    const fileName = fileKey.replace(/^media\//, "");
    const url = `/api/public-content/question-media/${encodeURIComponent(fileName)}`;
    const markdown =
      mediaType === "audio"
        ? `![Audio](${url})`
        : `![Hình minh họa](${url})`;
    return {
      url,
      fileName,
      mediaType,
      markdown,
    };
  }

  async questionMediaFile(fileName: string) {
    const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, "");
    if (!cleanName) throw new NotFoundException();
    const fullPath = safeFilePath(`media/${cleanName}`);
    await access(fullPath).catch(() => {
      throw new NotFoundException("Không tìm thấy tệp phương tiện.");
    });
    const ext = cleanName.split(".").pop()?.toLowerCase() || "";
    const mimeMap: Record<string, string> = {
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      mp3: "audio/mpeg",
      wav: "audio/wav",
      m4a: "audio/mp4",
      ogg: "audio/ogg",
    };
    return {
      fullPath,
      stream: createReadStream(fullPath),
      mime: mimeMap[ext] || "application/octet-stream",
      name: cleanName,
    };
  }

  async updateKeys(
    examId: string,
    answerText: string,
    userId: string,
    role: Role,
  ) {
    const exam = await this.ownedExam(examId, userId, role);
    if (exam.extractionStatus === SourceImportStatus.QUEUED || exam.extractionStatus === SourceImportStatus.PROCESSING)
      throw new BadRequestException("Đề đang được trích xuất; hãy đợi hoàn tất trước khi sửa.");
    const keys = parseKeys(answerText);
    await this.prisma.$transaction([
      this.prisma.examQuestion.updateMany({
        where: { examId },
        data: { answer: null },
      }),
      ...[...keys].map(([position, answer]) =>
        this.prisma.examQuestion.upsert({
          where: { examId_position: { examId, position } },
          update: { answer },
          create: {
            examId,
            position,
            sourceLabel: String(position),
            content: `Câu ${position}`,
            options: [],
            answer,
            kind: /^[A-D]$/i.test(answer)
              ? QuestionKind.SINGLE_CHOICE
              : QuestionKind.SHORT_TEXT,
            recognitionProvider: ExtractionProvider.MANUAL,
          },
        }),
      ),
    ]);
    await this.recalculateExamAttempts(examId);
    return this.prisma.exam.findUnique({
      where: { id: examId },
      include: { questions: { orderBy: { position: "asc" } } },
    });
  }

  async upsertQuestion(
    examId: string,
    body: {
      position: number;
      answer?: string;
      explanation?: string;
      kind?: QuestionKind;
      taskType?: QuestionTaskType;
      points?: number;
      content?: string;
      section?: string;
      options?: string[];
      interactionData?: {
        matchingLeft?: string[];
        matchingRight?: string[];
        orderingItems?: string[];
      } | null;
    },
    userId: string,
    role: Role,
  ) {
    const exam = await this.ownedExam(examId, userId, role);
    if (exam.extractionStatus === SourceImportStatus.QUEUED || exam.extractionStatus === SourceImportStatus.PROCESSING)
      throw new BadRequestException("Đề đang được trích xuất; hãy đợi hoàn tất trước khi sửa.");
    const position = Number(body.position),
      points = Number(body.points ?? 1);
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > 500 ||
      !Number.isFinite(points) ||
      points <= 0 ||
      points > 100 ||
      (body.kind && !Object.values(QuestionKind).includes(body.kind))
      || (body.taskType && !Object.values(QuestionTaskType).includes(body.taskType))
    )
      throw new BadRequestException("Câu hỏi không hợp lệ.");
    const existing = await this.prisma.examQuestion.findUnique({
      where: { examId_position: { examId, position } },
    });
    const interactionData = cleanInteractionData(body.interactionData);
    const result = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.examQuestion.upsert({
        where: { examId_position: { examId, position } },
        update: {
          answer: body.answer?.trim() || null,
          explanation: body.explanation !== undefined ? body.explanation.trim().slice(0, 4000) || null : undefined,
          kind: body.kind || undefined,
          taskType: body.taskType || undefined,
          points,
          content: body.content?.trim().slice(0, 8000) || undefined,
          section: body.section?.trim().slice(0, 8000) || undefined,
          options: Array.isArray(body.options)
            ? (body.options
                .map((option) => String(option).trim().slice(0, 1000))
                .filter(Boolean) as Prisma.InputJsonValue)
            : undefined,
          interactionData,
          recognitionConfidence: 1,
          reviewFlags: [],
          reviewedAt: new Date(),
        },
        create: {
          examId,
          position,
          answer: body.answer?.trim() || null,
          explanation: body.explanation?.trim().slice(0, 4000) || null,
          kind: body.kind || QuestionKind.SINGLE_CHOICE,
          taskType: body.taskType || QuestionTaskType.GENERAL,
          points,
          sourceLabel: String(position),
          content: body.content?.trim().slice(0, 8000) || `Câu ${position}`,
          section: body.section?.trim().slice(0, 8000) || null,
          options: (Array.isArray(body.options)
            ? body.options
                .map((option) => String(option).trim().slice(0, 1000))
                .filter(Boolean)
            : []) as Prisma.InputJsonValue,
          interactionData: interactionData || Prisma.JsonNull,
          recognitionConfidence: 1,
          recognitionProvider: ExtractionProvider.MANUAL,
          reviewFlags: [],
          reviewedAt: new Date(),
        },
      });
      if (
        existing?.sourcePage &&
        JSON.stringify(snapshotQuestion(existing)) !== JSON.stringify(snapshotQuestion(saved))
      ) {
        const previous = await tx.recognitionCorrection.findFirst({
          where: { examId, questionPosition: position },
          orderBy: { createdAt: "asc" },
        });
        if (previous)
          await tx.recognitionCorrection.update({
            where: { id: previous.id },
            data: {
              action: "UPDATED",
              correctedData: snapshotQuestion(saved) as unknown as Prisma.InputJsonValue,
              correctedById: userId,
            },
          });
        else
          await tx.recognitionCorrection.create({
            data: {
              examId,
              sourceId: exam.sourceId,
              sourceChecksum: exam.source.checksum,
              questionPosition: position,
              signature: questionSignature(existing),
              action: "UPDATED",
              originalData: snapshotQuestion(existing) as unknown as Prisma.InputJsonValue,
              correctedData: snapshotQuestion(saved) as unknown as Prisma.InputJsonValue,
              correctedById: userId,
            },
          });
      }
      return saved;
    });
    await this.recalculateExamAttempts(examId);
    return result;
  }

  async extractExamQuestions(examId: string, userId: string, role: Role) {
    const exam = await this.ownedExam(examId, userId, role);
    const source = await this.prisma.examSource.findUnique({
      where: { id: exam.sourceId },
    });
    if (!source) throw new NotFoundException("Không tìm thấy tệp nguồn.");
    if (exam.extractionStatus === SourceImportStatus.QUEUED || exam.extractionStatus === SourceImportStatus.PROCESSING)
      throw new BadRequestException("Đề đang được xử lý; vui lòng đợi hoàn tất.");
    return this.prisma.exam.update({
      where: { id: examId },
      data: {
        extractionStatus: SourceImportStatus.QUEUED,
        extractionProgress: 5,
        extractionError: null,
        extractedAt: null,
        extractionWarnings: ["Đang trích xuất lại câu hỏi trong hàng đợi nền."],
        extractionProvider: ExtractionProvider.LOCAL,
        aiModel: null,
        aiInputTokens: null,
        aiOutputTokens: null,
        aiFallbackReason: null,
      },
      include: { questions: { orderBy: { position: "asc" } } },
    });
  }

  async confirmTrustedQuestions(examId: string, userId: string, role: Role) {
    const exam = await this.ownedExam(examId, userId, role);
    if (
      exam.extractionStatus === SourceImportStatus.QUEUED ||
      exam.extractionStatus === SourceImportStatus.PROCESSING
    )
      throw new BadRequestException("Đề đang được trích xuất; hãy đợi hoàn tất trước khi xác nhận.");
    return this.prisma.examQuestion.updateMany({
      where: {
        examId,
        reviewedAt: null,
        recognitionConfidence: { gte: 0.68 },
      },
      data: {
        recognitionConfidence: 1,
        reviewFlags: [],
        reviewedAt: new Date(),
      },
    });
  }

  async deleteQuestion(
    examId: string,
    position: number,
    userId: string,
    role: Role,
  ) {
    if (!Number.isInteger(position) || position < 1 || position > 500)
      throw new BadRequestException("Vị trí câu hỏi không hợp lệ.");
    const exam = await this.ownedExam(examId, userId, role);
    if (exam.extractionStatus === SourceImportStatus.QUEUED || exam.extractionStatus === SourceImportStatus.PROCESSING)
      throw new BadRequestException("Đề đang được trích xuất; hãy đợi hoàn tất trước khi sửa.");
    const existing = await this.prisma.examQuestion.findUnique({
      where: { examId_position: { examId, position } },
    });
    const deleted = await this.prisma.$transaction(async (tx) => {
      if (existing?.sourcePage) {
        const previous = await tx.recognitionCorrection.findFirst({
          where: { examId, questionPosition: position },
          orderBy: { createdAt: "asc" },
        });
        if (previous)
          await tx.recognitionCorrection.update({
            where: { id: previous.id },
            data: {
              action: "DELETED",
              correctedData: Prisma.JsonNull,
              correctedById: userId,
            },
          });
        else
          await tx.recognitionCorrection.create({
            data: {
              examId,
              sourceId: exam.sourceId,
              sourceChecksum: exam.source.checksum,
              questionPosition: position,
              signature: questionSignature(existing),
              action: "DELETED",
              originalData: snapshotQuestion(existing) as unknown as Prisma.InputJsonValue,
              correctedData: Prisma.JsonNull,
              correctedById: userId,
            },
          });
      }
      return tx.examQuestion.deleteMany({ where: { examId, position } });
    });
    await this.recalculateExamAttempts(examId);
    return deleted;
  }

  async recognitionLearningStats(userId: string, role: Role) {
    const correctionWhere = role === Role.ADMIN ? {} : { correctedById: userId };
    const examWhere = role === Role.ADMIN ? {} : { createdById: userId };
    const [corrections, reviewedQuestions, totalQuestions] = await Promise.all([
      this.prisma.recognitionCorrection.findMany({
        where: correctionWhere,
        select: { action: true, sourceChecksum: true, updatedAt: true },
      }),
      this.prisma.examQuestion.count({
        where: { reviewedAt: { not: null }, exam: examWhere },
      }),
      this.prisma.examQuestion.count({ where: { exam: examWhere } }),
    ]);
    return {
      corrections: corrections.length,
      updated: corrections.filter((item) => item.action === "UPDATED").length,
      deleted: corrections.filter((item) => item.action === "DELETED").length,
      sourceFiles: new Set(corrections.map((item) => item.sourceChecksum)).size,
      reviewedQuestions,
      totalQuestions,
      lastCorrectionAt: corrections
        .map((item) => item.updatedAt)
        .sort((a, b) => b.getTime() - a.getTime())[0] || null,
    };
  }

  async recognitionLearningExport(userId: string, role: Role) {
    const rows = await this.prisma.recognitionCorrection.findMany({
      where: role === Role.ADMIN ? {} : { correctedById: userId },
      select: {
        sourceChecksum: true,
        questionPosition: true,
        signature: true,
        action: true,
        originalData: true,
        correctedData: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "asc" },
    });
    return rows.map((row) => JSON.stringify({ version: 1, ...row })).join("\n");
  }

  async setExamStatus(
    id: string,
    status: ContentStatus,
    userId: string,
    role: Role,
  ) {
    const exam = await this.ownedExam(id, userId, role);
    if (status !== ContentStatus.DRAFT && exam.extractionStatus !== SourceImportStatus.READY)
      throw new BadRequestException("Cần đợi trích xuất câu hỏi hoàn tất trước khi gửi duyệt hoặc xuất bản.");
    if (status === ContentStatus.PUBLISHED) {
      if (role !== Role.ADMIN) throw new ForbiddenException();
      if (exam.extractionStatus !== SourceImportStatus.READY)
        throw new BadRequestException("Cần đợi trích xuất câu hỏi hoàn tất trước khi xuất bản.");
      const count = await this.prisma.examQuestion.count({
        where: { examId: id },
      });
      if (!count)
        throw new BadRequestException("Cần ít nhất một câu hỏi để xuất bản.");
    }
    const updated = await this.prisma.exam.update({ where: { id }, data: { status } });
    this.realtime.invalidatePublicCache("exams:");
    if (status === ContentStatus.PUBLISHED) {
      this.realtime.emitPublic("EXAM_PUBLISHED", {
        id: updated.id,
        slug: updated.slug,
        title: updated.title,
        grade: updated.grade,
        schoolLevel: updated.schoolLevel,
      });
      void this.notifications.notifyAllStudents({
        type: NotificationType.NEW_EXAM,
        title: "Đề luyện tập mới vừa được xuất bản",
        message: `Đề "${updated.title}" đã sẵn sàng. Vào luyện ngay!`,
        link: `/luyen-de/${updated.slug}`,
      }).catch(() => {});
    } else if (exam.status === ContentStatus.PUBLISHED) {
      this.realtime.emitPublic("EXAM_UPDATED", { id: updated.id, slug: updated.slug });
    }
    return updated;
  }

  async setExamAnswerVisibility(
    id: string,
    showAnswers: boolean,
    userId: string,
    role: Role,
  ) {
    await this.ownedExam(id, userId, role);
    const updated = await this.prisma.exam.update({
      where: { id },
      data: { showAnswers: Boolean(showAnswers) },
    });
    this.realtime.invalidatePublicCache("exams:");
    return updated;
  }

  private async ownedExam(id: string, userId: string, role: Role) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { source: { select: { checksum: true } } },
    });
    if (!exam) throw new NotFoundException();
    if (role !== Role.ADMIN && exam.createdById !== userId)
      throw new ForbiddenException();
    return exam;
  }

  async publicExams(level?: SchoolLevel, grade?: number) {
    const cacheKey = `exams:list:${level || "ALL"}:${grade ?? "ALL"}`;
    const load = async () => {
      const items = await this.prisma.exam.findMany({
        where: {
          status: ContentStatus.PUBLISHED,
          access: ExamAccess.PUBLIC,
          ...(level ? { schoolLevel: level } : {}),
          ...(grade !== undefined ? { grade } : {}),
        },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          schoolLevel: true,
          grade: true,
          durationMinutes: true,
          showAnswers: true,
          source: { select: { fileName: true, mimeType: true } },
          questions: {
            select: { position: true, kind: true, points: true },
            orderBy: { position: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });
      return items.map((exam) => ({
        ...exam,
        source: {
          ...exam.source,
          fileName: normalizeOriginalFilename(exam.source.fileName),
        },
      }));
    };
    if (typeof this.realtime.getOrSetPublicCache === "function") {
      return this.realtime.getOrSetPublicCache(cacheKey, 20_000, load);
    }
    const cached = this.realtime.getPublicCache<unknown[]>(cacheKey);
    if (cached) return cached;
    const result = await load();
    this.realtime.setPublicCache(cacheKey, result, 20_000);
    return result;
  }
  async publicExam(slugValue: string) {
    const cacheKey = `exams:slug:${slugValue}`;
    const load = async () => {
      const exam = await this.prisma.exam.findFirst({
        where: {
          slug: slugValue,
          status: ContentStatus.PUBLISHED,
          access: ExamAccess.PUBLIC,
        },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          schoolLevel: true,
          grade: true,
          durationMinutes: true,
          showAnswers: true,
          source: { select: { fileName: true, mimeType: true } },
          questions: {
            select: {
              position: true,
              sourceLabel: true,
              section: true,
              content: true,
              options: true,
              interactionData: true,
              sourcePage: true,
              kind: true,
              taskType: true,
              points: true,
            },
            orderBy: { position: "asc" },
          },
        },
      });
      if (!exam) throw new NotFoundException();
      return {
        ...exam,
        source: {
          ...exam.source,
          fileName: normalizeOriginalFilename(exam.source.fileName),
        },
      };
    };
    if (typeof this.realtime.getOrSetPublicCache === "function") {
      return this.realtime.getOrSetPublicCache(cacheKey, 20_000, load);
    }
    const cached = this.realtime.getPublicCache<Record<string, unknown>>(cacheKey);
    if (cached) return cached;
    const result = await load();
    this.realtime.setPublicCache(cacheKey, result, 20_000);
    return result;
  }
  async examFile(id: string, userId?: string, role?: Role) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { source: { select: { fileName: true, mimeType: true } } },
    });
    if (
      !exam ||
      (exam.status !== ContentStatus.PUBLISHED &&
        role !== Role.ADMIN &&
        exam.createdById !== userId) ||
      (exam.access !== ExamAccess.PUBLIC && !userId) ||
      (!role && exam.source.mimeType.includes("spreadsheet"))
    )
      throw new NotFoundException();
    const filePath = safeFilePath(exam.fileKey);
    try {
      await access(filePath);
    } catch {
      throw new NotFoundException();
    }
    return {
      stream: createReadStream(filePath),
      mime: exam.source.mimeType,
      name: normalizeOriginalFilename(exam.source.fileName),
    };
  }
  private scoreAttempt(
    questions: {
      position: number;
      kind: QuestionKind;
      taskType: QuestionTaskType;
      answer: string | null;
      explanation?: string | null;
      points: number;
    }[],
    answers: Record<string, string>,
    manualScores: Record<string, number> = {},
    includeCorrectAnswers = true,
  ) {
    let earned = 0;
    let possible = 0;
    let manualEarned = 0;
    let manualPossible = 0;
    let pending = 0;
    const details = questions.map((question) => {
      const response = String(answers[String(question.position)] || "").trim();
      if (question.kind === QuestionKind.ESSAY || !question.answer) {
        manualPossible += question.points;
        const manualScore = manualScores[String(question.position)];
        if (Number.isFinite(manualScore)) {
          manualEarned += manualScore;
          return {
            position: question.position,
            status: "MANUALLY_GRADED",
            score: manualScore,
          };
        }
        pending++;
        return { position: question.position, status: "PENDING" };
      }
      possible += question.points;
      const correct = isScoringAnswerMatch(
        response,
        question.answer,
        question.kind,
        question.taskType,
      );
      if (correct) earned += question.points;
      return {
        position: question.position,
        status: correct ? "CORRECT" : "INCORRECT",
        ...(includeCorrectAnswers
          ? {
              correctAnswer: question.answer,
              ...(question.explanation ? { explanation: question.explanation } : {}),
            }
          : {}),
      };
    });
    return {
      earned,
      possible,
      manualEarned,
      manualPossible,
      pending,
      provisional: pending > 0,
      showAnswers: includeCorrectAnswers,
      details,
    };
  }

  private async publicExamWithQuestions(id: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id, status: ContentStatus.PUBLISHED, access: ExamAccess.PUBLIC },
      include: { questions: { orderBy: { position: "asc" } } },
    });
    if (!exam) throw new NotFoundException();
    return exam;
  }

  private assertAttemptAccess(
    attempt: { userId: string | null; guestTokenHash: string | null },
    userId?: string,
    guestToken?: string,
  ) {
    if (userId && attempt.userId === userId) return;
    if (
      !attempt.userId &&
      attempt.guestTokenHash &&
      guestToken &&
      hashGuestToken(guestToken) === attempt.guestTokenHash
    )
      return;
    if (attempt.userId && !userId) {
      throw new UnauthorizedException("Phiên đăng nhập đã hết hạn, đang tự động làm mới.");
    }
    throw new ForbiddenException("Bạn không có quyền truy cập bài làm này.");
  }

  async startAttempt(
    examId: string,
    data: {
      participantName?: string;
      attemptId?: string;
      guestToken?: string;
      forceNew?: boolean;
      preferNew?: boolean;
    },
    userId?: string,
  ) {
    const exam = await this.publicExamWithQuestions(examId);
    const durationMs = Math.max(1, exam.durationMinutes || 45) * 60 * 1000;
    const computeRemaining = (createdAt: Date, status: AttemptStatus) =>
      status === AttemptStatus.DRAFT
        ? Math.max(
            0,
            Math.ceil((createdAt.getTime() + durationMs - Date.now()) / 1000),
          )
        : 0;
    const payload = (
      attempt: {
        id: string;
        answers: Prisma.JsonValue;
        participantName: string | null;
        status: AttemptStatus;
        createdAt: Date;
        updatedAt: Date;
        manualScores: Prisma.JsonValue | null;
        teacherFeedback: string | null;
      },
      extra?: { autoSubmittedExpired?: boolean; guestToken?: string },
    ) => ({
      attemptId: attempt.id,
      answers: attempt.answers,
      participantName: attempt.participantName,
      status: attempt.status,
      startedAt: attempt.createdAt,
      savedAt: attempt.updatedAt,
      remainingSeconds: computeRemaining(attempt.createdAt, attempt.status),
      teacherFeedback: attempt.teacherFeedback,
      autoSubmittedExpired: extra?.autoSubmittedExpired || false,
      ...(extra?.guestToken ? { guestToken: extra.guestToken } : {}),
      result:
        attempt.status === AttemptStatus.DRAFT
          ? null
          : this.scoreAttempt(
              exam.questions,
              cleanAnswers(attempt.answers || {}),
              manualScoresRecord(attempt.manualScores),
              exam.showAnswers,
            ),
    });

    const resolveDraftAttempt = async (
      attempt: {
        id: string;
        answers: Prisma.JsonValue;
        participantName: string | null;
        status: AttemptStatus;
        createdAt: Date;
        updatedAt: Date;
        manualScores: Prisma.JsonValue | null;
        teacherFeedback: string | null;
      },
      guestToken?: string,
    ) => {
      if (attempt.status !== AttemptStatus.DRAFT) {
        return payload(attempt, { guestToken });
      }
      if (Date.now() < attempt.createdAt.getTime() + durationMs) {
        return payload(attempt, { guestToken });
      }
      const existingAnswers = cleanAnswers(attempt.answers || {});
      const hasAnswers = Object.values(existingAnswers).some(
        (val) => val.trim().length > 0,
      );
      if (hasAnswers) {
        const score = this.scoreAttempt(exam.questions, existingAnswers);
        const finalized = await this.prisma.examAttempt.update({
          where: { id: attempt.id },
          data: {
            earned: score.earned,
            possible: score.possible,
            manualEarned: 0,
            manualPossible: score.manualPossible,
            pending: score.pending,
            status:
              score.pending > 0
                ? AttemptStatus.SUBMITTED
                : AttemptStatus.GRADED,
            submittedAt: new Date(attempt.createdAt.getTime() + durationMs),
          },
        });
        return payload(finalized, { autoSubmittedExpired: true, guestToken });
      }
      const refreshedNow = new Date();
      const refreshed = await this.prisma.examAttempt.update({
        where: { id: attempt.id },
        data: { createdAt: refreshedNow, updatedAt: refreshedNow, answers: {} },
      });
      return payload(refreshed, { guestToken });
    };

    if (data.attemptId && !data.forceNew) {
      const attempt = await this.prisma.examAttempt.findFirst({
        where: { id: data.attemptId, examId },
      });
      if (attempt) {
        try {
          this.assertAttemptAccess(attempt, userId, data.guestToken);
          return resolveDraftAttempt(attempt, data.guestToken);
        } catch {
          // Nếu attemptId cũ không thuộc về user này (ví dụ tàn dư từ phiên khách), bỏ qua và tiếp tục luồng của user
        }
      }
    }
    if (userId) {
      if (data.forceNew) {
        const openDrafts = await this.prisma.examAttempt.findMany({
          where: { examId, userId, status: AttemptStatus.DRAFT },
        });
        for (const draft of openDrafts) {
          const draftAnswers = cleanAnswers(draft.answers || {});
          const hasAnswers = Object.values(draftAnswers).some(
            (val) => val.trim().length > 0,
          );
          if (hasAnswers) {
            const score = this.scoreAttempt(exam.questions, draftAnswers);
            await this.prisma.examAttempt.update({
              where: { id: draft.id },
              data: {
                earned: score.earned,
                possible: score.possible,
                manualEarned: 0,
                manualPossible: score.manualPossible,
                pending: score.pending,
                status:
                  score.pending > 0
                    ? AttemptStatus.SUBMITTED
                    : AttemptStatus.GRADED,
                submittedAt: new Date(),
              },
            });
          } else {
            await this.prisma.examAttempt.delete({ where: { id: draft.id } });
          }
        }
      } else {
        const existingDraft = await this.prisma.examAttempt.findFirst({
          where: { examId, userId, status: AttemptStatus.DRAFT },
          orderBy: { updatedAt: "desc" },
        });
        if (existingDraft) return resolveDraftAttempt(existingDraft);
        const latestCompleted = data.preferNew
          ? null
          : await this.prisma.examAttempt.findFirst({
          where: {
            examId,
            userId,
            status: { in: [AttemptStatus.SUBMITTED, AttemptStatus.GRADED] },
          },
          orderBy: { updatedAt: "desc" },
        });
        if (latestCompleted) return payload(latestCompleted);
      }
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException();
      const attempt = await this.prisma.examAttempt.create({
        data: {
          examId,
          userId,
          participantName: user.fullName,
          answers: {},
          status: AttemptStatus.DRAFT,
        },
      });
      return payload(attempt);
    }
    const participantName = data.participantName?.trim();
    if (
      !participantName ||
      participantName.length < 2 ||
      participantName.length > 80
    )
      throw new BadRequestException("Vui lòng nhập tên từ 2 đến 80 ký tự.");
    const guestToken = randomUUID();
    const attempt = await this.prisma.examAttempt.create({
      data: {
        examId,
        participantName,
        guestTokenHash: hashGuestToken(guestToken),
        answers: {},
        status: AttemptStatus.DRAFT,
      },
    });
    return payload(attempt, { guestToken });
  }

  async saveAttempt(
    examId: string,
    attemptId: string,
    answersValue: unknown,
    userId?: string,
    guestToken?: string,
  ) {
    // Lightweight query: only fetch durationMinutes instead of joining all questions
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, status: ContentStatus.PUBLISHED, access: ExamAccess.PUBLIC },
      select: { id: true, durationMinutes: true },
    });
    if (!exam) throw new NotFoundException();
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, examId },
    });
    if (!attempt) throw new NotFoundException("Không tìm thấy bài làm.");
    this.assertAttemptAccess(attempt, userId, guestToken);
    if (attempt.status !== AttemptStatus.DRAFT)
      throw new BadRequestException("Bài đã nộp nên không thể sửa.");
    const durationMs = Math.max(1, exam.durationMinutes || 45) * 60 * 1000;
    if (Date.now() > attempt.createdAt.getTime() + durationMs + 30_000)
      throw new BadRequestException("Đã hết thời gian làm bài.");
    const answers = cleanAnswers(answersValue);
    const updated = await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: { answers: answers as Prisma.InputJsonValue },
    });
    return {
      saved: true,
      savedAt: updated.updatedAt,
      remainingSeconds: Math.max(
        0,
        Math.ceil((attempt.createdAt.getTime() + durationMs - Date.now()) / 1000),
      ),
    };
  }

  async submitAttempt(
    examId: string,
    attemptId: string,
    answersValue: unknown,
    userId?: string,
    guestToken?: string,
  ) {
    const exam = await this.publicExamWithQuestions(examId);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: { id: attemptId, examId },
    });
    if (!attempt) throw new NotFoundException("Không tìm thấy bài làm.");
    this.assertAttemptAccess(attempt, userId, guestToken);
    if (attempt.status !== AttemptStatus.DRAFT)
      throw new BadRequestException("Bài làm này đã được nộp trước đó.");
    const durationMs = Math.max(1, exam.durationMinutes || 45) * 60 * 1000;
    const isPastGrace =
      Date.now() > attempt.createdAt.getTime() + durationMs + 60_000;
    const answers = isPastGrace
      ? cleanAnswers(attempt.answers || {})
      : cleanAnswers(answersValue);
    const score = this.scoreAttempt(
      exam.questions,
      answers,
      {},
      exam.showAnswers,
    );
    await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: {
        answers: answers as Prisma.InputJsonValue,
        earned: score.earned,
        possible: score.possible,
        manualEarned: 0,
        manualPossible: score.manualPossible,
        pending: score.pending,
        status:
          score.pending > 0 ? AttemptStatus.SUBMITTED : AttemptStatus.GRADED,
        submittedAt: attempt.submittedAt || new Date(),
      },
    });
    return { attemptId, ...score };
  }

  async submit(id: string, answersValue: unknown, userId?: string) {
    const exam = await this.publicExamWithQuestions(id);
    const answers = cleanAnswers(answersValue);
    const score = this.scoreAttempt(
      exam.questions,
      answers,
      {},
      exam.showAnswers,
    );
    const attempt = await this.prisma.examAttempt.create({
      data: {
        examId: id,
        userId,
        participantName: userId ? undefined : "Khách",
        answers: answers as Prisma.InputJsonValue,
        earned: score.earned,
        possible: score.possible,
        manualPossible: score.manualPossible,
        pending: score.pending,
        status:
          score.pending > 0 ? AttemptStatus.SUBMITTED : AttemptStatus.GRADED,
        submittedAt: new Date(),
      },
    });
    return { attemptId: attempt.id, ...score };
  }

  private async reconcileExpiredDrafts(where: Prisma.ExamAttemptWhereInput = {}) {
    const drafts = await this.prisma.examAttempt.findMany({
      where: { ...where, status: AttemptStatus.DRAFT },
      include: {
        exam: {
          select: {
            durationMinutes: true,
            questions: {
              select: {
                position: true,
                kind: true,
                taskType: true,
                answer: true,
                points: true,
              },
            },
          },
        },
      },
      take: 200,
    });
    const now = Date.now();
    for (const draft of drafts) {
      const durationMs =
        Math.max(1, draft.exam.durationMinutes || 45) * 60 * 1000;
      if (now <= draft.createdAt.getTime() + durationMs + 60_000) continue;
      const cleaned = cleanAnswers(draft.answers || {});
      const hasAnswers = Object.values(cleaned).some(
        (value) => value.trim().length > 0,
      );
      if (!hasAnswers) {
        await this.prisma.examAttempt
          .delete({ where: { id: draft.id } })
          .catch(() => undefined);
        continue;
      }
      const score = this.scoreAttempt(draft.exam.questions, cleaned);
      await this.prisma.examAttempt
        .update({
          where: { id: draft.id },
          data: {
            earned: score.earned,
            possible: score.possible,
            manualEarned: 0,
            manualPossible: score.manualPossible,
            pending: score.pending,
            status:
              score.pending > 0
                ? AttemptStatus.SUBMITTED
                : AttemptStatus.GRADED,
            submittedAt: new Date(draft.createdAt.getTime() + durationMs),
          },
        })
        .catch(() => undefined);
    }
  }

  async staffStudents() {
    const students = await this.prisma.user.findMany({
      where: { role: Role.STUDENT },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        createdAt: true,
        enrollments: {
          include: {
            course: {
              select: { id: true, title: true, slug: true, level: true, ageRange: true },
            },
          },
        },
        examAttempts: {
          select: {
            id: true,
            examId: true,
            status: true,
            answers: true,
            earned: true,
            possible: true,
            manualEarned: true,
            manualPossible: true,
            manualScores: true,
            pending: true,
            teacherFeedback: true,
            submittedAt: true,
            createdAt: true,
            updatedAt: true,
            exam: {
              select: {
                id: true,
                title: true,
                slug: true,
                schoolLevel: true,
                grade: true,
                questions: {
                  select: {
                    position: true,
                    content: true,
                    options: true,
                    interactionData: true,
                    kind: true,
                    taskType: true,
                    answer: true,
                    points: true,
                    sourcePage: true,
                    section: true,
                  },
                  orderBy: { position: "asc" },
                },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
          take: 50,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 250,
    });

    return students.map((student) => ({
      ...student,
      examAttempts: student.examAttempts
        .filter((attempt) => {
          if (attempt.status !== AttemptStatus.DRAFT) return true;
          const cleaned = cleanAnswers(attempt.answers || {});
          return Object.values(cleaned).some((val) => val.trim().length > 0);
        })
        .map((attempt) => {
          if (attempt.status === AttemptStatus.DRAFT) return attempt;
          const score = this.scoreAttempt(
            attempt.exam.questions,
            cleanAnswers(attempt.answers),
            manualScoresRecord(attempt.manualScores),
          );
          return {
            ...attempt,
            earned: score.earned,
            possible: score.possible,
            manualEarned: score.manualEarned,
            manualPossible: score.manualPossible,
            pending: score.pending,
          };
        }),
    }));
  }

  async staffAttempts(userId: string, role: Role) {
    const scopeWhere: Prisma.ExamAttemptWhereInput =
      role === Role.ADMIN ? {} : { exam: { is: { createdById: userId } } };
    await this.reconcileExpiredDrafts(scopeWhere);
    const attempts = await this.prisma.examAttempt.findMany({
      where: scopeWhere,
      select: {
        id: true,
        userId: true,
        participantName: true,
        status: true,
        answers: true,
        earned: true,
        possible: true,
        manualEarned: true,
        manualPossible: true,
        manualScores: true,
        pending: true,
        teacherFeedback: true,
        submittedAt: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, fullName: true, email: true } },
        exam: {
          select: {
            id: true,
            title: true,
            schoolLevel: true,
            grade: true,
            questions: {
              select: {
                position: true,
                content: true,
                options: true,
                interactionData: true,
                kind: true,
                taskType: true,
                answer: true,
                points: true,
                sourcePage: true,
                section: true,
              },
              orderBy: { position: "asc" },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    return attempts
      .filter((attempt) => {
        if (attempt.status !== AttemptStatus.DRAFT) return true;
        const cleaned = cleanAnswers(attempt.answers || {});
        return Object.values(cleaned).some((val) => val.trim().length > 0);
      })
      .map((attempt) => {
        if (attempt.status === AttemptStatus.DRAFT) return attempt;
        const score = this.scoreAttempt(
          attempt.exam.questions,
          cleanAnswers(attempt.answers),
          manualScoresRecord(attempt.manualScores),
        );
        return {
          ...attempt,
          earned: score.earned,
          possible: score.possible,
          manualEarned: score.manualEarned,
          manualPossible: score.manualPossible,
          pending: score.pending,
        };
      });
  }

  async gradeAttempt(
    attemptId: string,
    scoresValue: unknown,
    feedback: string | undefined,
    userId: string,
    role: Role,
  ) {
    if (
      !scoresValue ||
      typeof scoresValue !== "object" ||
      Array.isArray(scoresValue)
    )
      throw new BadRequestException("Điểm chấm tay không hợp lệ.");
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: { exam: { include: { questions: true } } },
    });
    if (!attempt) throw new NotFoundException("Không tìm thấy bài làm.");
    if (
      role !== Role.ADMIN &&
      attempt.exam.createdById !== userId &&
      attempt.exam.status !== ContentStatus.PUBLISHED
    )
      throw new ForbiddenException();
    if (attempt.status === AttemptStatus.DRAFT)
      throw new BadRequestException("Học viên chưa nộp bài.");
    const pendingQuestions = attempt.exam.questions.filter(
      (question) => question.kind === QuestionKind.ESSAY || !question.answer,
    );
    const allowed = new Map(
      pendingQuestions.map((question) => [
        String(question.position),
        question.points,
      ]),
    );
    const scores: Record<string, number> = {};
    for (const [position, rawScore] of Object.entries(scoresValue)) {
      const max = allowed.get(position);
      const score = Number(rawScore);
      if (
        max === undefined ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > max
      )
        throw new BadRequestException(`Điểm câu ${position} không hợp lệ.`);
      scores[position] = score;
    }
    const answers = cleanAnswers(attempt.answers);
    const result = this.scoreAttempt(attempt.exam.questions, answers, scores);
    const updated = await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: {
        manualScores: scores as Prisma.InputJsonValue,
        manualEarned: result.manualEarned,
        manualPossible: result.manualPossible,
        pending: result.pending,
        status:
          result.pending > 0 ? AttemptStatus.SUBMITTED : AttemptStatus.GRADED,
        teacherFeedback: feedback?.trim().slice(0, 1000) || null,
        gradedById: userId,
        gradedAt: result.pending > 0 ? null : new Date(),
      },
    });
    if (attempt.userId) {
      const totalEarned = updated.earned + updated.manualEarned;
      const totalPossible = updated.possible + updated.manualPossible;
      this.realtime.emitToUser(attempt.userId, "ATTEMPT_GRADED", {
        attemptId: updated.id,
        examTitle: attempt.exam.title,
        examSlug: attempt.exam.slug,
        earned: totalEarned,
        possible: totalPossible,
      });
      void this.notifications.notifyUser(attempt.userId, {
        type: NotificationType.EXAM_GRADED,
        title: "Bài làm đã được giáo viên chấm điểm",
        message: `Đề "${attempt.exam.title}": ${totalEarned}/${totalPossible} điểm.${updated.teacherFeedback ? ` Nhận xét: ${updated.teacherFeedback.slice(0, 120)}` : ""}`,
        link: `/luyen-de/${attempt.exam.slug}?attemptId=${encodeURIComponent(updated.id)}`,
      }).catch(() => {});
    }
    return updated;
  }

  async history(userId: string) {
    await this.reconcileExpiredDrafts({ userId });
    const attempts = await this.prisma.examAttempt.findMany({
      where: { userId },
      select: {
        id: true,
        status: true,
        answers: true,
        manualScores: true,
        earned: true,
        possible: true,
        manualEarned: true,
        manualPossible: true,
        pending: true,
        teacherFeedback: true,
        submittedAt: true,
        updatedAt: true,
        createdAt: true,
        exam: {
          select: {
            title: true,
            slug: true,
            questions: {
              select: {
                position: true,
                kind: true,
                taskType: true,
                answer: true,
                points: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return attempts.map((attempt) => {
      const { answers, manualScores, exam, ...historyItem } = attempt;
      if (attempt.status === AttemptStatus.DRAFT)
        return {
          ...historyItem,
          exam: { title: exam.title, slug: exam.slug },
        };
      const score = this.scoreAttempt(
        exam.questions,
        cleanAnswers(answers),
        manualScoresRecord(manualScores),
      );
      return {
        ...historyItem,
        earned: score.earned,
        possible: score.possible,
        manualEarned: score.manualEarned,
        manualPossible: score.manualPossible,
        pending: score.pending,
        exam: { title: exam.title, slug: exam.slug },
      };
    });
  }

  async uploadMaterial(
    file: Upload,
    body: {
      title: string;
      summary: string;
      category: string;
      schoolLevel: string;
      grade: number;
    },
    userId: string,
  ) {
    const mimeType = safeFile(file);
    await probeExamSource(file);
    if (
      !body ||
      typeof body.title !== "string" ||
      typeof body.category !== "string" ||
      typeof body.summary !== "string"
    )
      throw new BadRequestException("Thông tin tài liệu không hợp lệ.");
    assertLevel(body.schoolLevel, Number(body.grade));
    if (!body.title?.trim() || !body.category?.trim())
      throw new BadRequestException("Thiếu tên tài liệu hoặc danh mục.");
    const [recentSources, recentMaterials] = await Promise.all([
      this.prisma.examSource.count({ where: { uploadedById: userId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } }),
      this.prisma.material.count({ where: { createdById: userId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } }),
    ]);
    if (recentSources + recentMaterials >= numberSetting("UPLOADS_PER_USER_PER_HOUR", 20))
      throw new BadRequestException("Bạn đã đạt giới hạn tải lên trong một giờ. Vui lòng thử lại sau.");
    const checksum = createHash("sha256").update(file.buffer).digest("hex");
    const duplicate = await this.prisma.material.findFirst({
      where: { createdById: userId, checksum },
      orderBy: { createdAt: "desc" },
    });
    if (duplicate) return { ...duplicate, duplicate: true };
    await this.assertStorageQuota(userId, file.size);
    try { await this.antivirus.scan(file.buffer); }
    catch (error) {
      if (error instanceof MalwareDetectedError)
        throw new BadRequestException("Tệp bị từ chối vì phát hiện mã độc.");
      throw error;
    }
    const fileKey = await save(
      file.buffer,
      mimeType === "application/pdf" ? "pdf" : "docx",
      "materials",
    );
    return this.prisma.material.create({
      data: {
        slug: slug(body.title),
        title: body.title.slice(0, 160),
        summary: (body.summary || "").slice(0, 220),
        category: body.category.slice(0, 80),
        level: Number(body.grade) === 0 ? "Mầm non" : `Lớp ${body.grade}`,
        type: "DOCUMENT",
        schoolLevel: body.schoolLevel as SchoolLevel,
        grade: Number(body.grade),
        fileKey,
        fileName: normalizeOriginalFilename(file.originalname).slice(0, 180),
        mimeType,
        sizeBytes: file.size,
        checksum,
        status: ContentStatus.DRAFT,
        isPublic: false,
        createdById: userId,
      },
    });
  }
  async staffMaterials(userId: string, role: Role) {
    const items = await this.prisma.material.findMany({
      where: role === Role.ADMIN ? {} : { createdById: userId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return items.map((item) => ({
      ...item,
      fileName: item.fileName ? normalizeOriginalFilename(item.fileName) : item.fileName,
    }));
  }
  async staffMaterialFile(id: string, userId: string, role: Role) {
    const item = await this.prisma.material.findUnique({ where: { id } });
    if (
      !item ||
      !item.fileKey ||
      (role !== Role.ADMIN && item.createdById !== userId)
    )
      throw new NotFoundException();
    const filePath = safeFilePath(item.fileKey);
    try {
      await access(filePath);
    } catch {
      throw new NotFoundException();
    }
    return {
      stream: createReadStream(filePath),
      name: normalizeOriginalFilename(item.fileName || "tai-lieu"),
      mime: item.mimeType || "application/octet-stream",
    };
  }
  async setMaterialStatus(
    id: string,
    status: ContentStatus,
    userId: string,
    role: Role,
  ) {
    const item = await this.prisma.material.findUnique({ where: { id } });
    if (!item) throw new NotFoundException();
    if (role !== Role.ADMIN && item.createdById !== userId)
      throw new ForbiddenException();
    if (status === ContentStatus.PUBLISHED && role !== Role.ADMIN)
      throw new ForbiddenException();
    const updated = await this.prisma.material.update({
      where: { id },
      data: {
        status,
        isPublic: status === ContentStatus.PUBLISHED,
        publishedAt: status === ContentStatus.PUBLISHED ? new Date() : null,
      },
    });
    this.realtime.invalidatePublicCache("materials:");
    this.realtime.invalidatePublicCache("library:");
    if (status === ContentStatus.PUBLISHED) {
      this.realtime.emitPublic("MATERIAL_PUBLISHED", {
        id: updated.id,
        slug: updated.slug,
        title: updated.title,
      });
    }
    return updated;
  }
  async publicMaterials(level?: SchoolLevel, grade?: number) {
    const cacheKey = `materials:list:${level || "ALL"}:${grade ?? "ALL"}`;
    const load = async () => {
      const items = await this.prisma.material.findMany({
        where: {
          isPublic: true,
          ...(level ? { schoolLevel: level } : {}),
          ...(grade !== undefined ? { grade } : {}),
        },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          category: true,
          schoolLevel: true,
          grade: true,
          type: true,
          driveUrl: true,
          youtubeUrl: true,
          fileName: true,
          mimeType: true,
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });
      return items.map((item) => ({
        ...item,
        fileName: item.fileName ? normalizeOriginalFilename(item.fileName) : item.fileName,
      }));
    };
    if (typeof this.realtime.getOrSetPublicCache === "function") {
      return this.realtime.getOrSetPublicCache(cacheKey, 20_000, load);
    }
    return load();
  }
  async publicMaterial(slugValue: string) {
    const cacheKey = `materials:slug:${slugValue}`;
    const load = async () => {
      const item = await this.prisma.material.findFirst({
        where: { slug: slugValue, isPublic: true },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          category: true,
          schoolLevel: true,
          grade: true,
          type: true,
          driveUrl: true,
          youtubeUrl: true,
          fileName: true,
          mimeType: true,
        },
      });
      if (!item) throw new NotFoundException();
      const candidates = await this.prisma.material.findMany({
        where: { isPublic: true, id: { not: item.id } },
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          category: true,
          schoolLevel: true,
          grade: true,
          type: true,
          driveUrl: true,
          youtubeUrl: true,
          fileName: true,
          mimeType: true,
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      });
      const related = candidates
        .map((candidate) => ({
          item: {
            ...candidate,
            fileName: candidate.fileName ? normalizeOriginalFilename(candidate.fileName) : candidate.fileName,
          },
          score:
            (candidate.category === item.category ? 4 : 0) +
            (candidate.grade === item.grade ? 2 : 0) +
            (candidate.schoolLevel === item.schoolLevel ? 1 : 0) +
            (candidate.type === item.type ? 1 : 0),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map((entry) => entry.item);
      return {
        ...item,
        fileName: item.fileName ? normalizeOriginalFilename(item.fileName) : item.fileName,
        related,
      };
    };
    if (typeof this.realtime.getOrSetPublicCache === "function") {
      return this.realtime.getOrSetPublicCache(cacheKey, 20_000, load);
    }
    return load();
  }
  async materialFile(id: string) {
    const item = await this.prisma.material.findFirst({
      where: { id, isPublic: true },
    });
    if (!item || !item.fileKey) throw new NotFoundException();
    const filePath = safeFilePath(item.fileKey);
    try {
      await access(filePath);
    } catch {
      throw new NotFoundException();
    }
    return {
      stream: createReadStream(filePath),
      name: normalizeOriginalFilename(item.fileName || "tai-lieu"),
      mime: item.mimeType || "application/octet-stream",
    };
  }

  apply(body: {
    fullName: string;
    email: string;
    phone: string;
    area: string;
    experience: string;
    message?: string;
  }) {
    if (
      !body ||
      typeof body.fullName !== "string" ||
      typeof body.email !== "string" ||
      typeof body.phone !== "string" ||
      typeof body.area !== "string" ||
      typeof body.experience !== "string" ||
      (body.message && typeof body.message !== "string") ||
      !body.fullName.trim() ||
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) ||
      !/^[0-9+().\s-]{9,18}$/.test(body.phone) ||
      !body.area.trim() ||
      !body.experience.trim()
    )
      throw new BadRequestException("Thông tin ứng tuyển chưa hợp lệ.");
    return this.prisma.teacherApplication.create({
      data: {
        fullName: body.fullName.slice(0, 120),
        email: body.email.slice(0, 160),
        phone: body.phone.slice(0, 30),
        area: body.area.slice(0, 100),
        experience: body.experience.slice(0, 100),
        message: body.message?.slice(0, 1500),
      },
    });
  }
  applications() {
    return this.prisma.teacherApplication.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }
  async setApplicationStatus(id: string, status: string) {
    if (
      !["NEW", "CONTACTED", "INTERVIEW", "HIRED", "REJECTED"].includes(status)
    )
      throw new BadRequestException("Trạng thái hồ sơ không hợp lệ.");
    const existing = await this.prisma.teacherApplication.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Không tìm thấy hồ sơ ứng tuyển.");
    return this.prisma.teacherApplication.update({
      where: { id },
      data: { status: status as "NEW" },
    });
  }
}
