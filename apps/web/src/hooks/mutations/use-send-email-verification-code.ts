import { useMutation } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";

function useSendEmailVerificationCode() {
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (error) {
        throw new Error(error.message || "Failed to send verification code");
      }

      return data;
    },
  });
}

export default useSendEmailVerificationCode;
