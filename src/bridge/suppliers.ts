import { isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { requireOperatorId } from "@/bridge/users";
import type { SupplierWriteInput } from "@/domain/finance/schemas";
import { supplierWriteSchema } from "@/domain/finance/schemas";
import { loadAppDatabase } from "@/lib/app-db";
import { appendAuditLog } from "@/lib/audit-log";
import { runInTransaction } from "@/lib/run-in-transaction";

const supplierRowSchema = z.object({
  address: z.string().nullable(),
  country: z.string().nullable(),
  created_at: z.string(),
  currency: z.string().nullable(),
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
});

export type SupplierRow = z.infer<typeof supplierRowSchema>;

const SUPPLIER_SELECT =
  "SELECT id, name, phone, country, currency, address, created_at FROM suppliers";

const blankToNull = (value: string | undefined): string | null =>
  value?.trim() || null;

function normalizeSupplierInput(input: SupplierWriteInput) {
  return {
    address: blankToNull(input.address),
    country: blankToNull(input.country),
    currency: input.currency ?? null,
    name: input.name.trim(),
    phone: blankToNull(input.phone),
  };
}

export async function listSuppliers(): Promise<SupplierRow[]> {
  if (!isTauri()) {
    return [];
  }
  const db = await loadAppDatabase();
  const raw = await db.select<unknown>(
    `${SUPPLIER_SELECT} ORDER BY name COLLATE NOCASE`
  );
  return z.array(supplierRowSchema).parse(raw);
}

export async function insertSupplier(raw: unknown): Promise<{ id: string }> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = supplierWriteSchema.parse(raw);
  const values = normalizeSupplierInput(input);
  const operatorId = await requireOperatorId();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await runInTransaction(async (db) => {
    await db.execute(
      `INSERT INTO suppliers (
        id, name, phone, country, currency, address, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        values.name,
        values.phone,
        values.country,
        values.currency ?? "AFN",
        values.address,
        now,
      ]
    );
    await appendAuditLog(db, {
      action: "supplier.created",
      actorUserId: operatorId,
      entity: "supplier",
      entityId: id,
      payload: JSON.stringify({ name: values.name }),
    });
  });
  return { id };
}

export async function updateSupplier(
  raw: SupplierWriteInput & { id: string }
): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const input = supplierWriteSchema.parse(raw);
  const values = normalizeSupplierInput(input);
  const operatorId = await requireOperatorId();
  // A field left out of the input keeps its saved value (the quick edit on
  // the purchases page only sends name and phone); "" clears it.
  await runInTransaction(async (db) => {
    await db.execute(
      `UPDATE suppliers SET
        name = $1,
        phone = CASE WHEN $2 THEN $3 ELSE phone END,
        country = CASE WHEN $4 THEN $5 ELSE country END,
        address = CASE WHEN $6 THEN $7 ELSE address END,
        currency = COALESCE($8, currency)
      WHERE id = $9`,
      [
        values.name,
        input.phone === undefined ? 0 : 1,
        values.phone,
        input.country === undefined ? 0 : 1,
        values.country,
        input.address === undefined ? 0 : 1,
        values.address,
        values.currency,
        raw.id,
      ]
    );
    await appendAuditLog(db, {
      action: "supplier.updated",
      actorUserId: operatorId,
      entity: "supplier",
      entityId: raw.id,
    });
  });
}

export async function deleteSupplier(id: string): Promise<void> {
  if (!isTauri()) {
    throw new Error("common.db.tauriOnly");
  }
  const operatorId = await requireOperatorId();
  await runInTransaction(async (db) => {
    const purchaseRefs = await db.select<unknown>(
      "SELECT 1 FROM purchases WHERE supplier_id = $1 LIMIT 1",
      [id]
    );
    const shipmentRefs = await db.select<unknown>(
      "SELECT 1 FROM import_shipments WHERE supplier_id = $1 LIMIT 1",
      [id]
    );
    if (
      (Array.isArray(purchaseRefs) && purchaseRefs.length > 0) ||
      (Array.isArray(shipmentRefs) && shipmentRefs.length > 0)
    ) {
      throw new Error("validation.supplierHasPurchases");
    }
    await db.execute("DELETE FROM suppliers WHERE id = $1", [id]);
    await appendAuditLog(db, {
      action: "supplier.deleted",
      actorUserId: operatorId,
      entity: "supplier",
      entityId: id,
    });
  });
}
