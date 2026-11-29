"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAnonClient } from "@/lib/supabase/anon";
import { resolvePostAuth } from "@/lib/auth/post-auth";
import { RESET_COOKIE, RESET_COOKIE_PATH } from "@/lib/auth/reset";

/**
 * Sign up.
 *
 * Bundle 4.1 changes:
 *   - When intent=buy:*, role is forced to "participant" (the buyer
 *     flow only makes sense for participants) and display_name is
 *     derived from the email-prefix if not provided. This collapses
 *     the signup form to email+password only, removing every field
 *     that doesn't matter at the moment of purchase.
 *   - Honors returnTo + intent so the user lands on Stripe checkout
 *     immediately after auth (see lib/auth/post-auth.ts).
 *
 * Note on email confirmation: this code path assumes Supabase's
 * "Confirm email" setting is OFF for the project. With confirm-on,
 * signUp returns no session and the user can't be redirected to
 * Stripe until they click the link. The product decision (per Bundle
 * 4.1 plan) is to defer email confirmation until AFTER purchase, so
 * the buy flow stays unbroken. The receipt-email/edge function can
 * handle confirmation-after-purchase as a follow-up.
 */
export async function signUp(prevState: unknown, formData: FormData) {
  const supabase = await createClient();
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;
  const intent = (formData.get("intent") as string | null) || null;
  const returnTo = (formData.get("returnTo") as string | null) || null;

  // Intent=buy short-circuits role + display_name. Everyone going through
  // the buy flow is a participant, and the display name is a synthetic
  // default they can change later (we use email-prefix as a sane starting
  // value — better than empty, doesn't expose the full email).
  const isBuyFlow = intent?.startsWith("buy:") ?? false;

  let role: string;
  let displayName: string;

  if (isBuyFlow) {
    role = "participant";
    displayName = email.split("@")[0]?.slice(0, 50) || "Participant";
  } else {
    role = formData.get("role") as string;
    displayName = (formData.get("display_name") as string)?.trim() ?? "";
  }

  // Real name — captured only on the official (non-buy) participant signup.
  // Buyers skip it (we lean on Stripe's billing name); creators use the brand
  // Display Name field instead. app_handle_new_user persists full_name from
  // metadata when present.
  const fullName = (formData.get("full_name") as string)?.trim() || null;

  // The public participant signup collects only the full name; derive the
  // shown-to-others default from its first word (changeable later).
  if (!displayName && role === "participant" && fullName) {
    displayName = fullName.split(/\s+/)[0]?.slice(0, 50) ?? "";
  }

  // Supply-side gate (pilot): creator accounts exist ONLY via a single-use
  // invite (see app_handle_new_user — the DB trigger is the enforcement;
  // this pre-check exists for friendly errors before the account attempt).
  const inviteCode = (formData.get("creator_invite_code") as string | null)?.trim() || null;

  if (!email || !password) return { error: "Email and password are required." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (!["participant", "creator"].includes(role)) return { error: "Please select a role." };
  if (!displayName || displayName.length < 2) return { error: "Display name must be at least 2 characters." };

  if (role === "creator") {
    if (!inviteCode) {
      return { error: "Expert accounts are invite-only during the pilot. Use your personal invite link." };
    }
    const { data: inviteValid } = await supabase.rpc("app_validate_creator_invite", {
      p_code: inviteCode,
    });
    if (inviteValid !== true) {
      return { error: "This invite is invalid, already used, or expired. Reply to your acceptance email and we will send a fresh one." };
    }
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.infitra.fit";

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Forward intent + returnTo through the email-confirm callback so
      // that *if* confirmation is on, the post-confirm redirect still
      // honors the buy flow. Belt + suspenders.
      emailRedirectTo: buildCallbackUrl(origin, intent, returnTo),
      // Role and display_name are passed as metadata so the DB trigger
      // can set them correctly on INSERT — role is immutable after creation.
      // full_name is null except on the official participant signup.
      // creator_invite_code is redeemed atomically inside the trigger.
      data: {
        role,
        display_name: displayName,
        full_name: fullName,
        ...(role === "creator" && inviteCode ? { creator_invite_code: inviteCode } : {}),
        // Consent evidence (auth.users.raw_user_meta_data): WHICH terms
        // version was accepted and when, plus the explicit health-data
        // consent participants tick (FADP Art. 6(7) / GDPR Art. 9 — the
        // checkbox in the signup form is the consent, this is its record).
        terms_version: "1.0",
        terms_accepted_at: new Date().toISOString(),
        ...(formData.get("health_consent") === "yes"
          ? { health_consent_at: new Date().toISOString() }
          : {}),
      },
    },
  });

  if (error) {
    // The trigger ABORTS creator signups without a valid invite (better a
    // retry than a permanently wrong role). Supabase surfaces that as a
    // generic database error — translate it for the rare race where the
    // code was redeemed between our pre-check and the insert.
    if (role === "creator" && /database error/i.test(error.message)) {
      return { error: "This invite was just used or expired. Reply to your acceptance email and we will send a fresh one." };
    }
    return { error: error.message };
  }

  // Approved experts must never face the beta wall: their invite grants the
  // same cookie the /beta-access form sets. Participants stay walled until
  // the public go-live lifts the gate.
  if (role === "creator") {
    await grantBetaAccess();
  }

  // If Supabase auto-confirm is OFF, data.session will be null. In that
  // case fall back to role-default — we can't push the user to Stripe
  // without a session. The "check your email" UX should be handled by a
  // surface render when no session is present; for now we just go home.
  if (!data.session) {
    // New creators are founding-network accounts: their home is the card.
    redirect(role === "creator" ? "/network" : "/me");
  }

  // Auto-confirm ON (the pilot configuration) → we have a session, so
  // we can honor intent=buy and go straight to Stripe.
  const dest = await resolvePostAuth({
    supabase,
    user: data.user!,
    role: role as "creator" | "participant",
    intent,
    returnTo,
  });
  redirect(dest);
}

