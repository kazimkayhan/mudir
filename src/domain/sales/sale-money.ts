import type { CurrencyCode } from "@/domain/money/currency";
import {
  convertMoney,
  HOME_CURRENCY,
  lineAmount,
  needsUsdRate,
  sumMoney,
} from "@/domain/money/currency";

/** A cart line priced in the product's own currency. */
export interface PricedLine {
  currency: CurrencyCode;
  quantity: number;
  unitPrice: number;
}

/** Money handed over at the counter, in the currency it was given in. */
export interface TenderedPayment {
  amount: number;
  currency: CurrencyCode;
}

export interface SaleMoneyInput {
  /** Discount in the sale currency. */
  discount: number;
  lines: readonly PricedLine[];
  payments: readonly TenderedPayment[];
  saleCurrency: CurrencyCode;
  usdRate: number | null;
}

export type SaleMoney =
  | { rateMissing: true }
  | {
      /** Money applied to the sale total, in the sale currency. */
      applied: number;
      balanceDue: number;
      /** Change owed to the customer, in the sale currency. */
      change: number;
      /** The same change in afghani: change is handed back in AFN. */
      changeAfn: number;
      /** Each line's unit price converted to the sale currency. */
      lineUnitPrices: number[];
      /** Each payment converted to the sale currency. */
      paymentAmounts: number[];
      rateMissing: false;
      subtotal: number;
      total: number;
    };

/**
 * Sale currency when the cashier has not picked one: a cart of only dollar
 * products is a dollar sale (so a credit balance stays in dollars); anything
 * else is an afghani sale.
 */
export const defaultSaleCurrency = (
  lineCurrencies: readonly CurrencyCode[]
): CurrencyCode =>
  lineCurrencies.length > 0 && lineCurrencies.every((c) => c === "USD")
    ? "USD"
    : HOME_CURRENCY;

/** True when the lines, payments or sale currency involve dollars. */
export const saleNeedsUsdRate = (
  input: Pick<SaleMoneyInput, "lines" | "payments" | "saleCurrency">
): boolean =>
  needsUsdRate([
    input.saleCurrency,
    ...input.lines.map((line) => line.currency),
    ...input.payments.map((payment) => payment.currency),
  ]);

/**
 * Largest rounding gap that converting the payments can create: one cent of
 * each foreign-currency payment, in the sale currency. A payment of $1.43
 * against 100 AFN at 70 converts to 100.10 AFN; that 0.10 is rounding, not
 * change.
 */
const conversionTolerance = (
  payments: readonly TenderedPayment[],
  saleCurrency: CurrencyCode,
  usdRate: number | null
): number =>
  sumMoney(
    payments
      .filter((payment) => payment.currency !== saleCurrency)
      .map((payment) =>
        convertMoney(0.01, payment.currency, saleCurrency, usdRate)
      )
  );

/**
 * All money for one sale, exact to the cent. Used both to show the checkout
 * totals and, in the bridge, to compute what gets saved, so the screen and
 * the database always agree.
 */
export const computeSaleMoney = (input: SaleMoneyInput): SaleMoney => {
  const { saleCurrency, usdRate } = input;
  if (saleNeedsUsdRate(input) && !(usdRate && usdRate > 0)) {
    return { rateMissing: true };
  }
  const lineUnitPrices = input.lines.map((line) =>
    convertMoney(line.unitPrice, line.currency, saleCurrency, usdRate)
  );
  const subtotal = sumMoney(
    input.lines.map((line, index) =>
      lineAmount(line.quantity, lineUnitPrices[index] ?? 0)
    )
  );
  const total = Math.max(0, sumMoney([subtotal, -input.discount]));
  const paymentAmounts = input.payments.map((payment) =>
    convertMoney(payment.amount, payment.currency, saleCurrency, usdRate)
  );
  const tendered = sumMoney(paymentAmounts);
  const excess = sumMoney([tendered, -total]);
  const withinRounding =
    excess > 0 &&
    excess <= conversionTolerance(input.payments, saleCurrency, usdRate);
  const change = excess > 0 && !withinRounding ? excess : 0;
  const applied = Math.min(tendered, total);
  return {
    applied,
    balanceDue: Math.max(0, sumMoney([total, -applied])),
    change,
    changeAfn: convertMoney(change, saleCurrency, HOME_CURRENCY, usdRate),
    lineUnitPrices,
    paymentAmounts,
    rateMissing: false,
    subtotal,
    total,
  };
};

/**
 * Smallest amount in `currency` that covers `amountInSale` once converted
 * back, so "pay the rest" in dollars never leaves a 0.10 AFN balance.
 */
export const coveringAmount = (
  amountInSale: number,
  saleCurrency: CurrencyCode,
  currency: CurrencyCode,
  usdRate: number | null
): number => {
  if (amountInSale <= 0) {
    return 0;
  }
  const converted = convertMoney(amountInSale, saleCurrency, currency, usdRate);
  const back = convertMoney(converted, currency, saleCurrency, usdRate);
  return back < amountInSale ? sumMoney([converted, 0.01]) : converted;
};
