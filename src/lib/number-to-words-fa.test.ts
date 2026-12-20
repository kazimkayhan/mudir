import { describe, expect, it } from "vitest";
import {
  afnToWordsFa,
  integerToWordsFa,
  numberToWordsFa,
  usdToWordsFa,
} from "@/lib/number-to-words-fa";

describe("integerToWordsFa (دری کابل)", () => {
  it("handles small numbers with Kabuli forms", () => {
    expect(integerToWordsFa(0)).toBe("صفر");
    expect(integerToWordsFa(4)).toBe("چار");
    expect(integerToWordsFa(7)).toBe("هفت");
    expect(integerToWordsFa(14)).toBe("چارده");
    expect(integerToWordsFa(18)).toBe("هژده");
    expect(integerToWordsFa(42)).toBe("چهل و دو");
  });

  it("uses Kabuli hundreds (دوصد نه دویست)", () => {
    expect(integerToWordsFa(100)).toBe("صد");
    expect(integerToWordsFa(200)).toBe("دوصد");
    expect(integerToWordsFa(300)).toBe("سه‌صد");
    expect(integerToWordsFa(1180)).toBe("هزار و صد و هشتاد");
    expect(integerToWordsFa(1350)).toBe("هزار و سه‌صد و پنجاه");
  });
});

describe("numberToWordsFa", () => {
  it("reads the fractional part as a full number", () => {
    expect(numberToWordsFa(2.34, 2)).toBe("دو عشاریه سی و چار");
    expect(numberToWordsFa(12.5, 1)).toBe("دوازده عشاریه پنج");
    expect(numberToWordsFa(1.5, 2)).toBe("یک عشاریه پنجاه");
  });
});

describe("unit helpers", () => {
  it("appends Kabuli units", () => {
    expect(afnToWordsFa(70)).toContain("افغانی");
    expect(usdToWordsFa(8)).toContain("دالر");
  });
});
