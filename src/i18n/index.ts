import faAF from "@/i18n/fa-AF.json" with { type: "json" };

export type TranslationKey = keyof typeof faAF;

const messages: Record<string, string> = faAF;

export function translate(
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  let text = messages[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}
