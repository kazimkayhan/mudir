import { describe, expect, it } from "vitest";
import {
  normalizeNumericText,
  parseNumberInput,
  toAsciiDigits,
} from "@/lib/number-input";

describe("toAsciiDigits", () => {
  it("converts Persian digits", () => {
    expect(toAsciiDigits("۱۲۳۴۵۶۷۸۹۰")).toBe("1234567890");
  });

  it("converts Arabic-Indic digits", () => {
    expect(toAsciiDigits("١٢٣٤٥٦٧٨٩٠")).toBe("1234567890");
  });
});

describe("normalizeNumericText", () => {
  it("converts Arabic decimal and strips thousand separators", () => {
    expect(normalizeNumericText("۱٬۲۳۴٫۵")).toBe("1234.5");
    expect(normalizeNumericText("1,234.5")).toBe("1234.5");
    expect(normalizeNumericText("۱،۲۳۴")).toBe("1234");
  });
});

describe("parseNumberInput", () => {
  it("returns 0 for empty input", () => {
    expect(parseNumberInput("")).toBe(0);
    expect(parseNumberInput("   ")).toBe(0);
  });

  it("returns parsed number or fallback", () => {
    expect(parseNumberInput("12.5")).toBe(12.5);
    expect(parseNumberInput("abc", 0)).toBe(0);
  });

  it("parses Persian digits and decimals", () => {
    expect(parseNumberInput("۱۲٫۵")).toBe(12.5);
    expect(parseNumberInput("۳۴۵")).toBe(345);
    expect(parseNumberInput("١٫٢٥")).toBe(1.25);
  });
});
