export interface CartQtyLine {
  key: string;
  productId: string;
  qty: number;
}

export function sumCartQtyForProduct(
  cart: CartQtyLine[],
  productId: string,
  excludeLineKey?: string
): number {
  let total = 0;
  for (const line of cart) {
    if (line.productId !== productId) {
      continue;
    }
    if (excludeLineKey && line.key === excludeLineKey) {
      continue;
    }
    total += line.qty;
  }
  return total;
}

/** Units still available to add for a product given current cart lines. */
export function availableSaleQty(
  onHandQty: number,
  cart: CartQtyLine[],
  productId: string,
  excludeLineKey?: string
): number {
  return Math.max(
    0,
    onHandQty - sumCartQtyForProduct(cart, productId, excludeLineKey)
  );
}

export function exceedsAvailableStock(
  requestedQty: number,
  onHandQty: number,
  cart: CartQtyLine[],
  productId: string,
  excludeLineKey?: string
): boolean {
  return (
    requestedQty > availableSaleQty(onHandQty, cart, productId, excludeLineKey)
  );
}
