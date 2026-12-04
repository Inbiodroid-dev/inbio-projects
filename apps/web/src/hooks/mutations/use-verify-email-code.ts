import { useMutation } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";

type VerifyEmailCodeRequest = {
  email: string;
  otp: string;
};

function useVerifyEmailCode() {
  return useMutation({
    mutationFn: async ({ email, otp }: VerifyEmailCodeRequest) => {
      const { data, error } = await authClient.emailOtp.verifyEmail({
        email,
        otp,
      });

      if (error) {
        throw new Error(error.message || "Failed to verify email");
      }

      return data;
    },
  });
}

export default useVerifyEmailCode;
