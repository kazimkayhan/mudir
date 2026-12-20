import { z } from "zod";

/**
 * The two currencies Mudir handles. AFN is the home currency: reports add
 * everything up in afghani.
 */
export const CURRENCIES = ["AFN", "USD"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const currencySchema = z.enum(CURRENCIES);

export const HOME_CURRENCY: CurrencyCode = "AFN";

/** Rates are typed with at most this many decimals (e.g. 70.3550). */
const RATE_DECIMALS = 4;
const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);
const CENTS_PER_UNIT = 100;
/** No real USD rate is this high; anything above is a typing mistake. */
const MAX_USD_RATE = 100_000;

/**
 * Afghani per one US dollar, as typed by the cashier on each transaction.
 * Positive, at most 4 decimals.
 */
export const usdRateSchema = z
  .number()
  .positive("validation.exchangeRateRequired")
  .max(MAX_USD_RATE, "validation.exchangeRateInvalid")
  .refine((rate) => {
    const scaled = rate * 10 ** RATE_DECIMALS;
    return Math.abs(scaled - Math.round(scaled)) < 1e-6;
  }, "validation.exchangeRateInvalid");

export const parseCurrency = (
  value: string | null | undefined
): CurrencyCode => (value === "USD" ? "USD" : "AFN");

/** Amount in whole cents (pul for AFN), rounded half away from zero. */
export const toCents = (amount: number): bigint => {
  const sign = amount < 0 ? -1 : 1;
  return BigInt(sign * Math.round(Math.abs(amount) * CENTS_PER_UNIT + 1e-6));
};

const fromCents = (cents: bigint): number => Number(cents) / CENTS_PER_UNIT;

const rateToScaled = (usdRate: number): bigint =>
  BigInt(Math.round(usdRate * 10 ** RATE_DECIMALS));

/** Integer division rounded half away from zero. */
const divideRounded = (numerator: bigint, denominator: bigint): bigint => {
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const quotient = (n * 2n + d) / (d * 2n);
  return negative ? -quotient : quotient;
};

/** Thrown (as an i18n key) when USD is involved but no usable rate was typed. */
export const RATE_REQUIRED_ERROR = "validation.exchangeRateRequired";

const assertRate = (usdRate: number | null | undefined): number => {
  if (usdRate === null || usdRate === undefined) {
    throw new Error(RATE_REQUIRED_ERROR);
  }
  if (!usdRateSchema.safeParse(usdRate).success) {
    throw new Error("validation.exchangeRateInvalid");
  }
  return usdRate;
};

/**
 * Convert money between AFN and USD at the typed rate (afghani per dollar).
 * Works on whole cents and a 4-decimal rate with integer arithmetic, so the
 * result is exact to the cent and the same on every machine. Same-currency
 * amounts only get rounded to cents and need no rate.
 */
export const convertMoney = (
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  usdRate: number | null | undefined
): number => {
  const cents = toCents(amount);
  if (from === to) {
    return fromCents(cents);
  }
  const scaledRate = rateToScaled(assertRate(usdRate));
  if (from === "USD") {
    return fromCents(divideRounded(cents * scaledRate, RATE_SCALE));
  }
  return fromCents(divideRounded(cents * RATE_SCALE, scaledRate));
};

/** Exact sum of money amounts, rounded to cents. */
export const sumMoney = (amounts: readonly number[]): number => {
  let total = 0n;
  for (const amount of amounts) {
    total += toCents(amount);
  }
  return fromCents(total);
};

/** quantity × unit price, exact to the cent. */
export const lineAmount = (quantity: number, unitPrice: number): number =>
  fromCents(BigInt(Math.round(quantity)) * toCents(unitPrice));

/**
 * Value of the `exchange_rate` column: afghani per one unit of `currency`.
 * Multiplying a stored amount by it gives afghani, so report SQL can add up
 * mixed-currency rows with `SUM(amount * exchange_rate)`.
 */
export const afnPerUnit = (
  currency: CurrencyCode,
  usdRate: number | null | undefined
): number => (currency === "USD" ? assertRate(usdRate) : 1);

/**
 * True when a transaction touching these currencies needs a typed rate: any
 * dollar amount does, even an all-dollar one, because reports add everything
 * up in afghani.
 */
export const needsUsdRate = (currencies: readonly CurrencyCode[]): boolean =>
  currencies.includes("USD");

/** Money split by currency, never added across currencies. */
export type MoneyByCurrency = Record<CurrencyCode, number>;

export const emptyMoneyByCurrency = (): MoneyByCurrency => ({ AFN: 0, USD: 0 });

export const addMoneyByCurrency = (
  totals: MoneyByCurrency,
  currency: CurrencyCode,
  amount: number
): MoneyByCurrency => ({
  ...totals,
  [currency]: sumMoney([totals[currency], amount]),
});
