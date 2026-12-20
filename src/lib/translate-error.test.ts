import { describe, expect, test as it } from "vitest";
import { translate } from "@/i18n";
import { translateError } from "@/lib/translate-error";

describe("translateError", () => {
  it("maps validation keys", () => {
    expect(translateError(translate, "validation.nameRequired")).toBe(
      "نام الزامی است"
    );
    expect(translateError(translate, "common.db.tauriOnly")).toContain(
      "کمپیوتر"
    );
  });

  it("returns raw message when not a key", () => {
    expect(translateError(translate, "Something broke")).toBe(
      "Something broke"
    );
  });

  it("translates parameterized localized errors", () => {
    const message = JSON.stringify({
      key: "validation.insufficientStockDetail",
      params: { have: 2, need: 5, product: "Widget" },
    });
    expect(translateError(translate, message)).toBe(
      "موجودی کافی برای «Widget» نیست: نیاز 5، موجود 2"
    );
  });
});
