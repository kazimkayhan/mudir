import { describe, expect, it } from "vitest";
import { inventoryReportCsv, salesCsvWithBom } from "@/bridge/reports";

describe("salesCsvWithBom", () => {
  it("prefixes UTF-8 BOM for Excel", () => {
    const csv = salesCsvWithBom([
      { day: "2026-05-01", total: 100 },
      { day: "2026-05-02", total: 50 },
    ]);
    expect(csv.startsWith("\uFEFFday,total")).toBe(true);
    expect(csv).toContain("2026-05-01,100");
  });
});

describe("inventoryReportCsv", () => {
  it("writes a BOM, the headers and quotes cells with commas", () => {
    const csv = inventoryReportCsv(
      [
        {
          barcode: "123",
          condition: "new",
          costPrice: 10,
          createdAt: "2026-01-01T00:00:00.000Z",
          currency: "AFN",
          daysOfCover: null,
          daysWithoutSale: 19,
          id: "p1",
          lastSoldAt: "2026-12-01T08:00:00.000Z",
          name: 'Tea, "green"',
          onHandQty: 4,
          salePrice: 15,
          sku: null,
          soldInWindow: 0,
          status: "ok",
          stockCostValue: 40,
          stockSaleValue: 60,
        },
      ],
      ["name", "qty"],
      () => "کافی"
    );
    expect(csv.startsWith("\uFEFFname,qty\n")).toBe(true);
    expect(csv).toContain(
      '"Tea, ""green""",,123,4,AFN,10,15,40,60,0,2026-12-01,کافی'
    );
  });
});
