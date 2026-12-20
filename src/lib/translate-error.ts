import type { TranslationKey } from "@/i18n";
import { parseLocalizedError } from "@/lib/localized-error";

export function translateError(
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  message: string
): string {
  const localized = parseLocalizedError(message);
  if (localized) {
    const translated = t(localized.key as TranslationKey, localized.params);
    if (translated !== localized.key) {
      return translated;
    }
  }
  if (message.includes(".")) {
    const translated = t(message as TranslationKey);
    if (translated !== message) {
      return translated;
    }
  }
  return message;
}
