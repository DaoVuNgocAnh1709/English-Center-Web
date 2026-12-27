"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Hand, Heart, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { HannahFoxMascot, type MascotMood } from "./hannah-fox-mascot";
import { playFlagDing, playSelectPop, playStepClick } from "@/lib/sound-engine";
import { speakEnglish } from "@/lib/speech-engine";

type WordCard = {
  word: string;
  ipa: string;
  meaning: string;
  example: string;
};

const WORD_BANK: WordCard[] = [
  {
    word: "Brilliant",
    ipa: "/ˈbrɪl.jənt/",
    meaning: "Thông minh, xuất sắc",
    example: "You did a brilliant job on the quiz!",
  },
  {
    word: "Curious",
    ipa: "/ˈkjʊə.ri.əs/",
    meaning: "Ham học hỏi, tò mò",
    example: "Curious students learn new words fast.",
  },
  {
    word: "Confident",
    ipa: "/ˈkɒn.fɪ.dənt/",
    meaning: "Tự tin",
    example: "Speak English with a confident voice!",
  },
  {
    word: "Adventure",
    ipa: "/ədˈven.tʃər/",
    meaning: "Cuộc phiêu lưu",
    example: "Every English lesson is a fun adventure.",
  },
  {
    word: "Achieve",
    ipa: "/əˈtʃiːv/",
    meaning: "Đạt được, chinh phục",
    example: "Practice daily to achieve high scores.",
  },
  {
    word: "Courage",
    ipa: "/ˈkʌr.ɪdʒ/",
    meaning: "Lòng dũng cảm",
    example: "Have the courage to try tricky questions!",
  },
  {
    word: "Sparkle",
    ipa: "/ˈspɑː.kəl/",
    meaning: "Lấp lánh, tỏa sáng",
    example: "Your English skills sparkle today!",
  },
  {
    word: "Journey",
    ipa: "/ˈdʒɜː.ni/",
    meaning: "Hành trình",
    example: "Enjoy your learning journey with Hannah!",
  },
  {
    word: "Discover",
    ipa: "/dɪˈskʌv.ər/",
    meaning: "Khám phá",
    example: "Let's discover a new grammar rule today.",
  },
  {
    word: "Awesome",
    ipa: "/ˈɔː.səm/",
    meaning: "Tuyệt vời",
    example: "That answer is totally awesome!",
  },
];

const GREETINGS = [
  {
    en: "Hi friend! Ready to ace English today?",
    vi: "Chào bạn nhỏ! Hôm nay cùng Hannah chinh phục tiếng Anh nhé!",
  },
  {
    en: "Hello! One question at a time, you got this!",
    vi: "Xin chào! Làm từng câu một thật bình tĩnh, bạn làm được mà!",
  },
  {
    en: "Welcome back! Let's earn some XP together!",
    vi: "Mừng bạn quay lại! Cùng tích XP thăng hạng nào!",
  },
];

const PET_LINES = [
  "Hehe, nhột quá! Cảm ơn bạn đã xoa đầu Hannah nha!",
  "Yêu quá đi! Xoa đầu xong làm thử 1 đề kiếm XP nhé!",
  "Mình nạp đầy năng lượng rồi! Sẵn sàng luyện đề chưa nào?",
  "Tai Hannah rung rinh nè! Bạn siêu dễ thương luôn!",
];

const CHEER_LINES = [
  "Mỗi ngày chỉ cần 10 phút luyện đề là điểm tiếng Anh tăng vèo vèo!",
  "Sai một câu không sao đâu — lật thẻ Flashcard 3D là nhớ ngay!",
  "Từng bước nhỏ tạo nên kết quả lớn. Bé Cáo tin ở bạn!",
];

