import { describe, expect, test as it } from "vitest";
import {
  cashSessionCloseSchema,
  cashSessionOpenSchema,
  expenseWriteSchema,
} from "@/domain/finance/schemas";

describe("expenseWriteSchema", () => {
  it("parses valid expense", () => {
    const v = expenseWriteSchema.parse({
      amount: 99.5,
      category: "rent",
      note: "April",
    });
    expect(v.amount).toBe(99.5);
  });
});

describe("cashSessionOpenSchema", () => {
  it("allows zero opening", () => {
    expect(
      cashSessionOpenSchema.parse({ openingBalance: 0 }).openingBalance
    ).toBe(0);
  });
});

describe("cashSessionCloseSchema", () => {
  it("requires session id", () => {
    const r = cashSessionCloseSchema.safeParse({ closingBalance: 100 });
    expect(r.success).toBe(false);
  });
});
