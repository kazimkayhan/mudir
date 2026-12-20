import { describe, expect, test as it } from "vitest";
import { getSaleAmounts, saleDisplayStatusKey } from "@/lib/sale-display";

describe("getSaleAmounts", () => {
  it("computes applied amount and unpaid status", () => {
    const result = getSaleAmounts({
      change_amount: 0,
      paid_amount: 0,
      returned_at: null,
      total_amount: 100,
    });
    expect(result.appliedAmount).toBe(0);
    expect(result.balanceDue).toBe(100);
    expect(result.displayStatus).toBe("unpaid");
  });

  it("handles legacy gross paid rows with change", () => {
    const result = getSaleAmounts({
      change_amount: 20,
      paid_amount: 120,
      returned_at: null,
      total_amount: 100,
    });
    expect(result.appliedAmount).toBe(100);
    expect(result.balanceDue).toBe(0);
    expect(result.displayStatus).toBe("paid");
  });

  it("maps display status to translation keys", () => {
    expect(saleDisplayStatusKey("unpaid")).toBe("sales.status.unpaid");
    expect(saleDisplayStatusKey("returned")).toBe("pos.returned");
  });
});
