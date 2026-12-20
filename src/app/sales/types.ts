import type { CurrencyCode } from "@/domain/money/currency";
import type { PaymentMethod } from "@/domain/payments/methods";

export interface CartLine {
  batchLabel?: string;
  batchPicks?: { batchId: string; quantity: number }[];
  /** Currency of unitPrice: the product's own currency. */
  currency: CurrencyCode;
  key: string;
  name: string;
  productId: string;
  qty: number;
  unitPrice: number;
}

export interface Receipt {
  balanceDue?: number;
  /** Change in the sale currency. */
  change: number;
  /** The same change in afghani, as handed back. */
  changeAfn: number;
  createdAt?: string;
  /** Currency of every amount on the receipt except changeAfn and payments. */
  currency: CurrencyCode;
  discount: number;
  lines: {
    key: string;
    lineTotal: number;
    name: string;
    qty: number;
    unitPrice: number;
  }[];
  /** Amount applied toward the sale total (not gross tender). */
  paid: number;
  /** Money as handed over, each in its own currency. */
  payments: { amount: number; currency: CurrencyCode; key: string }[];
  saleId: string;
  subtotal: number;
  total: number;
  /** Afghani per dollar used for this sale, if dollars were involved. */
  usdRate: number | null;
}

export interface PaymentRow {
  amount: number;
  currency: CurrencyCode;
  key: string;
  method: PaymentMethod;
}

export type SalesTab = "checkout" | "history" | "orders";

export function parseSalesTab(value: string | null): SalesTab {
  if (value === "history" || value === "orders") {
    return value;
  }
  return "checkout";
}
