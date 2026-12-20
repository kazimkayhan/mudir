import { describe, expect, it } from "vitest";
import {
  availableSaleQty,
  exceedsAvailableStock,
  sumCartQtyForProduct,
} from "@/domain/sales/cart-stock";

const cart = [
  { key: "a", productId: "p1", qty: 2 },
  { key: "b", productId: "p2", qty: 1 },
  { key: "c", productId: "p1", qty: 3 },
];

describe("cart-stock", () => {
  it("sums qty for a product across cart lines", () => {
    expect(sumCartQtyForProduct(cart, "p1")).toBe(5);
    expect(sumCartQtyForProduct(cart, "p2")).toBe(1);
    expect(sumCartQtyForProduct(cart, "p1", "a")).toBe(3);
  });

  it("computes remaining available qty", () => {
    expect(availableSaleQty(10, cart, "p1")).toBe(5);
    expect(availableSaleQty(10, cart, "p1", "c")).toBe(8);
    expect(availableSaleQty(3, cart, "p1")).toBe(0);
  });

  it("detects when requested qty exceeds stock", () => {
    expect(exceedsAvailableStock(6, 10, cart, "p1")).toBe(true);
    expect(exceedsAvailableStock(5, 10, cart, "p1")).toBe(false);
    expect(exceedsAvailableStock(4, 10, cart, "p1", "c")).toBe(false);
  });
});
