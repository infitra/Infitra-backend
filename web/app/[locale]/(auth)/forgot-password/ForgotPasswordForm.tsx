"use client";

import { useActionState, useState } from "react";
import { requestPasswordReset } from "@/app/actions/auth";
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

/**
 * Password reset, step 1. The confirmation reads the same whether or not
 * the address has an account (see requestPasswordReset), so this page
 * cannot be used to find out who is on INFITRA.
 */
export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  // "Send the link again" returns to the form; the action state itself
  // only changes on the next submission.
  const [again, setAgain] = useState(false);
  const sentTo = again ? null : state?.sentTo ?? null;

  if (sentTo) {
    return (
      <AuthCard
        title="Check your inbox."
        lead={
          <>
            If there is an INFITRA account for{" "}
            <strong style={{ color: "#0F2229", fontWeight: 600 }}>{sentTo}</strong>, we have
            sent it a link to set a new password. The link works once, for one hour.
          </>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: "#64748b" }}>
          Nothing after a few minutes? Check your spam folder, or{" "}
          <button
            type="button"
            onClick={() => setAgain(true)}
            className="hover:opacity-80"
            style={{ color: "#0891b2", fontWeight: 700 }}
          >
            send the link again
          </button>
          .
        </p>
        <BackToSignIn />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Forgot your password?"
      lead="Enter the email you use for INFITRA. We will send you a link to set a new one."
    >
      {state?.error && <AuthError message={state.error} />}

      <form action={action} onSubmit={() => setAgain(false)} className="space-y-4">
        <div>
          <label htmlFor="email" className={labelClass} style={labelStyle}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            defaultValue={state?.sentTo ?? undefined}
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
          {pending ? "..." : "Send reset link"}
        </button>
      </form>

      <BackToSignIn />
    </AuthCard>
  );
}
