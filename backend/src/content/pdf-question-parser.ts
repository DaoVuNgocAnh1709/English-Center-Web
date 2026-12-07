import { QuestionKind } from "@prisma/client";

export type SourceBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
};

export type ExtractedQuestion = {
  position: number;
  sourceLabel: string;
  section: string | null;
  content: string;
  options: string[];
  kind: QuestionKind;
  answer?: string | null;
  explanation?: string | null;
  sourcePage: number;
  recognitionConfidence: number;
  reviewFlags: string[];
  sourceBounds: SourceBounds | null;
};

export type PositionedLine = {
  text: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
};

type PdfTextItem = {
  str: string;
  width?: number;
  height?: number;
  transform?: number[];
};
type PdfDocument = {
  getPage(page: number): Promise<{
    getViewport(options: { scale: number }): { width: number; height: number };
    getTextContent(): Promise<{ items: PdfTextItem[] }>;
  }>;
  destroy(): Promise<void>;
};
type PdfJs = {
  getDocument(options: Record<string, unknown>): { promise: Promise<PdfDocument> };
};

const nativeImport = new Function(
  "specifier",
  "return import(specifier)",
) as (specifier: string) => Promise<PdfJs>;

const questionPattern = /^(?:(Câu|Question|Q(?:uestion)?)\s*)?(\d{1,3})\s*[.)\-:]\s*(.*)$/i;
const compactQuestionPattern = /^(\d{1,3})\s*(?=[A-ZÀ-Ỹ])(.{3,})$/;
const sectionPatterns = [
  /^(?:PART|SECTION|EXERCISE|PHẦN|BÀI|BAI)\s+[A-ZÀ-Ỹ0-9IVX]+\s*[.\-:]?\s*(.*)$/i,
  /^(?:[IVX]{1,6})[.)]\s*(.+)$/i,
  /^(?:Mark the letter|Read the following|Choose the (?:best|correct)|Circle the letter)\b.+$/i,
];
const noisePatterns = [
  /^Ms\s+Helen/i,
  /^\d{1,3}$/,
  /^Cập nhật LỚP MỚI/i,
  /^vui lòng liên hệ qua Zalo/i,
  /^UNIT\s+\d+\s*$/i,
  /^TEST\s+\d+\s*$/i,
  /^(?:page|trang)\s*\d+(?:\s*\/\s*\d+)?$/i,
  /^\|\s*SỞ GIÁO DỤC VÀ ĐÀO TẠO/i,
  /^SỞ GIÁO DỤC VÀ ĐÀO TẠO/i,
  /^Họ và tên\s*[:.…]/i,
];
const endOfExamPattern = /^[-=_*~]{2,}\s*(?:THE\s+END|HẾT|HET)\s*[-=_*~]{0,}$/i;
const rubricContinuationPattern = /^(?:option|word|phrase|sentence|answer)\s+to\s+each\s+of\s+the\s+following\s+questions\.?$/i;
const instructionPattern = /\b(?:choose|circle|select|complete|fill|write|rewrite|read|answer|match|find|underline|give|put|use|mark|decide|listen|look|chọn|khoanh|điền|viết|đọc|trả lời|nối|tìm|gạch chân|chia|sắp xếp|hoàn thành|hãy)\b/i;
const vocabularyPattern = /(?:\b(?:n|v|adj|adv|phr\.?\s*v|prep|conj)\.?\b|\s\/\s|\([^)]{0,20}\)\s*[:：]|\b(?:nghĩa là|có nghĩa|đồng nghĩa|trái nghĩa)\b)/i;
const strongVocabularyPattern = /\/[^/\n]{1,50}\/\s*\((?:n|v|adj|adv|phr\.?\s*v|prep|conj)\.?\)\s*[:：]/i;
const theoryPattern = /^(?:định nghĩa|khái niệm|một số|các loại|cấu trúc|cách dùng|lưu ý|ghi nhớ|ví dụ|definition|concept|grammar|vocabulary|note)\b/i;
const answerKeyPattern = /^(?:answer\s*keys?|keys?|đáp\s*án|bảng\s*đáp\s*án|hướng\s*dẫn\s*giải|lời\s*giải)(?:\s|[:：-]|$)/i;
const matchingSectionPattern = /\b(?:match|matching|nối|ghép)\b/i;
const answerGridPattern = /^_{3,}\s*(?:\d{1,3}[.)]?\s*_{3,}\s*)+$/;

