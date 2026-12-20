import { describe, expect, test as it } from "vitest";
import { resolveAuthRedirect } from "@/domain/auth/routing";

describe("resolveAuthRedirect", () => {
  it("lets a logged-out owner open the forgotten-password page", () => {
    expect(
      resolveAuthRedirect({
        authed: false,
        hasUsers: true,
        onboardingCompleted: true,
        pathname: "/reset-password",
        welcomeDone: true,
      })
    ).toBeNull();
  });

  it("sends a logged-in user away from the forgotten-password page", () => {
    expect(
      resolveAuthRedirect({
        authed: true,
        hasUsers: true,
        onboardingCompleted: true,
        pathname: "/reset-password",
        welcomeDone: true,
      })
    ).toBe("/dashboard");
  });

  it("sends a new install to welcome first", () => {
    expect(
      resolveAuthRedirect({
        authed: false,
        hasUsers: false,
        onboardingCompleted: false,
        pathname: "/dashboard",
        welcomeDone: false,
      })
    ).toBe("/welcome");
  });

  it("sends authed user to dashboard after setup", () => {
    expect(
      resolveAuthRedirect({
        authed: true,
        hasUsers: true,
        onboardingCompleted: true,
        pathname: "/login",
        welcomeDone: true,
      })
    ).toBe("/dashboard");
  });
});
