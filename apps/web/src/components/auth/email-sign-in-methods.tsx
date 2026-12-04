import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { OtpSignInForm } from "./otp-sign-in-form";
import { SignInForm } from "./sign-in-form";

type EmailSignInMethodsProps = {
  /** True when email codes are enabled, so people can choose between codes and a password. */
  otpAvailable: boolean;
  otpFormProps: ComponentProps<typeof OtpSignInForm>;
  passwordFormProps: ComponentProps<typeof SignInForm>;
};

export function EmailSignInMethods({
  otpAvailable,
  otpFormProps,
  passwordFormProps,
}: EmailSignInMethodsProps) {
  const { t } = useTranslation();
  const [preferPassword, setPreferPassword] = useState(false);

  if (!otpAvailable) {
    return <SignInForm {...passwordFormProps} />;
  }

  const showPassword = preferPassword;

  return (
    <>
      {showPassword ? (
        <SignInForm {...passwordFormProps} />
      ) : (
        <OtpSignInForm {...otpFormProps} />
      )}
      <div className="text-center pt-3">
        <button
          type="button"
          onClick={() => setPreferPassword(!showPassword)}
          className="text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          {showPassword
            ? t("auth:signIn.useEmailCode")
            : t("auth:signIn.usePassword")}
        </button>
      </div>
    </>
  );
}
