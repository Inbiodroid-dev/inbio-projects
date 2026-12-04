import { describe, expect, it } from "vite-plus/test";
import { assertOwnEmailVerification } from "../../../apps/api/src/utils/email-verification-guard";

const send = (
  email: string,
  sessionEmail: string | null,
  type = "email-verification",
) =>
  assertOwnEmailVerification({
    path: "/email-otp/send-verification-otp",
    body: { email, type },
    sessionEmail,
  });

describe("assertOwnEmailVerification", () => {
  it("lets a signed-in user request a code for their own address", () => {
    expect(() => send("Me@Example.com", "me@example.com")).not.toThrow();
  });

  it("rejects requests without a session", () => {
    expect(() => send("me@example.com", null)).toThrow();
  });

  it("rejects codes for someone else's address", () => {
    expect(() => send("other@example.com", "me@example.com")).toThrow();
  });

  it("checks the code submission the same way", () => {
    const verify = (email: string, sessionEmail: string | null) =>
      assertOwnEmailVerification({
        path: "/email-otp/verify-email",
        body: { email },
        sessionEmail,
      });
    expect(() => verify("me@example.com", "me@example.com")).not.toThrow();
    expect(() => verify("me@example.com", null)).toThrow();
    expect(() => verify("other@example.com", "me@example.com")).toThrow();
  });

  it("leaves other code types and paths alone", () => {
    expect(() => send("any@example.com", null, "sign-in")).not.toThrow();
    expect(() =>
      assertOwnEmailVerification({
        path: "/sign-in/email",
        body: { email: "any@example.com" },
        sessionEmail: null,
      }),
    ).not.toThrow();
  });
});
