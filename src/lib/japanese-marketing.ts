import type { Platform } from "@/types/domain";

export const TONE_4E_MODES = [
  "educate",
  "entertain",
  "empower",
  "engage",
] as const;
export type Tone4EMode = (typeof TONE_4E_MODES)[number];

export interface Tone4EOption {
  id: Tone4EMode;
  labelJa: string;
  labelEn: string;
  descJa: string;
  descEn: string;
  promptDirective: string;
}

export const TONE_4E_OPTIONS: Tone4EOption[] = [
  {
    id: "educate",
    labelJa: "学び・ノウハウ",
    labelEn: "Educate",
    descJa: "UI/UX・開発の実践的な知見をわかりやすく整理",
    descEn: "Practical UI/UX & engineering tips with scannable takeaways",
    promptDirective:
      "Lead with practical UI/UX or engineering tips and organize key points into scannable takeaways that readers can apply right away.",
  },
  {
    id: "entertain",
    labelJa: "共感・親しみ",
    labelEn: "Entertain",
    descJa: "制作現場のリアルや温かみのあるストーリーを共有",
    descEn: "Warm, relatable behind-the-scenes and studio stories",
    promptDirective:
      "Share a warm, relatable behind-the-scenes moment or studio story that feels human, approachable, and enjoyable to read.",
  },
  {
    id: "empower",
    labelJa: "課題解決・信頼",
    labelEn: "Empower",
    descJa: "クライアントの成果や解決アプローチで信頼を構築",
    descEn: "Client impact and solution-oriented credibility",
    promptDirective:
      "Focus on client impact, concrete problem-solving, and solution-oriented credibility that gives readers confidence to move forward.",
  },
  {
    id: "engage",
    labelJa: "対話・相談",
    labelEn: "Engage",
    descJa: "共感を生む問いかけと返信しやすいソフトなCTA",
    descEn: "Conversational hook with a clear question and soft CTA",
    promptDirective:
      "Open with a conversational hook and close with a clear question or soft CTA that naturally invites replies and discussion.",
  },
];

export const FOLD_LINE_LIMITS: Record<Platform, number> = {
  linkedin: 140,
  instagram: 125,
  facebook: 180,
  x: 280,
};

export const JST_PEAK_SLOTS: {
  id: string;
  labelJa: string;
  labelEn: string;
  hourJst: number;
  minuteJst: number;
}[] = [
  {
    id: "morning",
    labelJa: "朝通勤 08:00 JST",
    labelEn: "08:00 JST",
    hourJst: 8,
    minuteJst: 0,
  },
  {
    id: "lunch",
    labelJa: "ランチ 12:15 JST",
    labelEn: "12:15 JST",
    hourJst: 12,
    minuteJst: 15,
  },
  {
    id: "evening",
    labelJa: "帰宅 19:30 JST",
    labelEn: "19:30 JST",
    hourJst: 19,
    minuteJst: 30,
  },
];

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Calculates the next upcoming UTC timestamp corresponding to `hourJst:minuteJst`
 * in Asia/Tokyo (UTC+9), then formats it as `YYYY-MM-DDTHH:mm` in the browser's
 * local timezone for `<input type="datetime-local" />`.
 */
export function getNextJstPeakSlotLocalInput(
  hourJst: number,
  minuteJst: number
): string {
  const now = new Date();
  const nowJst = new Date(now.getTime() + JST_OFFSET_MS);

  let targetUtcMs = Date.UTC(
    nowJst.getUTCFullYear(),
    nowJst.getUTCMonth(),
    nowJst.getUTCDate(),
    hourJst - 9,
    minuteJst,
    0,
    0
  );

  if (targetUtcMs <= now.getTime()) {
    targetUtcMs += DAY_MS;
  }

  const localTarget = new Date(targetUtcMs);
  const yyyy = localTarget.getFullYear();
  const mm = pad2(localTarget.getMonth() + 1);
  const dd = pad2(localTarget.getDate());
  const hh = pad2(localTarget.getHours());
  const min = pad2(localTarget.getMinutes());

  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}
