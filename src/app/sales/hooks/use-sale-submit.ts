"use client";

import { useCallback } from "react";
import type { SaleValidationInput } from "@/app/sales/hooks/use-sale-keyboard";
import { getSaleValidationKey } from "@/app/sales/hooks/use-sale-keyboard";
import type { CartLine, PaymentRow, Receipt } from "@/app/sales/types";
import { completePosSale } from "@/bridge/sales";
import type { CurrencyCode } from "@/domain/money/currency";
import { lineAmount } from "@/domain/money/currency";
import type { TranslationKey } from "@/i18n";
import { toastSuccess, toastTranslatedError } from "@/lib/app-toast";
import { enrichSaleErrorWithCartNames } from "@/lib/sale-error-display";
import { translateError } from "@/lib/translate-error";

export function useSaleSubmit({
  cart,
  discount,
  onReset,
  onSuccess,
  paymentRows,
  saleCurrency,
  setError,
  setIsSubmitting,
  t,
  usdRate,
  validation,
}: {
  cart: CartLine[];
  discount: number;
  /** Clears the cart, customer, payments and rate for the next sale. */
  onReset: () => void;
  onSuccess: (receipt: Receipt) => Promise<void>;
  paymentRows: PaymentRow[];
  saleCurrency: CurrencyCode;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  setIsSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
  t: (key: TranslationKey) => string;
  usdRate: number | null;
  validation: SaleValidationInput;
}) {
  return useCallback(async () => {
    setError(null);
    const validationKey = getSaleValidationKey(validation);
    const { money } = validation;
    if (validationKey || money.rateMissing) {
      setError(t(validationKey ?? "validation.exchangeRateRequired"));
      return;
    }
    setIsSubmitting(true);
    try {
      const { saleId } = await completePosSale(
        {
          ...(validation.customerId
            ? { customerId: validation.customerId }
            : {}),
          discountAmount: discount,
          items: cart.map((line) => ({
            batchPicks: line.batchPicks,
            priceCurrency: line.currency,
            productId: line.productId,
            quantity: line.qty,
            unitPrice: line.unitPrice,
          })),
          paidAmount: money.applied,
          taxAmount: 0,
        },
        {
          channel: "in_store",
          payments: paymentRows.map((row) => ({
            amount: row.amount,
            currency: row.currency,
            method: row.method,
          })),
          saleCurrency,
          usdRate,
        }
      );
      // The receipt shows every line in the sale currency, as saved.
      const lines = cart.map((line, index) => {
        const unitPrice = money.lineUnitPrices[index] ?? 0;
        return {
          key: line.key,
          lineTotal: lineAmount(line.qty, unitPrice),
          name: line.name,
          qty: line.qty,
          unitPrice,
        };
      });
      const receipt: Receipt = {
        balanceDue: money.balanceDue > 0 ? money.balanceDue : undefined,
        change: money.change,
        changeAfn: money.changeAfn,
        createdAt: new Date().toISOString(),
        currency: saleCurrency,
        discount,
        lines,
        paid: money.applied,
        payments: paymentRows
          .filter((row) => row.amount > 0)
          .map((row) => ({
            amount: row.amount,
            currency: row.currency,
            key: row.key,
          })),
        saleId,
        subtotal: money.subtotal,
        total: money.total,
        usdRate,
      };
      onReset();
      await onSuccess(receipt);
      toastSuccess(t("pos.toast.saleComplete"));
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      toastTranslatedError(t, error);
      setError(translateError(t, enrichSaleErrorWithCartNames(message, cart)));
    } finally {
      setIsSubmitting(false);
    }
  }, [
    cart,
    discount,
    onReset,
    onSuccess,
    paymentRows,
    saleCurrency,
    setError,
    setIsSubmitting,
    t,
    usdRate,
    validation,
  ]);
}