export async function signIn(prevState: unknown, formData: FormData) {
  const supabase = await createClient();
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const intent = (formData.get("intent") as string | null) || null;
  const returnTo = (formData.get("returnTo") as string | null) || null;

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  // Fetch the role so resolvePostAuth picks the right default fallback.
  // We don't trust client-supplied role on sign-in.
  const { data: profile } = await supabase
    .from("app_profile")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  // Creators and admins never face the beta wall (new device, expired
  // cookie): a successful sign-in re-plants the cookie for them. The wall
  // keeps gating participants until the public go-live.
  if (profile?.role === "creator" || profile?.role === "admin") {
    await grantBetaAccess();
  }

  const dest = await resolvePostAuth({
    supabase,
    user: data.user,
    role: (profile?.role as "creator" | "participant" | "admin" | null) ?? null,
    intent,
    returnTo,
  });
  redirect(dest);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // Clear the onboarded cookie so proxy re-checks on next login
  const cookieStore = await cookies();
  cookieStore.delete("x-onboarded");

  redirect("/login");
}

/**
 * Password reset, step 1 (29 Nov 2026): ask Supabase Auth to email a
 * reset link. Supabase owns the key (one use, one hour, newest link wins,
 * one request per address per minute) and sends the mail through Resend
 * SMTP from its own template (supabase/templates/recovery.html). It never
 * passes through app_email_outbox, which keeps every body it sends: a
 * reset link is a live key to the account.
 *
 * No account enumeration: the answer is identical for a known address, an
 * unknown one, a rate-limited one and a failure. The request itself runs
 * in after(), once the response is out, so not even the response time
 * differs between an address that gets a mail and one that does not.
 * The anon client is cookie-free, so nothing is planted on the requester.
 */
export async function requestPasswordReset(
  _prevState: unknown,
  formData: FormData,
): Promise<{ sentTo?: string; error?: string } | null> {
  const email = ((formData.get("email") as string | null) ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter the email address you use for INFITRA." };
  }

  after(async () => {
    const { error } = await createAnonClient().auth.resetPasswordForEmail(email);
    // Never the address: logs are no place for it.
    if (error) console.error("password reset request failed:", error.code ?? error.status);
  });

  return { sentTo: email };
}

/**
 * Password reset, step 2: spend the key parked by /auth/reset and set
 * the new password, in one press of the button.
 *
 * Every check that can fail without spending the key runs first, since a
 * verified key is gone: after verifyOtp the only way back is a new link.
 * Success signs out every other device on the account (a reset often
 * follows a suspected break-in) and lands the person where sign-in would.
 */
export async function setNewPassword(
  _prevState: unknown,
  formData: FormData,
): Promise<{ error?: string; expired?: boolean } | null> {
  const password = (formData.get("password") as string | null) ?? "";
  const repeat = (formData.get("password_repeat") as string | null) ?? "";

  if (password.length < 8) return { error: "Use at least 8 characters." };
  // Supabase Auth stores bcrypt hashes, which read 72 characters at most.
  if (password.length > 72) return { error: "Use at most 72 characters." };
  if (password !== repeat) return { error: "The two passwords are not the same." };

  const cookieStore = await cookies();
  const tokenHash = cookieStore.get(RESET_COOKIE)?.value;
  if (!tokenHash) return { expired: true };
  // One attempt per key, whatever happens next.
  cookieStore.set(RESET_COOKIE, "", { path: RESET_COOKIE_PATH, maxAge: 0 });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    type: "recovery",
    token_hash: tokenHash,
  });
  if (error || !data.user) return { expired: true };

  const { error: updateError } = await supabase.auth.updateUser({ password });
  // Typing the current password means they remember it: that is a
  // successful recovery too, not an error to show.
  if (updateError && updateError.code !== "same_password") {
    console.error("password reset update failed:", updateError.code ?? updateError.status);
    await supabase.auth.signOut({ scope: "local" });
    return {
      expired: true,
      error: "We could not save the new password. Request a new link and try again.",
    };
  }

  await supabase.auth.signOut({ scope: "others" });

  const { data: profile } = await supabase
    .from("app_profile")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.role === "creator" || profile?.role === "admin") {
    await grantBetaAccess();
  }

  redirect(
    await resolvePostAuth({
      supabase,
      user: data.user,
      role: (profile?.role as "creator" | "participant" | "admin" | null) ?? null,
    }),
  );
}

/**
 * Plant the beta-wall cookie (same attributes as the /beta-access form).
 * Used for creator/admin flows only while the wall is up; retires with it.
 */
async function grantBetaAccess() {
  const code = process.env.BETA_ACCESS_CODE;
  if (!code) return; // wall already lifted — nothing to grant
  const cookieStore = await cookies();
  cookieStore.set("x-beta-access", code, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: "/",
  });
}

/**
 * Build the auth-callback URL that Supabase will redirect to after the
 * user clicks the confirm-email link. We tack intent + returnTo on so
 * the callback can resume the buy flow even when confirmation is on.
 */
function buildCallbackUrl(
  origin: string,
  intent: string | null,
  returnTo: string | null,
): string {
  const url = new URL(`${origin}/auth/callback`);
  if (intent) url.searchParams.set("intent", intent);
  if (returnTo) url.searchParams.set("returnTo", returnTo);
  return url.toString();
}
