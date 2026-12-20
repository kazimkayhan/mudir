import { describe, expect, test as it } from "vitest";
import {
  computeBalanceDue,
  computeSaleAmounts,
  deriveDisplayStatus,
  derivePaymentStatus,
  reconcileAppliedAmount,
  resolveSalePaymentState,
} from "@/domain/sales/payment-status";

describe("payment-status", () => {
  it("reconcileAppliedAmount handles legacy gross paid rows", () => {
    expect(
      reconcileAppliedAmount({
        change_amount: 50,
        paid_amount: 150,
        total_amount: 100,
      })
    ).toBe(100);
  });

  it("reconcileAppliedAmount uses paid_amount when it stores applied", () => {
    expect(
      reconcileAppliedAmount({
        change_amount: 50,
        paid_amount: 100,
        total_amount: 100,
      })
    ).toBe(100);
    expect(
      reconcileAppliedAmount({
        change_amount: 0,
        paid_amount: 400,
        total_amount: 1000,
      })
    ).toBe(400);
  });

  it("balance due from total and applied", () => {
    expect(computeBalanceDue(100, 60)).toBe(40);
    expect(computeBalanceDue(100, 120)).toBe(0);
  });

  it("derivePaymentStatus", () => {
    expect(derivePaymentStatus(0)).toBe("paid");
    expect(derivePaymentStatus(10)).toBe("partial");
  });

  it("deriveDisplayStatus distinguishes unpaid and partial", () => {
    expect(
      deriveDisplayStatus({
        appliedAmount: 0,
        balanceDue: 100,
        returned: false,
      })
    ).toBe("unpaid");
    expect(
      deriveDisplayStatus({
        appliedAmount: 40,
        balanceDue: 60,
        returned: false,
      })
    ).toBe("partial");
    expect(
      deriveDisplayStatus({
        appliedAmount: 100,
        balanceDue: 0,
        returned: false,
      })
    ).toBe("paid");
    expect(
      deriveDisplayStatus({
        appliedAmount: 0,
        balanceDue: 0,
        returned: true,
      })
    ).toBe("returned");
  });

  it("resolveSalePaymentState matches follow-up payment math", () => {
    const initial = resolveSalePaymentState({
      change_amount: 0,
      paid_amount: 400,
      total_amount: 1000,
    });
    expect(initial.balanceDue).toBe(600);
    expect(initial.displayStatus).toBe("partial");

    const afterPayment = resolveSalePaymentState({
      change_amount: 0,
      paid_amount: 700,
      total_amount: 1000,
    });
    expect(afterPayment.balanceDue).toBe(300);
    expect(afterPayment.paymentStatus).toBe("partial");
  });

  it("computeSaleAmounts recalculates totals", () => {
    const result = computeSaleAmounts({
      changeAmount: 0,
      discountAmount: 10,
      paidAmount: 40,
      subtotal: 100,
      taxAmount: 5,
    });
    expect(result.totalAmount).toBe(95);
    expect(result.appliedAmount).toBe(40);
    expect(result.balanceDue).toBe(55);
    expect(result.paymentStatus).toBe("partial");
  });
});
