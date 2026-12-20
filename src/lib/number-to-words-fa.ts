/**
 * Ported from mudir-petroleum.
 * Number → words for Kabuli Dari (دری کابل), not Iranian Persian.
 * e.g. دوصد / چار / هژده / چارده — نه دویست / چهار / هجده.
 */

const ONES = [
  "صفر",
  "یک",
  "دو",
  "سه",
  "چار",
  "پنج",
  "شش",
  "هفت",
  "هشت",
  "نه",
] as const;

const TEENS = [
  "ده",
  "یازده",
  "دوازده",
  "سیزده",
  "چارده",
  "پانزده",
  "شانزده",
  "هفده",
  "هژده",
  "نوزده",
] as const;

const TENS = [
  "",
  "",
  "بیست",
  "سی",
  "چهل",
  "پنجاه",
  "شصت",
  "هفتاد",
  "هشتاد",
  "نود",
] as const;

/** Kabuli forms: دوصد، سه‌صد، … (نه دویست / سیصد ایرانی). */
const HUNDREDS = [
  "",
  "صد",
  "دوصد",
  "سه‌صد",
  "چارصد",
  "پنج‌صد",
  "شش‌صد",
  "هفت‌صد",
  "هشت‌صد",
  "نه‌صد",
] as const;

const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"] as const;

function joinParts(parts: string[]): string {
  return parts.filter(Boolean).join(" و ");
}

/** Convert 0–999 to Kabuli Dari words. */
function underThousand(n: number): string {
  if (n === 0) {
    return "";
  }
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds > 0) {
    parts.push(HUNDREDS[hundreds] ?? "");
  }
  if (rest === 0) {
    return joinParts(parts);
  }
  if (rest < 10) {
    parts.push(ONES[rest] ?? "");
  } else if (rest < 20) {
    parts.push(TEENS[rest - 10] ?? "");
  } else {
    const ten = Math.floor(rest / 10);
    const one = rest % 10;
    parts.push(TENS[ten] ?? "");
    if (one > 0) {
      parts.push(ONES[one] ?? "");
    }
  }
  return joinParts(parts);
}

/** Convert a non-negative integer to Kabuli Dari words. */
export function integerToWordsFa(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  const n = Math.trunc(Math.abs(value));
  if (n === 0) {
    return ONES[0];
  }

  const parts: string[] = [];
  let remaining = n;
  let scaleIndex = 0;

  while (remaining > 0 && scaleIndex < SCALES.length) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const scale = SCALES[scaleIndex] ?? "";
      // «هزار» alone is natural in Dari when the chunk is exactly 1.
      if (scale && chunk === 1) {
        parts.unshift(scale);
      } else {
        const chunkWords = underThousand(chunk);
        parts.unshift(scale ? `${chunkWords} ${scale}` : chunkWords);
      }
    }
    remaining = Math.floor(remaining / 1000);
    scaleIndex += 1;
  }

  return joinParts(parts);
}

/**
 * Convert a number (optional fraction) to Kabuli Dari words.
 * Fractions after «عشاریه» are read as a full number (۲٫۳۴ → دو عشاریه سی و چار).
 */
export function numberToWordsFa(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  const negative = value < 0;
  const abs = Math.abs(value);
  const factor = 10 ** Math.max(0, fractionDigits);
  const rounded =
    fractionDigits > 0
      ? Math.round(abs * factor + Number.EPSILON) / factor
      : Math.round(abs);
  const [intPartRaw, fracRaw = ""] = rounded.toFixed(fractionDigits).split(".");
  const intPart = Number(intPartRaw);
  let words = integerToWordsFa(intPart);

  if (fractionDigits > 0 && Number(fracRaw) > 0) {
    const fracWords = integerToWordsFa(Number(fracRaw));
    words = `${words} عشاریه ${fracWords}`;
  }

  if (negative && words) {
    return `منفی ${words}`;
  }
  return words;
}

export function afnToWordsFa(amount: number): string {
  const words = numberToWordsFa(amount, 2);
  return words ? `${words} افغانی` : "";
}

export function usdToWordsFa(amount: number): string {
  const words = numberToWordsFa(amount, 2);
  return words ? `${words} دالر` : "";
}
