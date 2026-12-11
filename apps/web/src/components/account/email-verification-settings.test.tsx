import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { EmailVerificationSettings } from "./email-verification-settings";

const m = vi.hoisted(() => ({
  user: { email: "me@example.com", emailVerified: false } as {
    email: string;
    emailVerified: boolean;
  } | null,
  hasSmtp: true,
  sendCode: vi.fn(),
  verifyCode: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: m.user ? { user: m.user } : null,
      refetch: m.refetch,
    }),
  },
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/queries/config/use-get-config", () => ({
  default: () => ({ data: { hasSmtp: m.hasSmtp } }),
}));
vi.mock("@/hooks/mutations/use-send-email-verification-code", () => ({
  default: () => ({ mutateAsync: m.sendCode, isPending: false }),
}));
vi.mock("@/hooks/mutations/use-verify-email-code", () => ({
  default: () => ({ mutateAsync: m.verifyCode, isPending: false }),
}));

const p = "settings:securityPage.emailVerification";

beforeEach(() => {
  m.user = { email: "me@example.com", emailVerified: false };
  m.hasSmtp = true;
  m.sendCode.mockReset().mockResolvedValue({});
  m.verifyCode.mockReset().mockResolvedValue({});
  m.refetch.mockReset().mockResolvedValue({});
});
afterEach(cleanup);

describe("EmailVerificationSettings", () => {
  it("offers nothing more once the email is verified", () => {
    m.user = { email: "me@example.com", emailVerified: true };
    render(<EmailVerificationSettings />);

    expect(screen.getByText(`${p}.verifiedTitle`)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("explains that codes cannot be sent without email delivery", () => {
    m.hasSmtp = false;
    render(<EmailVerificationSettings />);

    expect(screen.getByText(`${p}.noEmailDelivery`)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sends a code to the account's own address, then verifies it", async () => {
    render(<EmailVerificationSettings />);

    fireEvent.click(screen.getByRole("button", { name: `${p}.sendCode` }));
    await screen.findByLabelText(`${p}.codeLabel`);
    expect(m.sendCode).toHaveBeenCalledWith("me@example.com");

    fireEvent.change(screen.getByLabelText(`${p}.codeLabel`), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: `${p}.verify` }));

    await vi.waitFor(() =>
      expect(m.verifyCode).toHaveBeenCalledWith({
        email: "me@example.com",
        otp: "123456",
      }),
    );
    await vi.waitFor(() => expect(m.refetch).toHaveBeenCalled());
  });
});
