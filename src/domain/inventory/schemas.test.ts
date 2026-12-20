import { describe, expect, test as it } from "vitest";
import { stockCountSchema } from "./schemas";

describe("stockCountSchema", () => {
  it("accepts a counted quantity of zero (shelf is empty)", () => {
    expect(
      stockCountSchema.parse({ counted_qty: 0, product_id: "p1" }).counted_qty
    ).toBe(0);
  });

  it("rejects negative or fractional counts", () => {
    expect(
      stockCountSchema.safeParse({ counted_qty: -1, product_id: "p1" }).success
    ).toBe(false);
    expect(
      stockCountSchema.safeParse({ counted_qty: 1.5, product_id: "p1" }).success
    ).toBe(false);
  });

  it("requires a product", () => {
    expect(
      stockCountSchema.safeParse({ counted_qty: 3, product_id: "" }).success
    ).toBe(false);
  });
});
