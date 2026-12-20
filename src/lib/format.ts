const AFN_LABEL = "افغانی";
const USD_LABEL = "دالر";

/** Dari name of a currency, for labels and money amounts. */
export const currencyLabel = (currency: string): string =>
  currency === "USD" ? USD_LABEL : AFN_LABEL;
const NUMBER_LOCALE = "fa-AF";

export function roundMoney(amount: number): number {
  const sign = amount < 0 ? -1 : 1;
  const scaled = Math.abs(amount) * 100 + 1e-8;
  return (sign * Math.round(scaled)) / 100;
}

/**
 * Money with the afghani label. Whole amounts have no decimals (۲۱ افغانی, not
 * ۲۱٫۰۰), because the Dari decimal mark looks like a comma and ۲۱٫۰۰ reads as 2100.
 */
export function formatMoney(amount: number, currency = "AFN"): string {
  const rounded = roundMoney(amount);
  const fractionDigits = Number.isInteger(rounded) ? 0 : 2;
  const formatted = rounded.toLocaleString(NUMBER_LOCALE, {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  });
  return `${formatted} ${currencyLabel(currency)}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(NUMBER_LOCALE);
}

const WHOLE_NUMBER = new Intl.NumberFormat(NUMBER_LOCALE, {
  maximumFractionDigits: 0,
});
const COMPACT_NUMBER = new Intl.NumberFormat(NUMBER_LOCALE, {
  maximumFractionDigits: 1,
  notation: "compact",
});
const SHORT_DAY = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const FULL_DAY = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  dateStyle: "full",
  timeZone: "UTC",
});

/** Whole number in Dari digits, e.g. ۶۱٬۸۱۰. */
export function formatNumber(value: number): string {
  return WHOLE_NUMBER.format(value);
}

/** Money rounded to whole afghani, for report totals where decimals are noise. */
export function formatMoneyWhole(amount: number, currency = "AFN"): string {
  return `${WHOLE_NUMBER.format(amount)} ${currencyLabel(currency)}`;
}

/**
 * Money kept apart by currency, e.g. "۱۲٬۰۰۰ افغانی + ۳۵۰ دالر". Amounts in
 * different currencies are never added together. Zero currencies are left
 * out; all zero shows "۰ افغانی".
 */
export function formatMoneyByCurrency(
  totals: { AFN: number; USD: number },
  format: (amount: number, currency: string) => string = formatMoneyWhole
): string {
  const parts = (["AFN", "USD"] as const)
    .filter((currency) => totals[currency] !== 0)
    .map((currency) => format(totals[currency], currency));
  return parts.length > 0 ? parts.join(" + ") : format(0, "AFN");
}

/** Short axis label, e.g. ۶۱٫۸ هزار. */
export function formatCompactNumber(value: number): string {
  return COMPACT_NUMBER.format(value);
}

/** A `YYYY-MM-DD` day key as a short (۲۹ قوس) or full Dari date. */
export function formatDayKey(dayKey: string, style: "short" | "full"): string {
  const date = new Date(`${dayKey}T00:00:00Z`);
  return style === "short" ? SHORT_DAY.format(date) : FULL_DAY.format(date);
}
