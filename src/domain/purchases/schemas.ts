import { z } from "zod";
import {
  currencySchema,
  lineAmount,
  sumMoney,
  usdRateSchema,
} from "@/domain/money/currency";

export const purchaseLineSchema = z.object({
  expiryDate: z.string().optional(),
  lotNumber: z.string().optional(),
  productId: z.string().min(1, "validation.productRequired"),
  quantity: z.number().int().positive(),
  serialNumbers: z.array(z.string()).optional(),
  /** In the purchase currency. */
  unitCost: z.number().nonnegative(),
});

export const recordPurchaseSchema = z.object({
  /** Cash handed to the supplier when the goods arrived; the rest is owed. */
  amountPaidNow: z.number().nonnegative().optional(),
  cashierId: z.string().min(1).optional(),
  /** Currency of the supplier's bill; the debt stays in it. */
  currency: currencySchema.default("AFN"),
  importShipmentId: z.string().min(1).optional(),
  lines: z.array(purchaseLineSchema).min(1),
  notes: z.string().optional(),
  reference: z.string().optional(),
  supplierId: z.string().min(1).optional(),
  /** Afghani per dollar for this purchase; required when dollars are involved. */
  usdRate: usdRateSchema.nullable().optional(),
});

export type RecordPurchaseInput = z.infer<typeof recordPurchaseSchema>;

export function purchaseLinesTotalCost(
  lines: { quantity: number; unitCost: number }[]
): number {
  return sumMoney(lines.map((l) => lineAmount(l.quantity, l.unitCost)));
}
