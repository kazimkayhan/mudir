import type { TranslationKey } from "@/i18n";

export const EXPENSE_CATEGORY_PRESETS = [
  "rent",
  "utilities",
  "transport",
  "salary",
  "other",
] as const;

type ExpenseCategoryPreset = (typeof EXPENSE_CATEGORY_PRESETS)[number];

const CATEGORY_KEYS: Record<ExpenseCategoryPreset, TranslationKey> = {
  other: "finance.category.other",
  rent: "finance.category.rent",
  salary: "finance.category.salary",
  transport: "finance.category.transport",
  utilities: "finance.category.utilities",
};

/** Dari label for a stored expense category; custom categories show as typed. */
export const expenseCategoryLabel = (
  t: (key: TranslationKey) => string,
  category: string
): string =>
  category in CATEGORY_KEYS
    ? t(CATEGORY_KEYS[category as ExpenseCategoryPreset])
    : category;
