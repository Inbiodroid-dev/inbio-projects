import { APIError } from "better-auth/api";

type SessionUser = {
  email: string;
  emailVerified: boolean;
  isAnonymous?: boolean | null;
};

type EmailVerificationRequest = {
  path: string;
  body: { email?: unknown; type?: unknown } | undefined;
  sessionUser: SessionUser | null;
  emailDeliveryConfigured: boolean;
};

const sendCodePath = "/email-otp/send-verification-otp";
// Paths that act on a code someone already holds. They are unused by the app,
// but left open anyone could burn a victim's few attempts at their own code.
const codeCheckPaths = new Set([
  "/email-otp/verify-email",
  "/email-otp/check-verification-otp",
]);

/**
 * Account verification codes are only for the signed-in owner of an address.
 * Without this check anyone could make the instance email a code to any
 * address, or verify an account they do not control from outside a session.
 */
export function assertOwnEmailVerification({
  path,
  body,
  sessionUser,
  emailDeliveryConfigured,
}: EmailVerificationRequest) {
  const isSend = path === sendCodePath && body?.type === "email-verification";
  if (!isSend && !codeCheckPaths.has(path)) return;

  // Compared exactly as the plugin reads it (lowercased only), so a value that
  // passes here is the same address the plugin will use.
  const requested =
    typeof body?.email === "string" ? body.email.toLowerCase() : "";
  // Guests get a generated address on a domain the instance does not control.
  if (
    !sessionUser ||
    sessionUser.isAnonymous ||
    requested !== sessionUser.email.toLowerCase()
  ) {
    throw new APIError("FORBIDDEN", {
      code: "EMAIL_VERIFICATION_NOT_ALLOWED",
      message: "Sign in to verify the email address of your own account.",
    });
  }

  if (!isSend) return;
  if (!emailDeliveryConfigured) {
    throw new APIError("FORBIDDEN", {
      code: "EMAIL_DELIVERY_NOT_CONFIGURED",
      message: "Email verification requires email delivery to be configured.",
    });
  }
  if (sessionUser.emailVerified) {
    throw new APIError("BAD_REQUEST", {
      code: "EMAIL_ALREADY_VERIFIED",
      message: "This email address is already verified.",
    });
  }
}
