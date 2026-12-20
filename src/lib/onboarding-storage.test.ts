import { describe, expect, test as it } from "vitest";
import {
  dismissChecklist,
  isChecklistDismissed,
  resetChecklistDismissed,
} from "@/lib/onboarding-storage";

describe("onboarding storage", () => {
  it("tracks checklist dismissal", () => {
    localStorage.clear();
    expect(isChecklistDismissed()).toBe(false);
    dismissChecklist();
    expect(isChecklistDismissed()).toBe(true);
    resetChecklistDismissed();
    expect(isChecklistDismissed()).toBe(false);
  });
});
