import { describe, expect, it } from "vitest";
import { bucketArAging } from "@/domain/reports/ar-aging";

describe("bucketArAging", () => {
  const now = new Date("2026-06-16T12:00:00.000Z");

  it("buckets by age", () => {
    const result = bucketArAging(
      [
        { balanceDue: 100, createdAt: "2026-06-10T00:00:00.000Z" },
        { balanceDue: 50, createdAt: "2026-05-01T00:00:00.000Z" },
        { balanceDue: 25, createdAt: "2026-01-01T00:00:00.000Z" },
      ],
      now
    );
    expect(result.current).toBe(100);
    expect(result.days31to60).toBe(50);
    expect(result.over90).toBe(25);
    expect(result.total).toBe(175);
  });
});
