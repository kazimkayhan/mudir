import { z } from "zod";
import { currencySchema } from "@/domain/money/currency";

export const PRODUCT_CONDITIONS = ["new", "used"] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];

export const productWriteSchema = z.object({
  barcode: z.string().max(80).optional(),
  condition: z.enum(PRODUCT_CONDITIONS),
  cost_price: z.number().min(0, "validation.amountPositive"),
  /** Currency of sale_price and cost_price. */
  currency: currencySchema.default("AFN"),
  description: z.string().max(5000).optional(),
  name: z.string().trim().min(1, "validation.nameRequired").max(200),
  opening_qty: z.number().int().min(0, "validation.qtyMinZero").optional(),
  sale_price: z.number().min(0, "validation.amountPositive"),
  sku: z.string().max(80).optional(),
});

export type ProductWriteFormInput = z.input<typeof productWriteSchema>;
export type ProductWriteInput = z.output<typeof productWriteSchema>;

export const productImportItemSchema = productWriteSchema;

export type ProductImportItemInput = z.infer<typeof productImportItemSchema>;

export const productUpdateSchema = productWriteSchema.extend({
  id: z.string().min(1),
});

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export function normalizeSku(sku: string): string | null {
  const t = sku.trim();
  return t.length > 0 ? t : null;
}

export function normalizeBarcode(barcode?: string): string | null {
  if (!barcode) {
    return null;
  }
  const t = barcode.trim();
  return t.length > 0 ? t : null;
}