export function HannahCompanionStage({
  studentName,
  activeDraftTitle,
}: {
  studentName?: string | null;
  activeDraftTitle?: string | null;
}) {
  const [mood, setMood] = useState<MascotMood>("idle");
  const [petCount, setPetCount] = useState(0);
  const [wordIdx, setWordIdx] = useState(0);
  const [mode, setMode] = useState<"chat" | "word">("chat");
  const [bubbleText, setBubbleText] = useState<string>(() =>
    activeDraftTitle
      ? `Ê ${studentName ? studentName.split(" ").pop() : "bạn"} ơi, còn đề "${activeDraftTitle}" đang làm dở kìa!`
      : studentName
        ? `Chào ${studentName.split(" ").pop()}! Di chuột quanh đây hoặc chạm vào Hannah nhé!`
        : "Chào bạn! Di chuột quanh đây hoặc chạm vào Bé Cáo Hannah để chơi cùng mình nha!",
  );
  const [bubbleSub, setBubbleSub] = useState<string | null>(null);

  const currentWord = WORD_BANK[wordIdx % WORD_BANK.length];

  const handlePet = () => {
    const nextCount = petCount + 1;
    setPetCount(nextCount);
    setMode("chat");
    setMood("happy");
    setBubbleText(PET_LINES[nextCount % PET_LINES.length]);
    setBubbleSub(null);
    window.setTimeout(() => setMood("idle"), 1800);
  };

  const handleWave = () => {
    playFlagDing();
    const pick = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
    setMode("chat");
    setMood("wave");
    setBubbleText(pick.vi);
    setBubbleSub(`"${pick.en}"`);
    speakEnglish(pick.en, { rate: 0.96 });
    window.setTimeout(() => setMood("idle"), 2400);
  };

  const handleWordOfDay = () => {
    playSelectPop();
    const nextIdx = mode === "word" ? (wordIdx + 1) % WORD_BANK.length : wordIdx;
    setWordIdx(nextIdx);
    setMode("word");
    setMood("detective");
  };

  const handleCheer = () => {
    playFlagDing();
    const line = CHEER_LINES[Math.floor(Math.random() * CHEER_LINES.length)];
    setMode("chat");
    setMood("celebrate");
    setBubbleText(line);
    setBubbleSub(null);
    window.setTimeout(() => setMood("idle"), 2400);
  };

  return (
    <div className="relative overflow-hidden rounded-[30px] border-2 border-[var(--line)] bg-[var(--surface-card)] p-5 shadow-[0_8px_28px_rgba(45,34,60,0.07)] sm:p-6">
      {/* Subtle warm radial spotlight behind Bé Cáo Hannah */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(255,183,3,0.22)_0%,rgba(255,75,92,0.08)_50%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 -left-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(31,181,163,0.16)_0%,transparent_70%)]"
      />

      {/* Top Companion Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--brand-aqua)]" />
          <span className="font-display text-sm font-extrabold text-[var(--brand-blue-dark)]">
            Bé Cáo Hannah
          </span>
        </div>
        {petCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-red-soft)] px-2.5 py-1 font-display text-xs font-extrabold tabular-nums text-[var(--brand-red)]">
            <Heart size={12} className="fill-current" /> {petCount}
          </span>
        ) : (
          <span className="text-xs font-bold text-[var(--muted)]">
            Chạm vào mình nhé
          </span>
        )}
      </div>

      {/* Speech / Word-of-the-Day Interactive Bubble */}
      <div className="relative z-10 mt-3 min-h-[82px]">
        <AnimatePresence mode="wait">
          {mode === "word" ? (
            <motion.div
              key={`word-${currentWord.word}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border-2 border-[var(--brand-sky)]/35 bg-[var(--brand-sky-soft)] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-baseline gap-2">
                    <strong className="font-display text-lg font-extrabold text-[var(--brand-blue-dark)]">
                      {currentWord.word}
                    </strong>
                    <span className="text-xs font-bold text-[var(--muted)]">
                      {currentWord.ipa}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-extrabold text-[var(--brand-red)]">
                    {currentWord.meaning}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                    “{currentWord.example}”
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playStepClick();
                      speakEnglish(`${currentWord.word}. ${currentWord.example}`, {
                        rate: 0.92,
                      });
                    }}
                    className="grid h-9 w-9 place-items-center rounded-xl border-2 border-[var(--brand-sky-dark)] bg-[var(--brand-sky)] text-white shadow-[0_3px_0_var(--brand-sky-dark)] transition hover:brightness-105 active:translate-y-0.5"
                    aria-label={`Nghe phát âm từ ${currentWord.word}`}
                    title="Nghe phát âm tiếng Anh"
                  >
                    <Volume2 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleWordOfDay}
                    className="grid h-9 w-9 place-items-center rounded-xl border-2 border-[var(--line)] bg-[var(--surface-card)] text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-red)]"
                    aria-label="Đổi từ vựng khác"
                    title="Từ tiếp theo"
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={bubbleText}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border-2 border-[var(--line)] bg-[var(--surface)]/80 px-4 py-3 text-sm font-bold leading-snug text-[var(--brand-blue-dark)]"
            >
              <p>{bubbleText}</p>
              {bubbleSub && (
                <p className="mt-1 text-xs font-extrabold text-[var(--brand-red)]">
                  {bubbleSub}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Live Animated Vector Character Stage (transparent, no boxy photo frame!) */}
      <div className="relative z-10 my-2 flex items-center justify-center">
        <HannahFoxMascot
          mood={mood}
          size={196}
          trackCursor
          interactive
          onPet={handlePet}
          ariaLabel="Chạm vào Bé Cáo Hannah để xoa đầu và tương tác"
        />
      </div>

      {/* 3 Interactive Companion Action Pills */}
      <div className="relative z-10 mt-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleWave}
          className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-cream)] px-2.5 py-2 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-red)] hover:bg-[var(--brand-red-soft)] hover:text-[var(--brand-red)] active:translate-y-0.5"
        >
          <Hand size={14} className="shrink-0 text-[var(--brand-red)]" />
          <span className="truncate">Chào bạn</span>
        </button>
        <button
          type="button"
          onClick={handleWordOfDay}
          className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 px-2.5 py-2 font-display text-xs font-extrabold transition active:translate-y-0.5 ${
            mode === "word"
              ? "border-[var(--brand-sky-dark)] bg-[var(--brand-sky)] text-white"
              : "border-[var(--line)] bg-[var(--bg-cream)] text-[var(--brand-blue-dark)] hover:border-[var(--brand-sky)] hover:bg-[var(--brand-sky-soft)]"
          }`}
        >
          <BookOpen
            size={14}
            className={`shrink-0 ${mode === "word" ? "text-white" : "text-[var(--brand-sky)]"}`}
          />
          <span className="truncate">Từ vựng</span>
        </button>
        <button
          type="button"
          onClick={handleCheer}
          className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-cream)] px-2.5 py-2 font-display text-xs font-extrabold text-[var(--brand-blue-dark)] transition hover:border-[var(--brand-mango-dark)] hover:bg-[var(--brand-amber-soft)] active:translate-y-0.5"
        >
          <Sparkles size={14} className="shrink-0 text-[var(--brand-mango-dark)]" />
          <span className="truncate">Cổ vũ</span>
        </button>
      </div>
    </div>
  );
}
