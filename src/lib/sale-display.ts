import type { SaleDisplayStatus } from "@/domain/sales/payment-status";
import { resolveSalePaymentState } from "@/domain/sales/payment-status";
import type { TranslationKey } from "@/i18n";

export function getSaleAmounts(sale: {
  change_amount: number;
  paid_amount: number;
  returned_at?: string | null;
  total_amount: number;
}): {
  appliedAmount: number;
  balanceDue: number;
  displayStatus: SaleDisplayStatus;
  paymentStatus: "paid" | "partial";
} {
  const state = resolveSalePaymentState(sale);
  return {
    appliedAmount: state.appliedAmount,
    balanceDue: state.balanceDue,
    displayStatus: state.displayStatus,
    paymentStatus: state.paymentStatus,
  };
}

export function saleDisplayStatusKey(
  status: SaleDisplayStatus
): TranslationKey {
  switch (status) {
    case "returned":
      return "pos.returned";
    case "unpaid":
      return "sales.status.unpaid";
    case "partial":
      return "sales.status.partial";
    default:
      return "sales.status.paid";
  }
}

export function paymentMethodLabelKey(method: string): TranslationKey {
  if (method === "cash" || method === "installment") {
    return `payments.method.${method}` as TranslationKey;
  }
  return "payments.method.cash";
}
