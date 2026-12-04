import { describe, expect, it } from "vite-plus/test";
import { assertOwnEmailVerification } from "../../../apps/api/src/utils/email-verification-guard";

type User = { email: string; emailVerified: boolean; isAnonymous?: boolean };
const me: User = { email: "me@example.com", emailVerified: false };

const run = (
  path: string,
  body: { email?: unknown; type?: unknown } | undefined,
  sessionUser: User | null,
  emailDeliveryConfigured = true,
) =>
  assertOwnEmailVerification({
    path,
    body,
    sessionUser,
    emailDeliveryConfigured,
  });
const send = (
  email: string,
  sessionUser: User | null,
  type: string = "email-verification",
  emailDeliveryConfigured = true,
) =>
  run(
    "/email-otp/send-verification-otp",
    { email, type },
    sessionUser,
    emailDeliveryConfigured,
  );

describe("assertOwnEmailVerification", () => {
  it("lets a signed-in user request a code for their own address", () => {
    expect(() => send("Me@Example.com", me)).not.toThrow();
  });

  it("rejects requests without a session", () => {
    expect(() => send("me@example.com", null)).toThrow();
  });

  it("rejects codes for someone else's address", () => {
    expect(() => send("other@example.com", me)).toThrow();
  });

  it("rejects a guest account, whose address is on a domain we don't control", () => {
    const guest = {
      email: "guest@kaneo.app",
      emailVerified: false,
      isAnonymous: true,
    };
    expect(() => send("guest@kaneo.app", guest)).toThrow();
  });

  it("does not trim the address, so the plugin sees exactly what was checked", () => {
    expect(() => send(" me@example.com", me)).toThrow();
  });

  it("refuses to send when email delivery is not configured", () => {
    expect(() =>
      send("me@example.com", me, "email-verification", false),
    ).toThrow(/email delivery/i);
  });

  it("does not email a code to an address that is already verified", () => {
    expect(() =>
      send("me@example.com", { ...me, emailVerified: true }),
    ).toThrow(/already verified/i);
  });

  it.each(["/email-otp/verify-email", "/email-otp/check-verification-otp"])(
    "only lets the owner act on a code at %s",
    (path) => {
      expect(() => run(path, { email: "me@example.com" }, me)).not.toThrow();
      expect(() => run(path, { email: "me@example.com" }, null)).toThrow();
      expect(() => run(path, { email: "other@example.com" }, me)).toThrow();
    },
  );

  it("still verifies an already verified account without error", () => {
    expect(() =>
      run(
        "/email-otp/verify-email",
        { email: "me@example.com" },
        { ...me, emailVerified: true },
      ),
    ).not.toThrow();
  });

  it.each([undefined, {}, { email: 42 }, { email: ["me@example.com"] }])(
    "rejects a malformed body: %j",
    (body) => {
      expect(() => run("/email-otp/verify-email", body, me)).toThrow();
    },
  );

  it("leaves other code types and paths alone", () => {
    expect(() => send("any@example.com", null, "sign-in")).not.toThrow();
    expect(() =>
      run("/sign-in/email", { email: "any@example.com" }, null),
    ).not.toThrow();
  });
});
