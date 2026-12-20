import { z } from "zod";
import {
  cloneMutableSaleStore,
  restoreMutableSaleStore,
} from "@/domain/sales/mutable-store-utils";
import {
  computeSaleAmounts,
  derivePaymentStatus,
  reconcileAppliedAmount,
} from "@/domain/sales/payment-status";
import type {
  AuditLogRecord,
  MutableSaleStore,
  SaleLineRecord,
  StockMovementRecord,
} from "@/domain/types";
import { encodeLocalizedError } from "@/lib/localized-error";

export const updateSaleItemSchema = z.object({
  id: z.string().optional(),
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
});

export const updateSaleSchema = z.object({
  customerId: z.string().min(1).optional().nullable(),
  discountAmount: z.number().nonnegative(),
  items: z.array(updateSaleItemSchema).min(1),
  saleId: z.string().min(1),
  taxAmount: z.number().nonnegative(),
});

export type UpdateSaleInput = z.infer<typeof updateSaleSchema>;

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function qtyByProduct(lines: SaleLineRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const line of lines) {
    map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
  }
  return map;
}

/**
 * ویرایش فروش: اقلام، تخفیف، مالیات و مشتری — با تنظیم موجودی و محاسبهٔ مجدد باقی‌مانده.
 */
export function updateSaleAtomic(
  store: MutableSaleStore,
  raw: UpdateSaleInput,
  actorUserId: string
):
  | { ok: true; balanceDue: number; paymentStatus: "paid" | "partial" }
  | { ok: false; error: string } {
  const parsed = updateSaleSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.message, ok: false };
  }
  const input = parsed.data;

  const sale = store.sales.find((entry) => entry.id === input.saleId);
  if (!sale) {
    return { error: "validation.saleNotFound", ok: false };
  }
  if (sale.returnedAt) {
    return { error: "validation.saleAlreadyReturned", ok: false };
  }

  const oldLines = store.saleItems.get(sale.id);
  if (!oldLines?.length) {
    return { error: "validation.internalError", ok: false };
  }

  const backup = cloneMutableSaleStore(store);
  const createdAt = nowIso();
  const oldQty = qtyByProduct(oldLines);
  const newLines: SaleLineRecord[] = input.items.map((line) => ({
    productId: line.productId,
    quantity: line.quantity,
    saleId: sale.id,
    unitPrice: line.unitPrice,
  }));
  const newQty = qtyByProduct(newLines);
  const productIds = new Set([...oldQty.keys(), ...newQty.keys()]);

  for (const productId of productIds) {
    const before = oldQty.get(productId) ?? 0;
    const after = newQty.get(productId) ?? 0;
    const delta = before - after;
    if (delta === 0) {
      continue;
    }

    const product = store.products.get(productId);
    if (!product) {
      restoreMutableSaleStore(store, backup);
      return { error: "validation.productNotFound", ok: false };
    }

    if (delta < 0 && product.onHandQty < -delta) {
      restoreMutableSaleStore(store, backup);
      return {
        error: encodeLocalizedError("validation.insufficientStockDetail", {
          have: product.onHandQty,
          need: -delta,
          product: product.name,
        }),
        ok: false,
      };
    }

    product.onHandQty += delta;
    const movement: StockMovementRecord = {
      createdAt,
      id: newId("mov"),
      productId,
      quantityDelta: delta,
      refId: `edit:${sale.id}`,
      type: "adjustment",
    };
    store.stockMovements.push(movement);
  }

  const subtotal = newLines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0
  );
  // Decide how much was paid against the total the row was saved with. Judged
  // against the edited (lower) total, the change given would be subtracted a
  // second time and leave a phantom balance.
  const alreadyApplied = reconcileAppliedAmount({
    change_amount: sale.changeAmount,
    paid_amount: sale.paidAmount,
    total_amount: sale.totalAmount,
  });
  const amounts = computeSaleAmounts({
    changeAmount: 0,
    discountAmount: input.discountAmount,
    paidAmount: alreadyApplied,
    subtotal,
    taxAmount: input.taxAmount,
  });

  if (amounts.balanceDue > 0 && !input.customerId) {
    restoreMutableSaleStore(store, backup);
    return { error: "validation.customerRequiredForPartial", ok: false };
  }

  sale.customerId = input.customerId ?? undefined;
  sale.discountAmount = input.discountAmount;
  sale.subtotal = subtotal;
  sale.taxAmount = input.taxAmount;
  sale.totalAmount = amounts.totalAmount;

  store.saleItems.set(sale.id, newLines);

  const audit: AuditLogRecord = {
    action: "sale.updated",
    actorUserId,
    createdAt,
    entity: "sale",
    entityId: sale.id,
    id: newId("aud"),
    payload: JSON.stringify({
      balanceDue: amounts.balanceDue,
      lines: newLines.length,
      total: amounts.totalAmount,
    }),
  };
  store.auditLogs.push(audit);

  return {
    balanceDue: amounts.balanceDue,
    ok: true,
    paymentStatus: derivePaymentStatus(amounts.balanceDue),
  };
}
