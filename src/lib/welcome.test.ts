import { describe, expect, test as it } from "vitest";
import { isWelcomeCompleted, markWelcomeCompleted } from "@/lib/welcome";

describe("welcome storage", () => {
  it("marks welcome completed", () => {
    localStorage.clear();
    expect(isWelcomeCompleted()).toBe(false);
    markWelcomeCompleted();
    expect(isWelcomeCompleted()).toBe(true);
  });
});
