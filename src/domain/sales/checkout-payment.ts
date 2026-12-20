import type { CurrencyCode } from "@/domain/money/currency";
import { convertMoney, sumMoney } from "@/domain/money/currency";
import { coveringAmount } from "@/domain/sales/sale-money";

export interface CheckoutPaymentRow {
  amount: number;
  /** Currency the customer hands this money over in. */
  currency: CurrencyCode;
  key: string;
  method: string;
}

/**
 * A walk-in paying only cash may hand over more than the total and get
 * change back. A named customer may not: extra money would be ambiguous.
 */
export function checkoutAllowsOverpay(
  customerId: string,
  paymentRows: Pick<CheckoutPaymentRow, "method">[]
): boolean {
  return (
    !customerId &&
    paymentRows.length > 0 &&
    paymentRows.every((row) => row.method === "cash")
  );
}

export interface PaymentCapContext {
  allowOverpay: boolean;
  paymentRows: CheckoutPaymentRow[];
  saleCurrency: CurrencyCode;
  total: number;
  usdRate: number | null;
}

const hasRate = (usdRate: number | null): usdRate is number =>
  usdRate !== null && usdRate > 0;

/**
 * Most this row may hold, in the row's own currency, so the payments do not
 * pass the sale total. Undefined when there is no limit (change allowed) or
 * the limit cannot be worked out yet (dollar row without a rate).
 */
export function maxCheckoutPaymentForRow(
  rowKey: string,
  context: PaymentCapContext
): number | undefined {
  if (context.allowOverpay) {
    return;
  }
  const row = context.paymentRows.find((entry) => entry.key === rowKey);
  if (!row) {
    return;
  }
  const others = context.paymentRows.filter((entry) => entry.key !== rowKey);
  const crossesCurrency = [row, ...others].some(
    (entry) => entry.currency !== context.saleCurrency
  );
  if (crossesCurrency && !hasRate(context.usdRate)) {
    return;
  }
  const otherPaid = sumMoney(
    others.map((entry) =>
      convertMoney(
        entry.amount,
        entry.currency,
        context.saleCurrency,
        context.usdRate
      )
    )
  );
  const remaining = Math.max(0, sumMoney([context.total, -otherPaid]));
  return coveringAmount(
    remaining,
    context.saleCurrency,
    row.currency,
    context.usdRate
  );
}

export function capCheckoutPaymentAmount(
  amount: number,
  rowKey: string,
  context: PaymentCapContext
): number {
  const max = maxCheckoutPaymentForRow(rowKey, context);
  if (max === undefined) {
    return Math.max(0, amount);
  }
  return Math.max(0, Math.min(amount, max));
}

/** Caps every row; use after a change that affects all limits. */
export function capAllCheckoutPayments<Row extends CheckoutPaymentRow>(
  context: PaymentCapContext & { paymentRows: Row[] }
): Row[] {
  const rows: Row[] = context.paymentRows;
  return rows.map((row) => {
    const capped = { ...row };
    capped.amount = capCheckoutPaymentAmount(row.amount, row.key, context);
    return capped;
  });
}
