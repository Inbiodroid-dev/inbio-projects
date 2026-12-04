import { APIError } from "better-auth/api";

type EmailVerificationRequest = {
  path: string;
  body: { email?: unknown; type?: unknown } | undefined;
  sessionEmail: string | null;
};

const verifyEmailPath = "/email-otp/verify-email";
const sendCodePath = "/email-otp/send-verification-otp";

/**
 * Account verification codes are only for the signed-in owner of an address.
 * Without this check anyone could make the instance email a code to any
 * address, or verify an account they do not control from outside a session.
 */
export function assertOwnEmailVerification({
  path,
  body,
  sessionEmail,
}: EmailVerificationRequest) {
  const isVerify = path === verifyEmailPath;
  const isSendForVerification =
    path === sendCodePath && body?.type === "email-verification";
  if (!isVerify && !isSendForVerification) return;

  const requested =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!sessionEmail || requested !== sessionEmail.toLowerCase()) {
    throw new APIError("FORBIDDEN", {
      code: "EMAIL_VERIFICATION_NOT_ALLOWED",
      message: "Sign in to verify the email address of your own account.",
    });
  }
}
