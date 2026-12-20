const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Convert Persian / Arabic-Indic digits to ASCII 0-9. */
export function toAsciiDigits(value: string): string {
  let next = "";
  for (const char of value) {
    const persianIndex = PERSIAN_DIGITS.indexOf(char);
    if (persianIndex >= 0) {
      next += String(persianIndex);
      continue;
    }
    const arabicIndex = ARABIC_INDIC_DIGITS.indexOf(char);
    if (arabicIndex >= 0) {
      next += String(arabicIndex);
      continue;
    }
    next += char;
  }
  return next;
}

/**
 * Normalize typed numeric text: Eastern digits → ASCII, Arabic decimal → `.`,
 * strip thousand separators (`,`, `٬`, `،`).
 */
export function normalizeNumericText(value: string): string {
  return toAsciiDigits(value.trim())
    .replace(/٫/gu, ".")
    .replace(/[,\u066C\u060C]/gu, "");
}

/** Parse a number field value; empty or invalid input becomes `fallback` (default 0). */
export function parseNumberInput(value: string, fallback = 0): number {
  const trimmed = normalizeNumericText(value);
  if (
    trimmed === "" ||
    trimmed === "-" ||
    trimmed === "." ||
    trimmed === "-."
  ) {
    return fallback;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}
