import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import type { CurrencyCode, MoneyByCurrency } from "@/domain/money/currency";
import {
  afnPerUnit,
  convertMoney,
  emptyMoneyByCurrency,
  needsUsdRate,
  parseCurrency,
  RATE_REQUIRED_ERROR,
  sumMoney,
  usdRateSchema,
} from "@/domain/money/currency";
import { applyToBalance } from "@/domain/payments/apply-to-balance";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { roundMoney } from "@/lib/format";
import { runInTransaction } from "@/lib/run-in-transaction";

/** What you owe suppliers, per currency: a dollar bill stays in dollars. */
export async function getTotalApOutstanding(): Promise<MoneyByCurrency> {
  const totals = emptyMoneyByCurrency();
  if (!isTauri()) {
    return totals;
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT currency_code, COALESCE(SUM(balance_due), 0) AS total
     FROM purchases WHERE balance_due > 0 GROUP BY currency_code`
  );
  const rows = z
    .array(z.object({ currency_code: z.string(), total: z.coerce.number() }))
    .parse(raw);
  for (const row of rows) {
    const currency = parseCurrency(row.currency_code);
    totals[currency] = sumMoney([totals[currency], row.total]);
  }
  return totals;
}

const purchaseBalanceSchema = z.array(
  z.object({
    amount_paid: z.coerce.number(),
    balance_due: z.coerce.number(),
    currency_code: z.string(),
    exchange_rate: z.coerce.number(),
    id: z.string(),
    total_cost: z.coerce.number(),
  })
);

export async function recordPurchasePayment(input: {
  amount: number;
  /** Currency the supplier is paid in; defaults to the bill's currency. */
  currency?: CurrencyCode;
  method?: string;
  notes?: string;
  paymentDate: string;
  purchaseId: string;
  reference?: string;
  /** Afghani per dollar for this payment; required when dollars are involved. */
  usdRate?: number | null;
}): Promise<{ id: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  if (input.amount <= 0) {
    throw new Error("validation.amountPositive");
  }
  const usdRate =
    input.usdRate === null || input.usdRate === undefined
      ? null
      : usdRateSchema.parse(input.usdRate);
  const operatorId = await requireOperatorId();
  const paymentId = crypto.randomUUID();
  const now = new Date().toISOString();
  const amount = roundMoney(input.amount);

  // Read the balance inside the write transaction so two quick payments
  // cannot both pass the check and overpay the supplier.
  await runInTransaction(async (dbTx) => {
    const purchaseRaw = await dbTx.select<unknown>(
      "SELECT id, total_cost, amount_paid, balance_due, currency_code, exchange_rate FROM purchases WHERE id = $1",
      [input.purchaseId]
    );
    const [purchase] = purchaseBalanceSchema.parse(purchaseRaw);
    if (!purchase) {
      throw new Error("validation.purchaseNotFound");
    }
    const billCurrency = parseCurrency(purchase.currency_code);
    const payCurrency = input.currency ?? billCurrency;
    if (needsUsdRate([billCurrency, payCurrency]) && usdRate === null) {
      throw new Error(RATE_REQUIRED_ERROR);
    }
    const applied = applyToBalance(
      convertMoney(amount, payCurrency, billCurrency, usdRate),
      roundMoney(purchase.balance_due),
      payCurrency === billCurrency
        ? 0
        : convertMoney(0.01, payCurrency, billCurrency, usdRate)
    );
    const newPaid = sumMoney([purchase.amount_paid, applied]);
    const newBalance = Math.max(0, sumMoney([purchase.total_cost, -newPaid]));
    await dbTx.execute(
      `INSERT INTO purchase_payments (id, purchase_id, amount, applied_amount, currency_code, exchange_rate, method, payment_date, reference, notes, operator_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        paymentId,
        input.purchaseId,
        amount,
        applied,
        payCurrency,
        afnPerUnit(payCurrency, usdRate),
        input.method ?? "cash",
        input.paymentDate,
        input.reference ?? null,
        input.notes ?? null,
        operatorId,
        now,
      ]
    );
    await dbTx.execute(
      "UPDATE purchases SET amount_paid = $1, balance_due = $2 WHERE id = $3",
      [newPaid, newBalance, input.purchaseId]
    );
    await appendAuditLog(dbTx, {
      action: "purchase.payment",
      actorUserId: operatorId,
      entity: "purchase",
      entityId: input.purchaseId,
      payload: JSON.stringify({
        amount,
        applied,
        currency: payCurrency,
        usdRate,
      }),
    });
  });
  return { id: paymentId };
}

export async function listPurchasePayments(purchaseId: string) {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT id, amount, currency_code, method, payment_date, reference, notes, created_at FROM purchase_payments WHERE purchase_id = $1 ORDER BY payment_date DESC",
    [purchaseId]
  );
  return z
    .array(
      z.object({
        amount: z.coerce.number(),
        created_at: z.string(),
        currency_code: z.string(),
        id: z.string(),
        method: z.string(),
        notes: z.string().nullable(),
        payment_date: z.string(),
        reference: z.string().nullable(),
      })
    )
    .parse(raw);
}
