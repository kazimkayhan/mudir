import { describe, expect, test as it } from "vitest";
import {
  normalizeSku,
  productUpdateSchema,
  productWriteSchema,
} from "@/domain/products/schemas";

describe("productWriteSchema", () => {
  it("accepts valid draft", () => {
    const r = productWriteSchema.parse({
      condition: "used",
      cost_price: 5,
      name: "  Item  ",
      opening_qty: 5,
      sale_price: 10,
    });
    expect(r.name).toBe("Item");
    expect(r.condition).toBe("used");
    expect(r.opening_qty).toBe(5);
  });

  it("rejects empty name", () => {
    expect(() =>
      productWriteSchema.parse({
        condition: "new",
        cost_price: 0,
        name: "   ",
        sale_price: 0,
      })
    ).toThrow();
  });
});

describe("productUpdateSchema", () => {
  it("requires id", () => {
    const r = productUpdateSchema.parse({
      condition: "new",
      cost_price: 1,
      id: "p1",
      name: "A",
      sale_price: 1,
    });
    expect(r.id).toBe("p1");
  });
});

describe("normalizeSku", () => {
  it("returns null for blank", () => {
    expect(normalizeSku("  ")).toBeNull();
  });
});