function clean(value: string) {
  return value.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

export function formatArrangementLines(value: string): string {
  if (!value) return "";
  const hasLowerItems =
    /(?:^|[\s\n])a[.)]\s+\S[\s\S]*?(?:^|[\s\n])b[.)]\s+\S[\s\S]*?(?:^|[\s\n])c[.)]\s+\S/.test(
      value,
    );
  if (!hasLowerItems) return value;
  return value
    .replace(/(?:^|\s+)([a-f][.)]\s+)/g, (full, marker, offset) =>
      offset === 0 ? marker : `\n${marker}`,
    )
    .replace(/\s+(Sincerely,|Best regards,|Yours faithfully,|Yours sincerely,)/gi, "\n$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function meaningful(line: string) {
  return line.length > 0 && !noisePatterns.some((pattern) => pattern.test(line));
}

function splitOptions(value: string) {
  const markers = [...value.matchAll(/(?:^|[\s\n])([A-H])[.)]\s*/g)];
  if (markers.length < 2) return { prompt: formatArrangementLines(clean(value)), options: [] as string[] };
  return {
    prompt: formatArrangementLines(clean(value.slice(0, markers[0].index))),
    options: markers
      .map((marker, index) => {
        const start = (marker.index ?? 0) + marker[0].length;
        const end = markers[index + 1]?.index ?? value.length;
        return `${marker[1].toUpperCase()}. ${clean(value.slice(start, end)).replace(/\n+/g, " ")}`;
      })
      .filter((option) => option.length > 3),
  };
}

function sectionTitle(value: string) {
  for (const pattern of sectionPatterns) {
    if (pattern.test(value)) return clean(value);
  }
  return null;
}

function matchQuestion(value: string) {
  const strict = value.match(questionPattern);
  if (strict)
    return { marker: strict[1] || "", label: strict[2], content: strict[3] };
  const compact = value.match(compactQuestionPattern);
  if (compact)
    return { marker: "", label: compact[1], content: compact[2] };
  return null;
}

function unionBounds(lines: PositionedLine[]): SourceBounds | null {
  const positioned = lines.filter((line) => line.pageWidth > 0 && line.pageHeight > 0);
  if (!positioned.length) return null;
  const first = positioned[0];
  const left = Math.min(...positioned.map((line) => line.x));
  const bottom = Math.min(...positioned.map((line) => line.y));
  const right = Math.max(...positioned.map((line) => line.x + line.width));
  const top = Math.max(...positioned.map((line) => line.y + line.height));
  return {
    x: Number((left / first.pageWidth).toFixed(4)),
    y: Number(((first.pageHeight - top) / first.pageHeight).toFixed(4)),
    width: Number(((right - left) / first.pageWidth).toFixed(4)),
    height: Number(((top - bottom) / first.pageHeight).toFixed(4)),
    pageWidth: first.pageWidth,
    pageHeight: first.pageHeight,
  };
}

