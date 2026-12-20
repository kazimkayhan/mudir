import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ResetPasswordPage from "@/app/reset-password/page";
import { resetOwnerPassword } from "@/bridge/users";

vi.mock("@/bridge/users", () => ({
  resetOwnerPassword: vi.fn(),
}));

const fillForm = (code: string, password: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText("کد بازیابی"), {
    target: { value: code },
  });
  fireEvent.change(screen.getByLabelText("رمز تازه (حداقل ۸ حرف یا رقم)"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("رمز تازه را دوباره بنویسید"), {
    target: { value: confirm },
  });
  fireEvent.click(screen.getByRole("button", { name: "ذخیرهٔ رمز تازه" }));
};

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.mocked(resetOwnerPassword).mockReset();
  });

  afterEach(cleanup);

  it("checks the two passwords match before touching the database", async () => {
    render(<ResetPasswordPage />);
    fillForm("K7MD-Q4XP-9RTA-WB3H", "newpass123", "newpass124");
    expect(await screen.findByText("رمزهای عبور یکسان نیستند")).toBeTruthy();
    expect(resetOwnerPassword).not.toHaveBeenCalled();
  });

  it("explains a wrong recovery code in plain words", async () => {
    vi.mocked(resetOwnerPassword).mockRejectedValue(
      new Error("auth.reset.codeMismatch")
    );
    render(<ResetPasswordPage />);
    fillForm("AAAA-BBBB-CCCC-DDDD", "newpass123", "newpass123");
    expect(
      await screen.findByText(
        "این کد بازیابی درست نیست. کد را دوباره از روی یادداشت خود با دقت وارد کنید."
      )
    ).toBeTruthy();
  });

  it("shows the login email and a fresh recovery code after the reset", async () => {
    vi.mocked(resetOwnerPassword).mockResolvedValue({
      email: "owner@shop.af",
      recoveryCode: "NEWC-ODE2-3456-789A",
    });
    render(<ResetPasswordPage />);
    fillForm("K7MD-Q4XP-9RTA-WB3H", "newpass123", "newpass123");
    await waitFor(() => {
      expect(screen.getByText("رمز تازه ذخیره شد")).toBeTruthy();
    });
    expect(screen.getByText("owner@shop.af")).toBeTruthy();
    expect(screen.getByText("NEWC-ODE2-3456-789A")).toBeTruthy();
    // The way back to login appears only once the new code is written down.
    expect(
      screen.queryByRole("link", { name: "بازگشت به صفحهٔ ورود" })
    ).toBeNull();
    fireEvent.click(screen.getByLabelText("کد را یادداشت کردم"));
    expect(
      screen.getByRole("link", { name: "بازگشت به صفحهٔ ورود" })
    ).toBeTruthy();
  });
});
