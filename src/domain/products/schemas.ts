import { z } from "zod";
import { currencySchema } from "@/domain/money/currency";

export const PRODUCT_CONDITIONS = ["new", "used"] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];

export const productWriteSchema = z.object({
  condition: z.enum(PRODUCT_CONDITIONS),
  cost_price: z.number().min(0, "validation.amountPositive"),
  /** Currency of sale_price and cost_price. */
  currency: currencySchema.default("AFN"),
  description: z.string().max(5000).optional(),
  name: z.string().trim().min(1, "validation.nameRequired").max(200),
  opening_qty: z.number().int().min(0, "validation.qtyMinZero").optional(),
  sale_price: z.number().min(0, "validation.amountPositive"),
});

export type ProductWriteFormInput = z.input<typeof productWriteSchema>;
export type ProductWriteInput = z.output<typeof productWriteSchema>;

export const productImportItemSchema = productWriteSchema;

export type ProductImportItemInput = z.infer<typeof productImportItemSchema>;

export const productUpdateSchema = productWriteSchema.extend({
  id: z.string().min(1),
});

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
