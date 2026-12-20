import type { TranslationKey } from "@/i18n";
import { translate } from "@/i18n";

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>
) => string;

export function useI18n(): { t: Translate } {
  return { t: translate };
}

export function useTranslations(): Translate {
  return translate;
}
