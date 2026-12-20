import { roundMoney } from "@/lib/format";

export interface PaymentDraft {
  amount: number;
  method: string;
}

export function sumPayments(payments: PaymentDraft[]): number {
  let total = 0;
  for (const payment of payments) {
    total += payment.amount;
  }
  return roundMoney(total);
}
