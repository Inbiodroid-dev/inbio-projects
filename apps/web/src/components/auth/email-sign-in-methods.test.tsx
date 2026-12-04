import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { EmailSignInMethods } from "./email-sign-in-methods";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("./otp-sign-in-form", () => ({
  OtpSignInForm: () => <div>otp-form</div>,
}));
vi.mock("./sign-in-form", () => ({
  SignInForm: () => <div>password-form</div>,
}));

const props = { otpFormProps: {}, passwordFormProps: {} };

afterEach(cleanup);

describe("EmailSignInMethods", () => {
  it("shows only the password form when email codes are unavailable", () => {
    render(<EmailSignInMethods otpAvailable={false} {...props} />);

    expect(screen.getByText("password-form")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("starts with email codes and lets people switch to a password and back", () => {
    render(<EmailSignInMethods otpAvailable {...props} />);
    expect(screen.getByText("otp-form")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "auth:signIn.usePassword" }),
    );
    expect(screen.getByText("password-form")).toBeTruthy();
    expect(screen.queryByText("otp-form")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "auth:signIn.useEmailCode" }),
    );
    expect(screen.getByText("otp-form")).toBeTruthy();
  });
});
