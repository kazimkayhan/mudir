import { describe, expect, it } from "vitest";
import {
  enrichSaleErrorWithCartNames,
  productDisplayLabel,
} from "@/lib/sale-error-display";

describe("sale-error-display", () => {
  it("uses product name for display", () => {
    expect(productDisplayLabel({ name: "Widget" })).toBe("Widget");
  });

  it("replaces product id in localized errors with cart line name", () => {
    const message = JSON.stringify({
      key: "validation.insufficientStockDetail",
      params: { have: 1, need: 3, product: "prod-uuid-123" },
    });
    expect(
      enrichSaleErrorWithCartNames(message, [
        { name: "Blue Cable", productId: "prod-uuid-123" },
      ])
    ).toContain("Blue Cable");
    expect(
      enrichSaleErrorWithCartNames(message, [
        { name: "Blue Cable", productId: "prod-uuid-123" },
      ])
    ).not.toContain("prod-uuid-123");
  });
});