function analyseCandidate(
  label: string,
  explicitMarker: boolean,
  content: string,
  options: string[],
  section: string | null,
  previousLabel: number | null,
) {
  const flags: string[] = [];
  const numericLabel = Number(label);
  const hasInstruction = instructionPattern.test(content);
  const hasBlank = /_{3,}|\.{5,}|\[blank\]/i.test(content);
  const looksVocabulary =
    options.length < 2 &&
    (strongVocabularyPattern.test(content) ||
      (vocabularyPattern.test(content) && (!explicitMarker || !hasInstruction)));
  const looksTheory =
    !explicitMarker && theoryPattern.test(content) && !hasBlank && options.length < 2;
  let confidence = explicitMarker ? 0.62 : 0.34;
  if (options.length >= 2) confidence += 0.24;
  if (hasInstruction || hasBlank || /[?？]$/.test(content)) confidence += 0.14;
  if (section) confidence += 0.05;
  if (content.length >= 18) confidence += 0.05;
  if (previousLabel !== null && numericLabel === previousLabel + 1) confidence += 0.06;
  if (!explicitMarker) flags.push("AMBIGUOUS_NUMBERING");
  if (!options.length) flags.push("NO_OPTIONS");
  if (looksVocabulary) {
    confidence -= 0.48;
    flags.push("POSSIBLE_VOCABULARY");
  }
  if (looksTheory) {
    confidence -= 0.4;
    flags.push("POSSIBLE_THEORY");
  }
  if (!hasInstruction && !options.length && content.length < 24) confidence -= 0.12;
  confidence = Math.max(0.05, Math.min(0.99, confidence));
  if (confidence < 0.68) flags.push("LOW_CONFIDENCE");
  return { confidence: Number(confidence.toFixed(2)), flags, looksVocabulary, looksTheory };
}

function orderPageLines(lines: PositionedLine[]) {
  const candidates = lines.filter((line) => matchQuestion(line.text));
  const width = lines[0]?.pageWidth || 0;
  const left = candidates.filter((line) => line.x < width * 0.42);
  const right = candidates.filter((line) => line.x > width * 0.5);
  const twoColumns = width > 0 && left.length >= 2 && right.length >= 2;
  if (!twoColumns) return [...lines].sort((a, b) => b.y - a.y || a.x - b.x);

  const highestQuestion = Math.max(...candidates.map((item) => item.y));
  const topHeading = lines.filter((line) => line.width > width * 0.58 && line.y > highestQuestion);
  const body = lines.filter((line) => !topHeading.includes(line));
  const leftColumn = body.filter((line) => line.x + line.width / 2 < width * 0.52);
  const rightColumn = body.filter((line) => !leftColumn.includes(line));
  const sort = (items: PositionedLine[]) => items.sort((a, b) => b.y - a.y || a.x - b.x);
  return [...sort(topHeading), ...sort(leftColumn), ...sort(rightColumn)];
}

export function parseQuestionPageLayouts(pages: PositionedLine[][]) {
  return parsePositionedQuestionLines(pages.flatMap((lines) => orderPageLines(lines)));
}

export function parseAnswerKeyGrid(lines: string[]): Map<number, string> {
  const result = new Map<number, string>();
  if (!lines.length) return result;

  const fullText = lines.join(" ").replace(/<COL>/g, " ");

  // Pattern 1: e.g. "Câu 1: A", "Question 1. B", "1. A", "1 - B", "1: C", "1) D"
  const regexExplicit = /(?:câu|question|\b)\s*(\d{1,3})\s*[:.\-/)]\s*([A-Ha-h]|true|false|t|f|[^\s,;]+)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = regexExplicit.exec(fullText)) !== null) {
    const qNum = parseInt(match[1], 10);
    const rawAns = match[2].trim();
    if (qNum > 0 && qNum <= 300) {
      const upper = rawAns.toUpperCase();
      const ans = upper === "TRUE" ? "T" : upper === "FALSE" ? "F" : upper.length <= 4 ? upper : rawAns;
      result.set(qNum, ans);
    }
  }

  if (result.size >= 1) return result;

  // Pattern 2: Compact notation like "1A 2B 3C 4D" or "1A, 2B, 3C"
  const regexCompact = /\b(\d{1,3})([A-Da-d])\b/g;
  while ((match = regexCompact.exec(fullText)) !== null) {
    const qNum = parseInt(match[1], 10);
    const ans = match[2].toUpperCase();
    if (qNum > 0 && qNum <= 300 && !result.has(qNum)) {
      result.set(qNum, ans);
    }
  }

  return result;
}

