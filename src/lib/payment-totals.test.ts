import { describe, expect, it } from "vitest";
import { sumPayments } from "@/lib/payment-totals";

describe("sumPayments", () => {
  it("sums payment amounts", () => {
    expect(
      sumPayments([
        { amount: 100, method: "cash" },
        { amount: 50, method: "cash" },
      ])
    ).toBe(150);
  });
});
