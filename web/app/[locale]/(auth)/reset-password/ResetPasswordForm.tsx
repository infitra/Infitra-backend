"use client";

import { useActionState } from "react";
import Link from "next/link";
import { setNewPassword } from "@/app/actions/auth";
import {
  AuthCard,
  AuthError,
  BackToSignIn,
  inputClass,
  inputStyle,
  labelClass,
  labelStyle,
  primaryButtonClass,
  primaryButtonStyle,
} from "../AuthCard";

export function ResetPasswordForm({ hasKey }: { hasKey: boolean }) {
  const [state, action, pending] = useActionState(setNewPassword, null);

  if (!hasKey || state?.expired) {
    return (
      <AuthCard
        title="This link has expired."
        lead="A reset link works once, for one hour, and only the newest one counts. Request a new link and use the latest email."
      >
        {state?.error && <AuthError message={state.error} />}
        <Link
          href="/forgot-password"
          className={`${primaryButtonClass} block text-center`}
          style={primaryButtonStyle}
        >
          Send a new link
        </Link>
        <BackToSignIn />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Set a new password."
      lead="At least 8 characters. You are signed in as soon as it is saved."
    >
      {state?.error && <AuthError message={state.error} />}

      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="password" className={labelClass} style={labelStyle}>
            New password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            placeholder="Min. 8 characters"
            className={inputClass}
            style={inputStyle}
          />
        </div>
        <div>
          <label htmlFor="password_repeat" className={labelClass} style={labelStyle}>
            Repeat new password
          </label>
          <input
            id="password_repeat"
            name="password_repeat"
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            placeholder="Same password again"
            className={inputClass}
            style={inputStyle}
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className={primaryButtonClass}
          style={primaryButtonStyle}
        >
          {pending ? "..." : "Save and sign in"}
        </button>
      </form>
    </AuthCard>
  );
}
