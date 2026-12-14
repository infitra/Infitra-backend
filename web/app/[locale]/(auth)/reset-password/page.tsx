import type { Metadata } from "next";
import { cookies } from "next/headers";
import { RESET_COOKIE } from "@/lib/auth/reset";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = {
  title: "Set a new password · INFITRA",
  robots: { index: false },
  // The page is reached by redirect from the email link; send nothing on.
  referrer: "no-referrer",
};

/**
 * Password reset, step 2. Reached through /auth/reset, which parks the
 * email link's key in a cookie scoped to this path. Reading the cookie
 * only tells us whether there is a key to try; it is verified (and spent)
 * by setNewPassword when the person presses the button.
 */
export default async function ResetPasswordPage() {
  const hasKey = (await cookies()).has(RESET_COOKIE);
  return <ResetPasswordForm hasKey={hasKey} />;
}
