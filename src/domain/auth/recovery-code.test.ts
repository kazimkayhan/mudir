import { describe, expect, it } from "vitest";
import {
  formatRecoveryCode,
  generateRecoveryCode,
  isRecoveryCodeShape,
  normalizeRecoveryCode,
} from "./recovery-code";

const CODE_FORMAT = /^[A-HJKMNP-Z2-9]{4}(?:-[A-HJKMNP-Z2-9]{4}){3}$/u;

describe("recovery code", () => {
  it("generates four dash-separated groups without look-alike characters", () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateRecoveryCode();
      expect(code).toMatch(CODE_FORMAT);
      expect(isRecoveryCodeShape(normalizeRecoveryCode(code))).toBe(true);
    }
  });

  it("does not repeat codes", () => {
    const codes = new Set(
      Array.from({ length: 100 }, () => generateRecoveryCode())
    );
    expect(codes.size).toBe(100);
  });

  it("normalises spacing, case and Persian digits", () => {
    expect(normalizeRecoveryCode(" k7md q4xp-9rta_wb3h ")).toBe(
      "K7MDQ4XP9RTAWB3H"
    );
    expect(normalizeRecoveryCode("K۷MD-Q۴XP-۹RTA-WB۳H")).toBe(
      "K7MDQ4XP9RTAWB3H"
    );
  });

  it("rejects wrong length or characters outside the alphabet", () => {
    expect(isRecoveryCodeShape("K7MDQ4XP9RTAWB3")).toBe(false);
    expect(isRecoveryCodeShape("K7MDQ4XP9RTAWB3O")).toBe(false);
  });

  it("formats a normalised code back into groups", () => {
    expect(formatRecoveryCode("K7MDQ4XP9RTAWB3H")).toBe("K7MD-Q4XP-9RTA-WB3H");
  });
});
