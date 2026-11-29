/**
 * Password reset (29 Nov 2026): the one place the reset key's cookie is
 * named and shaped, shared by the link route (/auth/reset), the page
 * (/reset-password) and the server action that spends it.
 *
 * The email link carries the key in its URL. /auth/reset moves it into
 * this cookie and redirects to a clean /reset-password, so the key never
 * sits in an address bar where analytics, history or a Referer header
 * could pick it up. The cookie is scoped to /reset-password (the page and
 * its server action POST there) and lives as long as the link does.
 */
export const RESET_COOKIE = "x-reset-token";
export const RESET_COOKIE_PATH = "/reset-password";
export const RESET_COOKIE_MAX_AGE = 60 * 60; // the link's own lifetime: 1 hour

/** Supabase token hashes are hex (optionally pkce_-prefixed); anything else is junk. */
export const RESET_TOKEN_SHAPE = /^[A-Za-z0-9_-]{20,200}$/;
