import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { EmailSignInMethods } from "./email-sign-in-methods";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("./otp-sign-in-form", () => ({
  OtpSignInForm: () => <div>verify-form</div>,
}));
vi.mock("./sign-in-form", () => ({
  SignInForm: () => <div>password-form</div>,
}));

const props = { verifyFormProps: {}, passwordFormProps: {} };

afterEach(cleanup);

describe("EmailSignInMethods", () => {
  it("shows only the password form when email verification is unavailable", () => {
    render(<EmailSignInMethods verificationAvailable={false} {...props} />);

    expect(screen.getByText("password-form")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("starts with the password form and opens account verification on demand", () => {
    render(<EmailSignInMethods verificationAvailable {...props} />);
    expect(screen.getByText("password-form")).toBeTruthy();
    expect(screen.queryByText("verify-form")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "auth:signIn.verifyAccountAction" }),
    );
    expect(screen.getByText("verify-form")).toBeTruthy();
    expect(screen.getByText("auth:signIn.verifyAccountTitle")).toBeTruthy();
    expect(screen.queryByText("password-form")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "auth:signIn.backToPassword" }),
    );
    expect(screen.getByText("password-form")).toBeTruthy();
  });
});
