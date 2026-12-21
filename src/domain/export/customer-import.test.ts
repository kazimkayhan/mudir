import { describe, expect, test as it } from "vitest";
import { parseCustomerImportCsv } from "@/domain/export/customer-import";

describe("parseCustomerImportCsv", () => {
  it("parses customers with name and phone", () => {
    const rows = parseCustomerImportCsv(
      "name,phone,address\nClinic A,0700123456,Kabul"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("Clinic A");
    expect(rows[0]?.phone).toBe("0700123456");
  });

  it("reads the province column", () => {
    const rows = parseCustomerImportCsv("name,province\nAhmad,بلخ");
    expect(rows[0]?.province).toBe("بلخ");
  });

  it("uses the old city column when a file has no province", () => {
    const rows = parseCustomerImportCsv("name,city\nAhmad,هرات");
    expect(rows[0]?.province).toBe("هرات");
  });

  it("requires name column", () => {
    expect(() => parseCustomerImportCsv("phone\n123")).toThrow(
      "data.import.customers.invalidCsv"
    );
  });
});
