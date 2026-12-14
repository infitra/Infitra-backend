import { NextResponse, type NextRequest } from "next/server";
import {
  RESET_COOKIE,
  RESET_COOKIE_MAX_AGE,
  RESET_COOKIE_PATH,
  RESET_TOKEN_SHAPE,
} from "@/lib/auth/reset";

/**
 * Landing for the password-reset email link (template:
 * supabase/templates/recovery.html, which always points here on
 * www.infitra.fit, never at a requester-supplied address).
 *
 * Spends nothing: it only parks the key in a short-lived httpOnly cookie
 * and redirects to the clean /reset-password page. The key is verified
 * when the person presses the button, so mail scanners that pre-open
 * links (Outlook Safe Links, corporate gateways) cannot use it up.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");

  const res = NextResponse.redirect(new URL(RESET_COOKIE_PATH, request.url), 303);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");

  if (tokenHash && RESET_TOKEN_SHAPE.test(tokenHash)) {
    res.cookies.set(RESET_COOKIE, tokenHash, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: RESET_COOKIE_PATH,
      maxAge: RESET_COOKIE_MAX_AGE,
    });
  }

  return res;
}
