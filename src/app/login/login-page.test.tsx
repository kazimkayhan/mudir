import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";

vi.mock("@/bridge/users", () => ({
  hasPasswordUsers: vi.fn().mockResolvedValue(true),
  loginSession: vi.fn(),
  verifyCredentials: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("LoginPage", () => {
  it("renders email and password fields", () => {
    render(<LoginPage />);
    expect(screen.getByLabelText("ایمیل")).toBeTruthy();
    expect(screen.getByLabelText("رمز عبور")).toBeTruthy();
  });
});
