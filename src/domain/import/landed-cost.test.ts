import { describe, expect, it } from "vitest";
import {
  allocateLandedCostByValue,
  applyLandedCostsToLines,
  landedUnitCost,
} from "@/domain/import/landed-cost";

describe("landed-cost", () => {
  it("allocates by line value", () => {
    const allocated = allocateLandedCostByValue(
      [
        { quantity: 2, unitCost: 100 },
        { quantity: 1, unitCost: 100 },
      ],
      300
    );
    expect(allocated[0]).toBeCloseTo(200);
    expect(allocated[1]).toBeCloseTo(100);
  });

  it("applies overhead to unit costs", () => {
    const unitCosts = applyLandedCostsToLines(
      [
        { quantity: 10, unitCost: 5 },
        { quantity: 5, unitCost: 10 },
      ],
      50
    );
    expect(unitCosts[0]).toBeCloseTo(7.5);
    expect(unitCosts[1]).toBeCloseTo(15);
  });

  it("returns base unit cost when quantity is zero", () => {
    expect(landedUnitCost(5, 0, 100)).toBe(5);
  });
});
