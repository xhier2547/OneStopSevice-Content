const URL_REGEX = /https?:\/\/[^\s\u3000]+/gi;
const X_URL_WEIGHT = 23;
export const X_MAX_WEIGHT = 280;

/**
 * Counts X (Twitter) weighted characters:
 * - Each http(s) URL counts as 23 units regardless of actual length.
 * - ASCII / Latin-1 / half-width code points count as 1 unit.
 * - Full-width Japanese (CJK, Hiragana, Katakana, full-width punctuation) and emoji count as 2 units.
 *
 * Uses Unicode code point iteration so surrogate pairs (emoji) are counted once as weight 2.
 */
export function countXWeightedChars(text: string): number {
  if (!text) return 0;

  let weight = 0;
  let lastIndex = 0;

  for (const match of text.matchAll(URL_REGEX)) {
    const start = match.index ?? 0;
    const url = match[0];

    weight += countNonUrlSegment(text.slice(lastIndex, start));
    weight += X_URL_WEIGHT;
    lastIndex = start + url.length;
  }

  weight += countNonUrlSegment(text.slice(lastIndex));
  return weight;
}

function countNonUrlSegment(segment: string): number {
  let total = 0;

  for (const char of segment) {
    const codePoint = char.codePointAt(0) ?? 0;

    // Approximate X's weighted length ranges:
    // weight 1: U+0000–U+10FF, U+2000–U+200D, U+2010–U+201F, U+2032–U+2037
    // weight 2: everything else (CJK, Japanese full-width, emoji, etc.)
    const isSingleWeight =
      (codePoint >= 0x0000 && codePoint <= 0x10ff) ||
      (codePoint >= 0x2000 && codePoint <= 0x200d) ||
      (codePoint >= 0x2010 && codePoint <= 0x201f) ||
      (codePoint >= 0x2032 && codePoint <= 0x2037);

    total += isSingleWeight ? 1 : 2;
  }

  return total;
}

/**
 * Finds NG words that appear inside the provided text (case-insensitive substring match).
 */
export function findNgWords(text: string, ngWords: string[]): string[] {
  if (!text || ngWords.length === 0) return [];

  const normalizedText = text.toLowerCase();
  const seen = new Set<string>();
  const matches: string[] = [];

  for (const rawWord of ngWords) {
    const word = rawWord.trim();
    if (!word) continue;

    const normalizedWord = word.toLowerCase();
    if (seen.has(normalizedWord)) continue;

    if (normalizedText.includes(normalizedWord)) {
      seen.add(normalizedWord);
      matches.push(word);
    }
  }

  return matches;
}
