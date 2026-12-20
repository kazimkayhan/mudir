import { describe, expect, test as it } from "vitest";
import type { ProductSearchable } from "@/domain/products/search";
import {
  findProductsByQuery,
  productMatchesQuery,
  rankProductMatches,
  resolveProductFromQuery,
} from "@/domain/products/search";

const products: ProductSearchable[] = [
  {
    barcode: "8600123456789",
    description: "Deep cycle battery",
    id: "prod-1",
    model_number: "200AH-KAN",
    name: "BATTERY 200AH KAN",
    sku: "BAT-200",
  },
  {
    barcode: null,
    description: "CCTV cable",
    hs_code: "8544.42",
    id: "prod-2",
    name: "Cable Camera",
    sku: "CAM-196",
  },
  {
    barcode: null,
    description: "CCTV cable",
    id: "prod-3",
    name: "Cable Extension",
    sku: "CBL-EXT",
  },
];

describe("product search", () => {
  it("matches name, sku, barcode, description, and other fields", () => {
    expect(productMatchesQuery(products[0], "battery")).toBe(true);
    expect(productMatchesQuery(products[0], "BAT-200")).toBe(true);
    expect(productMatchesQuery(products[0], "8600123456789")).toBe(true);
    expect(productMatchesQuery(products[0], "200AH-KAN")).toBe(true);
    expect(productMatchesQuery(products[1], "8544.42")).toBe(true);
    expect(productMatchesQuery(products[1], "cctv")).toBe(true);
  });

  it("matches every query token across product fields", () => {
    expect(productMatchesQuery(products[0], "battery kan")).toBe(true);
    expect(productMatchesQuery(products[0], "battery xyz")).toBe(false);
  });

  it("finds products by partial query", () => {
    expect(findProductsByQuery(products, "camera")).toHaveLength(1);
    expect(findProductsByQuery(products, "battery")[0]?.id).toBe("prod-1");
  });

  it("resolves exact sku or barcode first", () => {
    expect(resolveProductFromQuery(products, "CAM-196")?.id).toBe("prod-2");
    expect(resolveProductFromQuery(products, "8600123456789")?.id).toBe(
      "prod-1"
    );
  });

  it("returns the best ranked match when several products match", () => {
    expect(
      rankProductMatches(products, "cable").map((product) => product.id)
    ).toEqual(["prod-2", "prod-3"]);
    expect(resolveProductFromQuery(products, "cable")?.id).toBe("prod-2");
  });

  it("does not match unrelated products by shared numeric prices", () => {
    const pricedProducts: (ProductSearchable & { sale_price: number })[] = [
      { id: "a", name: "Alpha Panel", sale_price: 12_500, sku: "A-1" },
      { id: "b", name: "Beta Lamp", sale_price: 12_500, sku: "B-1" },
    ];

    expect(findProductsByQuery(pricedProducts, "12500")).toHaveLength(0);
  });
});