function pendingHasCompleteOptions(text: string): boolean {
  const markers = [...text.matchAll(/(?:^|[\s\n])([A-D])[.)]\s+\S/g)].map((m) =>
    m[1].toUpperCase(),
  );
  return (
    markers.includes("A") &&
    markers.includes("B") &&
    markers.includes("C") &&
    markers.includes("D")
  );
}

function extractExplanationFromSolutionBlock(solutionLines: string[]): string | null {
  if (!solutionLines.length) return null;
  let lastOptionLineIdx = -1;
  solutionLines.forEach((line, idx) => {
    if (/(?:^|\s)[A-D][.)]\s+\S/.test(line)) {
      lastOptionLineIdx = idx;
    }
  });
  const explanationLines =
    lastOptionLineIdx >= 0 && lastOptionLineIdx < solutionLines.length - 1
      ? solutionLines.slice(lastOptionLineIdx + 1)
      : solutionLines.filter((line) => !/^(?:question|câu)\s*\d+\s*[:.)]/i.test(line.trim()));
  const text = explanationLines
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
  if (!text || text.length < 4) return null;
  return text.slice(0, 4000);
}

function inferAnswerFromSolutionBlock(
  question: ExtractedQuestion,
  solutionLines: string[],
): string | null {
  if (!solutionLines.length) return null;
  const fullBlock = solutionLines.join("\n");

  // 1. Explicit "Đáp án: B", "Đáp án đúng là C", "Đáp án đúng: A (...)", "Đáp án C - yourselves"
  const explicitMatch = fullBlock.match(
    /(?:^|\n|\b)Đáp\s*án(?:\s+đúng)?(?:\s+là)?\s*[:-]?\s*([A-H])(?:\b|[.\s:(+-])/i,
  );
  if (explicitMatch) {
    return explicitMatch[1].toUpperCase();
  }

  if (question.options.length < 2) return null;
  const parsedOptions = question.options.map((opt) => {
    const m = opt.match(/^([A-H])[.)]\s*(.+)$/i);
    return {
      letter: (m?.[1] || "A").toUpperCase(),
      text: (m?.[2] || opt).trim(),
      lower: (m?.[2] || opt).trim().toLowerCase(),
    };
  });

  // Extract explanation lines (lines after the option lines A..D)
  let lastOptionLineIdx = -1;
  solutionLines.forEach((line, idx) => {
    if (/(?:^|\s)[A-D][.)]\s+\S/.test(line)) {
      lastOptionLineIdx = idx;
    }
  });
  const explanationLines =
    lastOptionLineIdx >= 0 && lastOptionLineIdx < solutionLines.length - 1
      ? solutionLines.slice(lastOptionLineIdx + 1)
      : solutionLines;
  const explanation = explanationLines.join("\n");

  // 2. Arrangement sequence in explanation: e.g. "(b) ... (d) ... (e) ... (a) ... (c)"
  const parenSeq = [...explanation.matchAll(/(?:^|\n)\s*\(([a-f])\)\s+/gi)].map((m) =>
    m[1].toLowerCase(),
  );
  if (parenSeq.length >= 3) {
    const targetSeq = parenSeq.join("");
    const matchedOpt = parsedOptions.find(
      (opt) => opt.lower.replace(/[^a-f]/g, "") === targetSeq,
    );
    if (matchedOpt) return matchedOpt.letter;
  }

  // 3. Direct Vietnamese explanation patterns ("đồng nghĩa với X", "trái nghĩa với X", "thành 'X'", "khẳng định X", "(X: ...)", "còn X –")
  for (const opt of parsedOptions) {
    if (!opt.lower) continue;
    const escaped = opt.lower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const directCues = [
      new RegExp(`(?:đồng nghĩa với|trái nghĩa với|lùi một thì thành|dùng khẳng định|phải gặp|mạo từ|còn)\\s+["'“”]?${escaped}\\b`, "i"),
      new RegExp(`\\(${escaped}\\s*[:)]`, "i"),
      new RegExp(`["“]${escaped}(?:\\s+[^"”]{1,30})?["”]\\s*(?:có nghĩa là|\\(do đó\\)|\\(giao tiếp)`, "i"),
    ];
    if (directCues.some((rx) => rx.test(explanation))) {
      return opt.letter;
    }
  }

  // 4. Grammar / transformation cues
  if (/chia động từ số ít/i.test(explanation)) {
    const found = parsedOptions.find((o) => /^(?:is|was|has|does)$/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/s\s*\+\s*will\s*\+\s*v/i.test(explanation)) {
    const found = parsedOptions.find((o) => /^will\s+\w+/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/must\s*\+\s*be\s*\+\s*(?:p2|v3|v-ed)/i.test(explanation)) {
    const found = parsedOptions.find((o) => /^be\s+\w+/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/fancy["”']?\s*\+\s*v-ing/i.test(explanation)) {
    const found = parsedOptions.find((o) => /^\w+ing\b/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/không giỏi bằng/i.test(explanation)) {
    const found = parsedOptions.find((o) => /not as good as/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/asked\s*\+\s*if\/whether\s*\+\s*s\s*\+\s*would\s*\+\s*v/i.test(explanation)) {
    const found = parsedOptions.find(
      (o) => /\b(?:if|whether)\b/i.test(o.lower) && /\bwould\s+replace\b/i.test(o.lower),
    );
    if (found) return found.letter;
  }
  if (/đã không làm việc đó trong khoảng thời gian dài/i.test(explanation)) {
    const found = parsedOptions.find((o) => /\bhaven't\b|\bhave not\b/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/too\s*\+\s*adj\s*\+\s*\(for o\)\s*\+\s*to\s*v/i.test(explanation)) {
    const found = parsedOptions.find((o) => /\bwas too \w+ for \w+ to \w+/i.test(o.lower));
    if (found) return found.letter;
  }
  if (/unless\s*=\s*if/i.test(explanation)) {
    const found = parsedOptions.find(
      (o) => /^unless\b/i.test(o.lower) && /\bwill break\b/i.test(o.lower),
    );
    if (found) return found.letter;
  }

  // 5. Fallback: quoted option match in positive lines
  const positiveLines = explanationLines
    .filter((l) => !/^(?:loại|lưu ý các câu sai)/i.test(l.trim()))
    .join("\n")
    .toLowerCase();
  const quotedMatches = parsedOptions.filter((opt) => {
    const escaped = opt.lower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`["“']${escaped}["”']`, "i").test(positiveLines);
  });
  if (quotedMatches.length === 1) {
    return quotedMatches[0].letter;
  }

  return null;
}

export function parsePositionedQuestionLines(lines: PositionedLine[]) {
  const questions: ExtractedQuestion[] = [];
  const warnings: string[] = [];
  let currentSection: string | null = null;
  let pendingContext: string[] = [];
  let previousLabel: number | null = null;
  let rejectedCandidates = 0;
  let inAnswerKey = false;
  let inSolutionSection = false;
  let currentSolutionQNum: number | null = null;
  const solutionBlocks = new Map<number, string[]>();
  const answerKeyLines: string[] = [];
  const matchingOptions = new Map<string, string[]>();
  let pending: {
    label: string;
    explicitMarker: boolean;
    text: string;
    section: string | null;
    lines: PositionedLine[];
  } | null = null;

  const flush = () => {
    if (!pending) return;
    const matchingSection = Boolean(pending.section && matchingSectionPattern.test(pending.section));
    if (matchingSection && answerGridPattern.test(clean(pending.text.replace(/<COL>/g, " ")))) {
      rejectedCandidates += 1;
      pending = null;
      return;
    }
    let sourceText = pending.text;
    let matchingOption: string | null = null;
    let complexMatchingLayout = false;
    if (matchingSection && sourceText.includes("<COL>")) {
      const columns = sourceText.split("<COL>").map(clean).filter(Boolean);
      sourceText = columns[0] || sourceText;
      const optionColumn = columns.slice(1).join(" ");
      const optionMatch = optionColumn.match(/^([A-Ha-h])[.,)]\s*(.+)$/);
      if (optionMatch)
        matchingOption = `${optionMatch[1].toUpperCase()}. ${clean(optionMatch[2])}`;
    } else if (matchingSection) {
      const inlineOption = sourceText.match(/^(.*?)\s+([A-Ha-h])[.,)]\s*(.+)$/);
      if (inlineOption) {
        sourceText = clean(inlineOption[1]);
        matchingOption = `${inlineOption[2].toUpperCase()}. ${clean(inlineOption[3])}`;
        complexMatchingLayout = true;
      }
    }
    // `<COL>` is an internal layout delimiter. Outside matching exercises it
    // only means that PDF tokens were visually far apart on the same row and
    // must never leak into a question or one of its choices.
    if (!matchingSection) sourceText = clean(sourceText.replace(/<COL>/g, " "));
    const { prompt, options } = splitOptions(sourceText);
    const hasNumberedBlankInSection =
      !prompt &&
      Boolean(
        pending.section &&
          new RegExp(`\\(${pending.label}\\)\\s*_{2,}`).test(pending.section),
      );
    const content = prompt
      ? prompt
      : hasNumberedBlankInSection
        ? `Chọn phương án đúng cho chỗ trống (${pending.label}):`
        : pending.section || `Câu ${pending.label}`;
    const analysis = analyseCandidate(
      pending.label,
      pending.explicitMarker,
      content,
      options,
      pending.section,
      previousLabel,
    );
    previousLabel = Number(pending.label);
    if ((analysis.looksVocabulary || analysis.looksTheory) && analysis.confidence < 0.28) {
      rejectedCandidates += 1;
      pending = null;
      return;
    }
    const extractedQuestion: ExtractedQuestion = {
      position: questions.length + 1,
      sourceLabel: pending.label,
      section: pending.section,
      content: content.slice(0, 8000),
      options: options.slice(0, 8).map((option) => option.slice(0, 1000)),
      kind:
        options.length >= 2
          ? QuestionKind.SINGLE_CHOICE
          : /(?:essay|paragraph|write|writing|viết đoạn|bài luận)/i.test(`${pending.section || ""} ${content}`)
            ? QuestionKind.ESSAY
            : QuestionKind.SHORT_TEXT,
      sourcePage: pending.lines[0]?.page || 1,
      recognitionConfidence: analysis.confidence,
      reviewFlags: analysis.flags,
      sourceBounds: unionBounds(pending.lines),
    };
    if (complexMatchingLayout) {
      extractedQuestion.recognitionConfidence = Math.min(extractedQuestion.recognitionConfidence, 0.55);
      extractedQuestion.reviewFlags = [...new Set([...extractedQuestion.reviewFlags, "COMPLEX_LAYOUT", "LOW_CONFIDENCE"])];
    }
    questions.push(extractedQuestion);
    if (matchingOption && pending.section) {
      const group = matchingOptions.get(pending.section) || [];
      group.push(matchingOption);
      matchingOptions.set(pending.section, group);
    }
    pending = null;
  };

  for (const line of lines) {
    if (!meaningful(line.text)) continue;

    if (endOfExamPattern.test(line.text.trim())) {
      flush();
      inSolutionSection = true;
      currentSolutionQNum = null;
      pendingContext = [];
      continue;
    }

    if (inSolutionSection) {
      const solMatch = matchQuestion(line.text);
      if (solMatch && Boolean(solMatch.marker)) {
        const qNum = Number(solMatch.label);
        if (qNum > 0) {
          currentSolutionQNum = qNum;
          const existing = solutionBlocks.get(qNum) || [];
          existing.push(line.text);
          solutionBlocks.set(qNum, existing);
          continue;
        }
      }
      if (currentSolutionQNum !== null) {
        const existing = solutionBlocks.get(currentSolutionQNum) || [];
        existing.push(line.text);
        solutionBlocks.set(currentSolutionQNum, existing);
      } else {
        answerKeyLines.push(line.text);
      }
      continue;
    }

    if (answerKeyPattern.test(line.text)) {
      flush();
      inAnswerKey = true;
      pendingContext = [];
      answerKeyLines.push(line.text);
      continue;
    }
    const heading = sectionTitle(line.text);
    if (heading) {
      flush();
      currentSection = heading;
      pendingContext = [];
      previousLabel = null;
      inAnswerKey = false;
      continue;
    }
    if (
      !pending &&
      pendingContext.length === 0 &&
      currentSection &&
      rubricContinuationPattern.test(line.text.trim())
    ) {
      currentSection = `${currentSection} ${line.text.trim()}`;
      continue;
    }
    if (inAnswerKey) {
      answerKeyLines.push(line.text);
      continue;
    }
    const match = matchQuestion(line.text);
    if (match) {
      flush();
      const matchedNum = Number(match.label);
      if (
        Boolean(match.marker) &&
        matchedNum === 1 &&
        questions.length >= 3 &&
        questions.some((q) => Number(q.sourceLabel) === 1)
      ) {
        inSolutionSection = true;
        currentSolutionQNum = 1;
        solutionBlocks.set(1, [line.text]);
        pendingContext = [];
        continue;
      }
      const context = pendingContext.join("\n").slice(0, 8000);
      if (context) {
        currentSection =
          currentSection && !context.startsWith(currentSection)
            ? `${currentSection}\n${context}`
            : context;
      }
      pending = {
        label: match.label,
        explicitMarker: Boolean(match.marker),
        text: clean(match.content),
        section: currentSection,
        lines: [line],
      };
      pendingContext = [];
      continue;
    }
    if (pending) {
      const startsNewOption = /^(?:[A-H][.)]\s+)/.test(line.text.trim());
      if (pendingHasCompleteOptions(pending.text) && !startsNewOption) {
        flush();
        currentSection = null;
        pendingContext.push(line.text);
        continue;
      }
      const needsLineBreak =
        /^(?:[a-f][.)]\s+|To whom it may concern\b|Dear\b|Sincerely\b|Best regards\b)/i.test(
          line.text.trim(),
        );
      pending.text = needsLineBreak
        ? `${pending.text}\n${clean(line.text)}`
        : clean(`${pending.text} ${line.text}`);
      pending.lines.push(line);
    } else if (line.text.length > 10 && pendingContext.join("\n").length < 8000) {
      pendingContext.push(line.text);
    }
  }
  flush();

  for (const question of questions) {
    if (!question.section || !matchingSectionPattern.test(question.section)) continue;
    const options = matchingOptions.get(question.section) || [];
    if (options.length < 2) continue;
    question.options = options;
    question.kind = QuestionKind.SINGLE_CHOICE;
    if (!question.reviewFlags.includes("COMPLEX_LAYOUT"))
      question.recognitionConfidence = Math.max(question.recognitionConfidence, 0.72);
    question.reviewFlags = [
      ...question.reviewFlags.filter((flag) => flag !== "NO_OPTIONS" && flag !== "LOW_CONFIDENCE"),
      "MATCHING_CONVERTED",
    ];
    if (question.reviewFlags.includes("COMPLEX_LAYOUT"))
      question.reviewFlags.push("LOW_CONFIDENCE");
  }

  // Answer Key Cross-Matching (both Grid and Detailed Solution Blocks)
  const answerMap = parseAnswerKeyGrid(answerKeyLines);
  for (const question of questions) {
    const qNum = Number(question.sourceLabel) || question.position;
    if (solutionBlocks.has(qNum)) {
      const block = solutionBlocks.get(qNum)!;
      if (!answerMap.has(qNum)) {
        const inferred = inferAnswerFromSolutionBlock(question, block);
        if (inferred) {
          answerMap.set(qNum, inferred);
        }
      }
      const explanation = extractExplanationFromSolutionBlock(block);
      if (explanation) {
        question.explanation = explanation;
      }
    }
  }
  let matchedAnswers = 0;
  if (answerMap.size > 0) {
    for (const question of questions) {
      const qNum = Number(question.sourceLabel) || question.position;
      if (answerMap.has(qNum)) {
        const targetAns = answerMap.get(qNum)!;
        question.answer = targetAns;
        question.recognitionConfidence = Math.max(question.recognitionConfidence, 0.96);
        question.reviewFlags = [
          ...question.reviewFlags.filter((f) => f !== "LOW_CONFIDENCE" && f !== "NO_ANSWER"),
          "ANSWER_KEY_MATCHED",
        ];
        matchedAnswers += 1;
      }
    }
    if (matchedAnswers > 0) {
      warnings.push(`Đã tự động trích xuất và đối chiếu bảng đáp án ở cuối đề cho ${matchedAnswers} câu hỏi.`);
    }
  }

  if (rejectedCandidates)
    warnings.push(`Đã loại ${rejectedCandidates} dòng đánh số có dấu hiệu là từ vựng hoặc chú thích, không phải câu hỏi.`);
  const needsReview = questions.filter((question) => question.recognitionConfidence < 0.68).length;
  if (needsReview)
    warnings.push(`${needsReview} câu có độ tin cậy thấp đã được đánh dấu để giáo viên kiểm tra.`);
  if (questions.some((question) => !question.options.length))
    warnings.push("Một số câu không có phương án A–D; hãy kiểm tra loại câu và nội dung.");
  return { questions, warnings };
}

export function parseQuestionTextLayout(text: string, sourcePage = 1) {
  const lines: PositionedLine[] = text
    .split(/\r?\n/)
    .map(clean)
    .filter(Boolean)
    .map((value, index) => ({
      text: value,
      page: sourcePage,
      x: 0,
      y: 10000 - index * 20,
      width: 0,
      height: 0,
      pageWidth: 0,
      pageHeight: 0,
    }));
  return parsePositionedQuestionLines(lines);
}

function buildLines(items: PdfTextItem[], page: number, pageWidth: number, pageHeight: number) {
  const tokens = items
    .filter((item) => clean(item.str).length > 0)
    .map((item) => ({
      text: clean(item.str),
      x: Number(item.transform?.[4] || 0),
      y: Number(item.transform?.[5] || 0),
      width: Math.max(0, Number(item.width || 0)),
      height: Math.max(8, Number(item.height || Math.abs(item.transform?.[3] || 10))),
    }));
  const rows: typeof tokens[] = [];
  for (const token of tokens.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((candidate) => Math.abs(candidate[0].y - token.y) <= Math.max(2.5, token.height * 0.35));
    if (row) row.push(token);
    else rows.push([token]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const x = Math.min(...row.map((item) => item.x));
    const y = Math.min(...row.map((item) => item.y));
    const right = Math.max(...row.map((item) => item.x + item.width));
    const height = Math.max(...row.map((item) => item.height));
    const fragments: string[] = [];
    row.forEach((item, index) => {
      if (index > 0) {
        const previous = row[index - 1];
        const gap = item.x - (previous.x + previous.width);
        if (gap > Math.max(28, height * 2.5)) fragments.push("<COL>");
      }
      fragments.push(item.text);
    });
    return {
      text: clean(fragments.join(" ")),
      page,
      x,
      y,
      width: right - x,
      height,
      pageWidth,
      pageHeight,
    };
  });
}

export async function extractQuestionsFromPdf(bytes: Uint8Array, startPage: number, endPage: number) {
  const pdfjs = await nativeImport("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false, isEvalSupported: false }).promise;
  const allLines: PositionedLine[] = [];
  try {
    for (let pageNumber = startPage; pageNumber <= endPage; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const text = await page.getTextContent();
      allLines.push(...orderPageLines(buildLines(text.items, pageNumber, viewport.width, viewport.height)));
    }
  } finally {
    await document.destroy();
  }
  const result = parsePositionedQuestionLines(allLines);
  if (!result.questions.length)
    result.warnings.push("Không nhận diện được câu hỏi. PDF có thể là ảnh scan và cần OCR.");
  return result;
}
