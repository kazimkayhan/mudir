import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";

const customerRowSchema = z.object({
  address: z.string().nullable(),
  business_name: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  created_at: z.string(),
  customer_type: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  id: z.string(),
  license_number: z.string().nullable().optional(),
  name: z.string(),
  note: z.string().nullable(),
  phone: z.string().nullable(),
});

export type CustomerRow = z.infer<typeof customerRowSchema>;

export interface CustomerWriteInput {
  address?: string;
  businessName?: string;
  city?: string;
  customerType?: string;
  email?: string;
  licenseNumber?: string;
  name: string;
  note?: string;
  phone?: string;
}

const CUSTOMER_SELECT =
  "SELECT id, name, phone, address, note, created_at, business_name, customer_type, license_number, city, email FROM customers";

export async function listCustomers(limit = 500): Promise<CustomerRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `${CUSTOMER_SELECT} WHERE is_active = 1 ORDER BY name COLLATE NOCASE LIMIT $1`,
    [limit]
  );
  return z.array(customerRowSchema).parse(raw);
}

export async function insertCustomer(
  raw: CustomerWriteInput
): Promise<{ id: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const name = raw.name.trim();
  if (!name) {
    throw new Error("validation.nameRequired");
  }
  const operatorId = await requireOperatorId();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await runInTransaction(async (db) => {
    await db.execute(
      `INSERT INTO customers (
        id, name, phone, address, note, created_at, business_name, customer_type,
        license_number, city, email, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)`,
      [
        id,
        name,
        raw.phone?.trim() || null,
        raw.address?.trim() || null,
        raw.note?.trim() || null,
        now,
        raw.businessName?.trim() || null,
        raw.customerType?.trim() || "clinic",
        raw.licenseNumber?.trim() || null,
        raw.city?.trim() || null,
        raw.email?.trim() || null,
      ]
    );
    await appendAuditLog(db, {
      action: "customer.created",
      actorUserId: operatorId,
      entity: "customer",
      entityId: id,
      payload: JSON.stringify({ name }),
    });
  });
  return { id };
}

export async function updateCustomer(
  raw: CustomerWriteInput & { id: string }
): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const operatorId = await requireOperatorId();
  await runInTransaction(async (db) => {
    await db.execute(
      `UPDATE customers SET
        name = $1, phone = $2, address = $3, note = $4, business_name = $5,
        customer_type = $6, license_number = $7, city = $8, email = $9
      WHERE id = $10`,
      [
        raw.name.trim(),
        raw.phone?.trim() || null,
        raw.address?.trim() || null,
        raw.note?.trim() || null,
        raw.businessName?.trim() || null,
        raw.customerType?.trim() || null,
        raw.licenseNumber?.trim() || null,
        raw.city?.trim() || null,
        raw.email?.trim() || null,
        raw.id,
      ]
    );
    await appendAuditLog(db, {
      action: "customer.updated",
      actorUserId: operatorId,
      entity: "customer",
      entityId: raw.id,
    });
  });
}

export async function listSalesForCustomer(
  customerId: string,
  limit = 50
): Promise<
  {
    balance_due: number;
    change_amount: number;
    channel: string;
    created_at: string;
    currency_code: string;
    id: string;
    paid_amount: number;
    payment_status: string;
    total_amount: number;
  }[]
> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `SELECT id, total_amount, paid_amount, change_amount, balance_due, payment_status, currency_code, channel, created_at
     FROM sales WHERE customer_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [customerId, limit]
  );
  return z
    .array(
      z.object({
        balance_due: z.coerce.number(),
        change_amount: z.coerce.number().default(0),
        channel: z.string(),
        created_at: z.string(),
        currency_code: z.string(),
        id: z.string(),
        paid_amount: z.coerce.number(),
        payment_status: z.string(),
        total_amount: z.coerce.number(),
      })
    )
    .parse(raw);
}

export async function listOrdersForCustomer(
  customerId: string,
  limit = 50
): Promise<
  {
    created_at: string;
    currency_code: string;
    id: string;
    status: string;
    total_amount: number;
  }[]
> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    "SELECT id, status, total_amount, currency_code, created_at FROM online_orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT $2",
    [customerId, limit]
  );
  return z
    .array(
      z.object({
        created_at: z.string(),
        currency_code: z.string(),
        id: z.string(),
        status: z.string(),
        total_amount: z.coerce.number(),
      })
    )
    .parse(raw);
}
