import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SettingsSectionHeader } from "@/components/settings/settings-section-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import useSendEmailVerificationCode from "@/hooks/mutations/use-send-email-verification-code";
import useVerifyEmailCode from "@/hooks/mutations/use-verify-email-code";
import useGetConfig from "@/hooks/queries/config/use-get-config";
import { authClient } from "@/lib/auth-client";
import { toast } from "@/lib/toast";

export function EmailVerificationSettings() {
  const { t } = useTranslation();
  const { data: session, refetch } = authClient.useSession();
  const { data: config } = useGetConfig();
  const { mutateAsync: sendCode, isPending: isSending } =
    useSendEmailVerificationCode();
  const { mutateAsync: verifyCode, isPending: isVerifying } =
    useVerifyEmailCode();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");

  const user = session?.user;
  if (!user) return null;

  const handleSend = async () => {
    try {
      await sendCode(user.email);
      setCodeSent(true);
      toast.success(t("settings:securityPage.emailVerification.codeSent"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:securityPage.emailVerification.sendError"),
      );
    }
  };

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await verifyCode({ email: user.email, otp: code.trim() });
      await refetch();
      setCode("");
      setCodeSent(false);
      toast.success(t("settings:securityPage.emailVerification.verified"));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("settings:securityPage.emailVerification.verifyError"),
      );
    }
  };

  return (
    <div className="space-y-3">
      <SettingsSectionHeader
        title={t("settings:securityPage.emailVerification.title")}
        description={t("settings:securityPage.emailVerification.subtitle")}
      />
      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        {user.emailVerified ? (
          <div className="flex items-start gap-3">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-medium">
                {t("settings:securityPage.emailVerification.verifiedTitle")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(
                  "settings:securityPage.emailVerification.verifiedDescription",
                  { email: user.email },
                )}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-0.5">
              <p className="text-sm font-medium">
                {t("settings:securityPage.emailVerification.unverifiedTitle")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(
                  "settings:securityPage.emailVerification.unverifiedDescription",
                  { email: user.email },
                )}
              </p>
            </div>
            {!config?.hasSmtp ? (
              <p className="text-xs text-muted-foreground">
                {t("settings:securityPage.emailVerification.noEmailDelivery")}
              </p>
            ) : codeSent ? (
              <form
                onSubmit={handleVerify}
                className="flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <Input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  aria-label={t(
                    "settings:securityPage.emailVerification.codeLabel",
                  )}
                  placeholder={t(
                    "settings:securityPage.emailVerification.codePlaceholder",
                  )}
                  className="sm:max-w-48"
                />
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={code.trim().length < 6 || isVerifying}
                  >
                    {isVerifying
                      ? t("settings:securityPage.emailVerification.verifying")
                      : t("settings:securityPage.emailVerification.verify")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSending}
                    onClick={handleSend}
                  >
                    {t("settings:securityPage.emailVerification.resend")}
                  </Button>
                </div>
              </form>
            ) : (
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSending}
                  onClick={handleSend}
                >
                  <ShieldCheck aria-hidden="true" />
                  {isSending
                    ? t("settings:securityPage.emailVerification.sending")
                    : t("settings:securityPage.emailVerification.sendCode")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
