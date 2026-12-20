"use client";

import { useEffect } from "react";
import type { SaleMoney } from "@/domain/sales/sale-money";

export type SaleValidationKey =
  | "validation.cartEmpty"
  | "validation.customerRequiredForPartial"
  | "validation.exchangeRateRequired"
  | "validation.paymentExceedsTotal"
  | null;

export interface SaleValidationInput {
  allowOverpay: boolean;
  cartLength: number;
  customerId: string;
  money: SaleMoney;
}

export function getSaleValidationKey(
  options: SaleValidationInput
): SaleValidationKey {
  if (options.cartLength === 0) {
    return "validation.cartEmpty";
  }
  const { money } = options;
  if (money.rateMissing) {
    return "validation.exchangeRateRequired";
  }
  if (money.change > 0 && !options.allowOverpay) {
    return "validation.paymentExceedsTotal";
  }
  if (money.balanceDue > 0 && !options.customerId) {
    return "validation.customerRequiredForPartial";
  }
  return null;
}

export function isSaleCompletionBlocked(options: SaleValidationInput): boolean {
  return getSaleValidationKey(options) !== null;
}

export function useSaleKeyboardComplete({
  isSubmitting,
  submitSale,
  validation,
}: {
  isSubmitting: boolean;
  submitSale: () => Promise<void>;
  validation: SaleValidationInput;
}): void {
  const blocked = isSaleCompletionBlocked(validation);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== "Enter") {
        return;
      }
      if (isSubmitting || blocked) {
        return;
      }
      event.preventDefault();
      submitSale().catch(() => undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [blocked, isSubmitting, submitSale]);
}
