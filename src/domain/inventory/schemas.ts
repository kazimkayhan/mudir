import { z } from "zod";

export const stockMovementTypeSchema = z.enum([
  "sale",
  "return",
  "adjustment",
  "purchase",
  "opening",
]);

/** A shelf count: the quantity actually found, not a +/- difference. */
export const stockCountSchema = z.object({
  counted_qty: z.number().int().min(0, "validation.qtyMinZero"),
  product_id: z.string().min(1, "validation.productRequired"),
});

export type StockCountInput = z.infer<typeof stockCountSchema>;
