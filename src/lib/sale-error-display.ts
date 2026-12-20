import type { CartLine } from "@/app/sales/types";
import type { ProductRow } from "@/bridge/products";
import {
  encodeLocalizedError,
  parseLocalizedError,
} from "@/lib/localized-error";

export function productDisplayLabel(product: Pick<ProductRow, "name">): string {
  return product.name;
}

/** Prefer human-readable cart names when an error still carries a product id. */
export function enrichSaleErrorWithCartNames(
  message: string,
  cart: Pick<CartLine, "name" | "productId">[]
): string {
  const parsed = parseLocalizedError(message);
  if (!parsed?.params) {
    return message;
  }
  const productParam = parsed.params.product;
  if (typeof productParam !== "string") {
    return message;
  }
  const line = cart.find((entry) => entry.productId === productParam);
  if (!line) {
    return message;
  }
  return encodeLocalizedError(parsed.key, {
    ...parsed.params,
    product: line.name,
  });
}
