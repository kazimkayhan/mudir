import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import type { CurrencyCode, MoneyByCurrency } from "@/domain/money/currency";
import {
  addMoneyByCurrency,
  afnPerUnit,
  convertMoney,
  emptyMoneyByCurrency,
  needsUsdRate,
  parseCurrency,
  RATE_REQUIRED_ERROR,
  usdRateSchema,
} from "@/domain/money/currency";
import { applyToBalance } from "@/domain/payments/apply-to-balance";
import {
  derivePaymentStatus,
  reconcileAppliedAmount,
  resolveSalePaymentState,
} from "@/domain/sales/payment-status";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { roundMoney } from "@/lib/format";
import { runInTransaction } from "@/lib/run-in-transaction";

const openSaleRowSchema = z.object({
  change_amount: z.coerce.number().default(0),
  created_at: z.string(),
  currency_code: z.string(),
  id: z.string(),
  paid_amount: z.coerce.number(),
  payment_status: z.string(),
  returned_at: z.string().nullable(),
  total_amount: z.coerce.number(),
});

const salePaymentTargetSchema = z.object({
  change_amount: z.coerce.number().default(0),
  currency_code: z.string(),
  id: z.string(),
  paid_amount: z.coerce.number(),
  returned_at: z.string().nullable(),
  total_amount: z.coerce.number(),
});

/** What customers owe you, per currency: a dollar debt stays in dollars. */
export async function getTotalArOutstanding(): Promise<MoneyByCurrency> {
  let totals = emptyMoneyByCurrency();
  if (!isTauri()) {
    return totals;
  }
  const openSales = await listAllOpenSales();
  for (const sale of openSales) {
    totals = addMoneyByCurrency(
      totals,
      parseCurrency(sale.currency_code),
      resolveSalePaymentState(sale).balanceDue
    );
  }
  return totals;
}

async function listAllOpenSales(): Promise<
  z.infer<typeof openSaleRowSchema>[]
> {
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT id, total_amount, paid_amount, change_amount, payment_status, currency_code, created_at, returned_at
     FROM sales
     WHERE returned_at IS NULL`
  );
  const rows = z.array(openSaleRowSchema).parse(raw);
  return rows.filter((sale) => resolveSalePaymentState(sale).balanceDue > 0);
}

export async function recordSalePayment(input: {
  amount: number;
  /** Currency the customer pays in; defaults to the sale currency. */
  currency?: CurrencyCode;
  method?: string;
  notes?: string;
  paymentDate: string;
  reference?: string;
  saleId: string;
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

  // Read and check the balance inside the write transaction (BEGIN IMMEDIATE),
  // so a double-click cannot record two payments against the same balance.
  await runInTransaction(async (dbTx) => {
    const saleRaw = await dbTx.select<unknown>(
      `SELECT id, total_amount, balance_due, paid_amount, change_amount, currency_code, returned_at
       FROM sales WHERE id = $1`,
      [input.saleId]
    );
    const [sale] = z.array(salePaymentTargetSchema).parse(saleRaw);
    if (!sale) {
      throw new Error("validation.saleNotFound");
    }
    if (sale.returned_at) {
      throw new Error("validation.saleReturned");
    }

    const saleCurrency = parseCurrency(sale.currency_code);
    const payCurrency = input.currency ?? saleCurrency;
    if (needsUsdRate([saleCurrency, payCurrency]) && usdRate === null) {
      throw new Error(RATE_REQUIRED_ERROR);
    }
    const currentApplied = reconcileAppliedAmount(sale);
    const currentBalance = roundMoney(
      Math.max(0, sale.total_amount - currentApplied)
    );
    const applied = applyToBalance(
      convertMoney(input.amount, payCurrency, saleCurrency, usdRate),
      currentBalance,
      payCurrency === saleCurrency
        ? 0
        : convertMoney(0.01, payCurrency, saleCurrency, usdRate)
    );

    const newApplied = roundMoney(currentApplied + applied);
    const newBalance = roundMoney(Math.max(0, sale.total_amount - newApplied));
    const status = derivePaymentStatus(newBalance);

    await dbTx.execute(
      `INSERT INTO payments (id, sale_id, amount, method, currency_code, exchange_rate, applied_amount, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        paymentId,
        input.saleId,
        input.amount,
        input.method ?? "cash",
        payCurrency,
        afnPerUnit(payCurrency, usdRate),
        applied,
        input.paymentDate,
      ]
    );
    await dbTx.execute(
      "UPDATE sales SET balance_due = $1, payment_status = $2, paid_amount = $3 WHERE id = $4",
      [newBalance, status, newApplied, input.saleId]
    );
    await appendAuditLog(dbTx, {
      action: "sale.payment",
      actorUserId: operatorId,
      entity: "sale",
      entityId: input.saleId,
      payload: JSON.stringify({
        amount: input.amount,
        applied,
        currency: payCurrency,
        usdRate,
      }),
    });
  });
  return { id: paymentId };
}

export async function listSalePayments(saleId: string) {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT id, amount, method, currency_code, created_at FROM payments WHERE sale_id = $1 ORDER BY created_at DESC",
    [saleId]
  );
  return z
    .array(
      z.object({
        amount: z.coerce.number(),
        created_at: z.string(),
        currency_code: z.string(),
        id: z.string(),
        method: z.string(),
      })
    )
    .parse(raw);
}

export async function fetchCustomerStatement(customerId: string): Promise<{
  openSales: Awaited<ReturnType<typeof listOpenSalesForCustomer>>;
  payments: {
    amount: number;
    created_at: string;
    currency_code: string;
    sale_id: string;
  }[];
}> {
  if (!isTauri()) {
    return { openSales: [], payments: [] };
  }
  const db = await loadAppDatabase();
  const openSales = await listOpenSalesForCustomer(customerId);
  const payRaw = await db.select<unknown>(
    `SELECT p.amount, p.currency_code, p.created_at, p.sale_id
     FROM payments p
     INNER JOIN sales s ON s.id = p.sale_id
     WHERE s.customer_id = $1
     ORDER BY p.created_at DESC
     LIMIT 50`,
    [customerId]
  );
  const payments = z
    .array(
      z.object({
        amount: z.coerce.number(),
        created_at: z.string(),
        currency_code: z.string(),
        sale_id: z.string(),
      })
    )
    .parse(payRaw);
  return { openSales, payments };
}

export async function listOpenSalesForCustomer(customerId: string) {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT id, total_amount, paid_amount, change_amount, payment_status, currency_code, created_at, returned_at
     FROM sales
     WHERE customer_id = $1 AND returned_at IS NULL
     ORDER BY created_at ASC`,
    [customerId]
  );
  const rows = z.array(openSaleRowSchema).parse(raw);
  return rows
    .map((sale) => {
      const { balanceDue, paymentStatus } = resolveSalePaymentState(sale);
      return {
        balance_due: balanceDue,
        created_at: sale.created_at,
        currency_code: sale.currency_code,
        id: sale.id,
        payment_status: paymentStatus,
        total_amount: sale.total_amount,
      };
    })
    .filter((sale) => sale.balance_due > 0);
}
