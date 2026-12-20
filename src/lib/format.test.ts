import { describe, expect, it } from "vitest";
import {
  formatCompactNumber,
  formatDayKey,
  formatMoney,
  formatMoneyByCurrency,
  formatMoneyWhole,
  roundMoney,
} from "@/lib/format";

// Intl may use a non-breaking space before the unit word.
const ANY_SPACE = /\s/u;

describe("format", () => {
  it("rounds half-up to 2 decimals", () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(1.004)).toBe(1);
  });

  it("formats AFN with the Dari currency label", () => {
    const s = formatMoney(1250.5);
    expect(s).toContain("افغانی");
  });

  it("drops .00 on whole amounts but keeps real decimals", () => {
    expect(formatMoney(21)).toBe("۲۱ افغانی");
    expect(formatMoney(3.4)).toBe("۳٫۴۰ افغانی");
    expect(formatMoney(21, "USD")).toBe("۲۱ دالر");
  });

  it("keeps currencies apart", () => {
    expect(formatMoneyByCurrency({ AFN: 1200, USD: 35 })).toBe(
      "۱٬۲۰۰ افغانی + ۳۵ دالر"
    );
    expect(formatMoneyByCurrency({ AFN: 0, USD: 0 })).toBe("۰ افغانی");
  });

  it("formats report numbers without decimals and with Dari digits", () => {
    expect(formatMoneyWhole(61_809.92)).toBe("۶۱٬۸۱۰ افغانی");
    expect(formatCompactNumber(61_809).replace(ANY_SPACE, " ")).toBe(
      "۶۱٫۸ هزار"
    );
  });

  it("formats a day key as a Dari date without shifting the day", () => {
    expect(formatDayKey("2026-12-20", "short")).toBe("۲۹ قوس");
  });
});
