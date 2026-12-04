import { ArrowLeft, ShieldCheck } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { OtpSignInForm } from "./otp-sign-in-form";
import { SignInForm } from "./sign-in-form";

type EmailSignInMethodsProps = {
  /** True when email codes can be sent, so people can verify their account. */
  verificationAvailable: boolean;
  verifyFormProps: ComponentProps<typeof OtpSignInForm>;
  passwordFormProps: ComponentProps<typeof SignInForm>;
};

export function EmailSignInMethods({
  verificationAvailable,
  verifyFormProps,
  passwordFormProps,
}: EmailSignInMethodsProps) {
  const { t } = useTranslation();
  const [isVerifying, setIsVerifying] = useState(false);

  if (!verificationAvailable) {
    return <SignInForm {...passwordFormProps} />;
  }

  if (isVerifying) {
    return (
      <div className="space-y-4">
        <div className="flex gap-3 rounded-lg border border-border bg-muted/30 p-3">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-primary"
          />
          <div className="space-y-1">
            <p className="text-sm font-medium">
              {t("auth:signIn.verifyAccountTitle")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("auth:signIn.verifyAccountDescription")}
            </p>
          </div>
        </div>
        <OtpSignInForm {...verifyFormProps} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          onClick={() => setIsVerifying(false)}
        >
          <ArrowLeft aria-hidden="true" />
          {t("auth:signIn.backToPassword")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SignInForm {...passwordFormProps} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => setIsVerifying(true)}
      >
        <ShieldCheck aria-hidden="true" />
        {t("auth:signIn.verifyAccountAction")}
      </Button>
    </div>
  );
}
