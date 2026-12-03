import React from "react";

const tokenPattern =
  /(!?\[[^\]]*\]\((?:https?:\/\/[^\s)]+|\/[^\s)]+)\)|__[^\s_](?:[^_\n]{0,78}?[^\s_])?__|<u>[\s\S]{1,120}?<\/u>|\*\*[^\s*](?:[^*\n]{0,120}?[^\s*])?\*\*|<(?:b|strong)>[\s\S]{1,120}?<\/(?:b|strong)>)/gi;

export function renderFormattedText(text: string | null | undefined): React.ReactNode {
  if (!text) return "";
  const parts = text.split(tokenPattern);
  if (parts.length === 1) return text;
  return parts.map((part, index) => {
    if (!part) return null;
    const mediaMatch = part.match(/^(!?)\[(.*?)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)$/i);
    if (mediaMatch) {
      const isBang = mediaMatch[1] === "!";
      const label = mediaMatch[2] || "Hình minh họa câu hỏi";
      const src = mediaMatch[3];
      const isAudio =
        /^audio\b|nghe|발음|listening/i.test(label.trim()) ||
        /\.(?:mp3|wav|m4a|ogg|aac)(?:\?.*)?$/i.test(src);
      if (isAudio) {
        return (
          <span
            key={index}
            className="my-3 block rounded-xl border border-blue-200 bg-blue-50/70 p-3 shadow-sm max-w-xl"
          >
            <span className="mb-1.5 block text-xs font-bold text-[#092b4c]">
              🎧 {label && !/^audio$/i.test(label) ? label : "File nghe (Audio)"}
            </span>
            <audio
              controls
              preload="metadata"
              src={src}
              className="h-10 w-full"
            />
          </span>
        );
      }
      if (!isBang) {
        return <React.Fragment key={index}>{part}</React.Fragment>;
      }
      const alt = label;
      return (
        <span
          key={index}
          className="my-3 block overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm max-w-lg"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            loading="lazy"
            className="max-h-80 w-auto rounded-lg object-contain mx-auto"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
          {alt && alt !== "Hình minh họa câu hỏi" && (
            <span className="block px-3 py-1.5 text-center text-xs text-slate-500 italic bg-white/70 border-t border-slate-100">
              {alt}
            </span>
          )}
        </span>
      );
    }
    if (
      (part.startsWith("__") && part.endsWith("__") && part.length >= 5) ||
      (/^<u>[\s\S]+<\/u>$/i.test(part))
    ) {
      const inner = part.startsWith("__")
        ? part.slice(2, -2)
        : part.replace(/^<u>|<\/u>$/gi, "");
      return (
        <u
          key={index}
          className="font-bold text-[#092b4c] underline decoration-[#d91f2a] decoration-2 underline-offset-4"
        >
          {inner}
        </u>
      );
    }
    if (
      (part.startsWith("**") && part.endsWith("**") && part.length >= 5) ||
      (/^<(?:b|strong)>[\s\S]+<\/(?:b|strong)>$/i.test(part))
    ) {
      const inner = part.startsWith("**")
        ? part.slice(2, -2)
        : part.replace(/^<(?:b|strong)>|<\/(?:b|strong)>$/gi, "");
      return (
        <strong key={index} className="font-bold text-[#092b4c]">
          {inner}
        </strong>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

export function stripFormattedText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/!\[(.*?)\]\([^)]+\)/gi, "$1")
    .replace(/<\/?(?:u|b|strong|i|em)>/gi, "")
    .replace(/__(?![_\s])([^_\n]+?)(?<![_\s])__/g, "$1")
    .replace(/\*\*([^*]+?)\*\*/g, "$1");
}

const PRONUNCIATION_GRAPHEMES = [
  "ough",
  "tion",
  "sion",
  "ture",
  "sure",
  "ear",
  "eer",
  "air",
  "our",
  "tch",
  "dge",
  "th",
  "ch",
  "sh",
  "gh",
  "ph",
  "wh",
  "qu",
  "ea",
  "ee",
  "oo",
  "ou",
  "ow",
  "ai",
  "ay",
  "ei",
  "ie",
  "oa",
  "oe",
  "au",
  "aw",
  "ew",
  "ui",
  "ed",
  "es",
  "ar",
  "er",
  "ir",
  "or",
  "ur",
];

const SINGLE_PHONEME_LETTERS = ["a", "e", "i", "o", "u", "y", "c", "g", "s"];

export function enrichPronunciationOptions(
  options: string[],
  taskType?: string | null,
): string[] {
  if (taskType !== "PRONUNCIATION" || options.length < 2) return options;
  if (options.some((opt) => /__|<u>/i.test(opt))) return options;

  const parsed = options.map((opt) => {
    const match = opt.match(/^(\s*[A-H][.)]\s*)(.+)$/i);
    return match
      ? { prefix: match[1], word: match[2].trim() }
      : { prefix: "", word: opt.trim() };
  });

  if (parsed.some((item) => !item.word || /\s/.test(item.word))) {
    return options;
  }

  for (const grapheme of PRONUNCIATION_GRAPHEMES) {
    const regex = new RegExp(grapheme, "gi");
    const matchesAll = parsed.every((item) => {
      const found = item.word.match(regex);
      return found && found.length === 1;
    });
    if (matchesAll) {
      return parsed.map(
        (item) =>
          `${item.prefix}${item.word.replace(new RegExp(`(${grapheme})`, "i"), "__$1__")}`,
      );
    }
  }

  for (const letter of SINGLE_PHONEME_LETTERS) {
    const regex = new RegExp(letter, "gi");
    const matchesAll = parsed.every((item) => {
      const found = item.word.match(regex);
      return found && found.length === 1;
    });
    if (matchesAll) {
      return parsed.map(
        (item) =>
          `${item.prefix}${item.word.replace(new RegExp(`(${letter})`, "i"), "__$1__")}`,
      );
    }
  }

  return options;
}

export function formatArrangementPrompt(value: string): string {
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

export function cleanQuestionPrompt(
  content: string | null | undefined,
  section: string | null | undefined,
  taskType?: string | null,
  position?: number,
): string {
  const rawContent = formatArrangementPrompt((content || "").trim());
  const rawSection = (section || "").trim();
  const norm = (value: string) =>
    value
      .toLocaleLowerCase("vi")
      .replace(/^[ivxlcdm0-9]+[.)\s:-]*/i, "")
      .replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, "");

  const isDuplicateOfSection =
    !rawContent ||
    (rawSection.length > 0 && norm(rawContent) === norm(rawSection));

  if (!isDuplicateOfSection) return rawContent;

  switch (taskType) {
    case "PRONUNCIATION":
      return "Chọn từ có phần gạch chân được phát âm khác với các từ còn lại.";
    case "STRESS":
      return "Chọn từ có vị trí trọng âm chính khác với các từ còn lại.";
    case "ERROR_CORRECTION":
      return "Chọn phần gạch chân cần sửa trong câu.";
    case "SYNONYM":
      return "Chọn từ hoặc cụm từ đồng nghĩa với phần được nhấn mạnh.";
    case "ANTONYM":
      return "Chọn từ hoặc cụm từ trái nghĩa với phần được nhấn mạnh.";
    case "CLOZE":
    case "GAP_FILL":
      return `Chọn phương án đúng cho chỗ trống (${position || ""}):`;
    default:
      return rawSection ? "Chọn phương án đúng cho câu hỏi dưới đây:" : `Câu ${position || ""}`;
  }
}
