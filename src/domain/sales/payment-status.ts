import { roundMoney } from "@/lib/format";

export type SaleDisplayStatus = "paid" | "partial" | "returned" | "unpaid";

export type SalePaymentStatus = "paid" | "partial";

export interface SalePaymentFields {
  change_amount: number;
  paid_amount: number;
  total_amount: number;
}

/**
 * Resolves how much of `paid_amount` counts toward the sale total.
 * Legacy rows stored gross tender when change was given (paid > total).
 * New rows store cumulative applied amount directly in `paid_amount`.
 */
export function reconcileAppliedAmount(sale: SalePaymentFields): number {
  const { change_amount, paid_amount, total_amount } = sale;
  if (change_amount > 0 && paid_amount > total_amount) {
    return Math.max(0, paid_amount - change_amount);
  }
  return Math.max(0, paid_amount);
}

export function computeBalanceDue(
  totalAmount: number,
  appliedAmount: number
): number {
  return Math.max(0, roundMoney(totalAmount - appliedAmount));
}

export function derivePaymentStatus(balanceDue: number): SalePaymentStatus {
  return balanceDue <= 0 ? "paid" : "partial";
}

export function deriveDisplayStatus(options: {
  appliedAmount: number;
  balanceDue: number;
  returned: boolean;
}): SaleDisplayStatus {
  if (options.returned) {
    return "returned";
  }
  if (options.balanceDue <= 0) {
    return "paid";
  }
  if (options.appliedAmount <= 0) {
    return "unpaid";
  }
  return "partial";
}

export function resolveSalePaymentState(
  sale: SalePaymentFields & { returned_at?: string | null }
): {
  appliedAmount: number;
  balanceDue: number;
  displayStatus: SaleDisplayStatus;
  paymentStatus: SalePaymentStatus;
} {
  const appliedAmount = reconcileAppliedAmount(sale);
  const balanceDue = computeBalanceDue(sale.total_amount, appliedAmount);
  return {
    appliedAmount,
    balanceDue,
    displayStatus: deriveDisplayStatus({
      appliedAmount,
      balanceDue,
      returned: Boolean(sale.returned_at),
    }),
    paymentStatus: derivePaymentStatus(balanceDue),
  };
}

export function computeSaleAmounts(options: {
  changeAmount: number;
  discountAmount: number;
  paidAmount: number;
  subtotal: number;
  taxAmount: number;
  totalAmount?: number;
}): {
  appliedAmount: number;
  balanceDue: number;
  paymentStatus: SalePaymentStatus;
  totalAmount: number;
} {
  const totalAmount =
    options.totalAmount ??
    Math.max(0, options.subtotal - options.discountAmount + options.taxAmount);
  const appliedAmount = reconcileAppliedAmount({
    change_amount: options.changeAmount,
    paid_amount: options.paidAmount,
    total_amount: totalAmount,
  });
  const balanceDue = computeBalanceDue(totalAmount, appliedAmount);
  return {
    appliedAmount,
    balanceDue,
    paymentStatus: derivePaymentStatus(balanceDue),
    totalAmount,
  };
}
