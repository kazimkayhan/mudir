"use client";

import { useState } from "react";
import type { CurrencyCode } from "@/domain/money/currency";
import { needsUsdRate } from "@/domain/money/currency";
import { coveringAmount } from "@/domain/sales/sale-money";

/** An unpaid balance (a credit sale or a supplier bill) in its own currency. */
export interface OpenDebt {
  balance: number;
  currency: CurrencyCode;
}

/**
 * What it takes to clear the debt when paying in `currency`, rounded up so
 * the debt really clears. Undefined while there is no debt, or while the
 * dollar rate the conversion needs has not been typed.
 */
export const amountToClear = (
  debt: OpenDebt | null | undefined,
  currency: CurrencyCode,
  usdRate: number | null
): number | undefined => {
  if (!debt) {
    return;
  }
  if (needsUsdRate([debt.currency, currency]) && usdRate === null) {
    return;
  }
  return coveringAmount(debt.balance, debt.currency, currency, usdRate);
};

/**
 * Form state for paying off a debt in afghani or dollars. The debt keeps its
 * own currency; the payment may be in either, at a rate typed for it.
 */
export function useDebtPayment(debt: OpenDebt | null | undefined) {
  const [amount, setAmount] = useState(0);
  const [currency, setCurrency] = useState<CurrencyCode>("AFN");
  const [usdRate, setUsdRate] = useState<number | null>(null);
  const needsRate = debt ? needsUsdRate([debt.currency, currency]) : false;

  const changeCurrency = (next: CurrencyCode) => {
    setCurrency(next);
    setAmount(amountToClear(debt, next, usdRate) ?? 0);
  };

  /** Start on a (new) debt: its full balance, in its own currency. */
  const startPaying = (next: OpenDebt | null | undefined) => {
    setCurrency(next?.currency ?? "AFN");
    setUsdRate(null);
    setAmount(Math.max(next?.balance ?? 0, 0));
  };

  return {
    amount,
    changeCurrency,
    currency,
    needsRate,
    payableBalance: amountToClear(debt, currency, usdRate),
    setAmount,
    setUsdRate,
    startPaying,
    /** The rate to save with the payment; only sent when dollars are involved. */
    submitRate: needsRate ? usdRate : null,
    usdRate,
  };
}
