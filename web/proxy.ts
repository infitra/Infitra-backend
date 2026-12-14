import { type NextRequest, NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { germanState } from "@/i18n/german";
import { routing } from "@/i18n/routing";
import { updateSession } from "@/lib/supabase/proxy";

// Maps the address onto the [locale] folder: /apply is served by
// app/[locale]/apply as English, /de/apply as German. It only reads the
// address (i18n/routing.ts switches every kind of detection off).
const handleLanguage = createIntlMiddleware(routing);

// Addresses that are not pages in a language: files Next generates from the
// app root. They are answered as they are, never mapped onto [locale].
const LANGUAGE_FREE = ["/sitemap.xml", "/robots.txt", "/opengraph-image"];

/** "/de/apply" → German + "/apply". Everything else is English, unchanged. */
function splitLanguage(pathname: string): { german: boolean; path: string } {
  if (pathname === "/de") return { german: true, path: "/" };
  if (pathname.startsWith("/de/")) return { german: true, path: pathname.slice(3) };
  return { german: false, path: pathname };
}

// Routes that are always public — no beta gate, no auth required.
// /apply + /pilot-terms are the outreach funnel — a creator clicking
// "Apply for the pilot" from the landing must NEVER hit the beta gate.
// /new 307-redirects to / (next.config) since the landing was promoted on
// 17 Sep 2026; kept public so the redirect is reachable rather than
// swallowed by the gate.
// The metadata routes must be reachable by social scrapers and search
// crawlers — the matcher below only excludes image extensions, so
// /sitemap.xml, /robots.txt and /opengraph-image all reach the gate.
const PUBLIC_ROUTES = [
  "/",
  "/new",
  "/apply",
  "/pilot-terms",
  // The legal pack MUST be publicly reachable: the impressum duty (UWG
  // 3(1)(s)) and the terms/privacy links at signup and checkout are legally
  // void if the beta gate swallows them.
  "/imprint",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/beta-access",
  // Members sign in from any device, cookie or not (9 Sep 2026): the login
  // page is public. Participant self-signup is closed on the page itself
  // while INFITRA is invite-only; expert accounts come through invites.
  "/login",
  "/auth/callback",
  // Password reset (29 Nov 2026): whoever forgot their password has no
  // session, and participants have no wall cookie either. /auth/reset only
  // parks the email link's key and redirects; /reset-password spends it.
  "/forgot-password",
  "/auth/reset",
  "/reset-password",
  "/test-wave-light",
  "/sitemap.xml",
  "/robots.txt",
  "/opengraph-image",
  // Founding expert invite door — self-gated by its single-use code (the
  // signup trigger enforces it); invitees arrive while the wall is up, and
  // successful redemption plants the wall cookie for them.
  "/join-as-expert",
  // The founding network's public list (6 Sep 2026). Anonymous readers get
  // an empty list until three public cards exist; the RPC enforces that.
  "/founding-network",
];

// Public prefixes — any path starting with one of these is treated
// as public (no beta gate, no auth required). Used for routes that
// have dynamic IDs and need to be shareable to anyone (including
// strangers landing from a DM/social-shared link).
//
// /experiences/ → public buyer page (Bundle 4, renamed from
// /challenges/ in the Bundle 5 legacy sweep). Creators paste this
// URL into their networks; if it requires beta access or login,
// outreach is broken. The page itself is auth-aware (Sign-in CTA
// for anonymous, Join for authenticated, Preview for the creator).
//
// The cohort space at /experiences/[id]/space also falls under this
// prefix; that page's own server component handles auth + entitlement
// (redirects anon → /login) — the proxy stays simple.
const PUBLIC_PREFIXES = ["/experiences/"];

function isPublic(pathname: string): boolean {
  if (PUBLIC_ROUTES.includes(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function proxy(request: NextRequest) {
  const { german, path: pathname } = splitLanguage(request.nextUrl.pathname);

  // ── LANGUAGE ──────────────────────────────────────────────────
  // A German address only answers for pages that exist in German. Anything
  // else goes to the English page, so /de never shows English text.
  const state = german ? germanState(pathname) : null;
  if (german && !state) {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    return NextResponse.redirect(url);
  }
  // The same address in the language of this request, for our own redirects.
  const inLanguage = (path: string) =>
    german && germanState(path) ? (path === "/" ? "/de" : `/de${path}`) : path;
  // Finishes a request that may proceed: the page in its language, and for
  // German pages still in review the instruction to keep them out of search.
  const proceed = (sessionCookies?: NextResponse) => {
    const response = LANGUAGE_FREE.includes(pathname)
      ? NextResponse.next({ request })
      : handleLanguage(request);
    sessionCookies?.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    if (state === "review") response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  };

  // Always allow static assets and truly public routes
  if (isPublic(pathname)) {
    return proceed();
  }

  // Skip auth token refresh for prefetch requests.
  // Prefetch can consume the refresh token before the real navigation,
  // and browsers may not apply Set-Cookie headers from prefetch responses.
  if (
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("next-router-prefetch") !== null
  ) {
    return proceed();
  }

  // ── AUTH REFRESH ──────────────────────────────────────────────
  // Resolved BEFORE the beta gate (6 Sep 2026): a signed-in member logging in
  // from a new device must never meet the code wall. The wall is for
  // strangers, not for people who already hold an account.
  const { supabaseResponse, user, supabase } = await updateSession(request);

  // ── BETA GATE ─────────────────────────────────────────────────
  // Every route except public ones requires the beta access cookie, unless
  // the request already carries a session.
  const betaCookie = request.cookies.get("x-beta-access")?.value;
  const validCode = process.env.BETA_ACCESS_CODE;

  if (!user && (!betaCookie || betaCookie !== validCode)) {
    // Preserve the FULL original destination (path + query) so intent-carrying
    // links survive the gate — notably the buyer page's anonymous Join link
    // /login?intent=buy:challenge:<id>&returnTo=... Setting next to `pathname`
    // alone dropped the query, so after the code was entered the user landed on
    // a bare /login with the buy intent gone and the purchase flow dead-ended.
    // Build a clean /beta-access URL (not a clone of the original request,
    // which would also leak the original query as loose params on the gate URL).
    const url = new URL(inLanguage("/beta-access"), request.url);
    url.searchParams.set("next", inLanguage(pathname) + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // ── ROUTE PROTECTION ──────────────────────────────────────────
  // Unauthenticated users trying to access protected app routes
  if (
    !user &&
    (pathname.startsWith("/dashboard") ||
      // The founding network's directory and card editor (6 Sep 2026).
      pathname.startsWith("/network") ||
      pathname.startsWith("/onboarding") ||
      pathname.startsWith("/discover") ||
      pathname.startsWith("/sessions") ||
      pathname.startsWith("/checkout") ||
      pathname.startsWith("/creators") ||
      pathname.startsWith("/profile") ||
      // Participant home (Bundle 4.1) — lists "My programs" with door
      // into each cohort space. Seed of the post-pilot participant
      // dashboard (analytics, achievements, active purchases).
      pathname.startsWith("/me"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = inLanguage("/login");
    url.searchParams.set("next", inLanguage(pathname));
    return NextResponse.redirect(url);
  }

  // Authenticated users landing on /login → redirect to their home
  if (user && pathname.startsWith("/login")) {
    const { data: profile } = await supabase
      .from("app_profile")
      .select("role, display_name, workspace_enabled")
      .eq("id", user.id)
      .single();

    const url = request.nextUrl.clone();
    if (!profile?.display_name) {
      url.pathname = inLanguage("/onboarding");
    } else if (profile.role === "creator" || profile.role === "admin") {
      // Founding-community accounts (workspace not yet enabled) live on the
      // network page; the workspace opens when the founder flips the flag.
      url.pathname = inLanguage(profile.workspace_enabled ? "/dashboard" : "/network");
    } else {
      // Participant home (Bundle 4.1). /discover doesn't exist yet —
      // /me is the actual landing for participants.
      url.pathname = inLanguage("/me");
    }
    return NextResponse.redirect(url);
  }

  // Authenticated users who haven't completed onboarding
  if (
    user &&
    !pathname.startsWith("/onboarding") &&
    !pathname.startsWith("/login") &&
    !pathname.startsWith("/auth")
  ) {
    const onboarded = request.cookies.get("x-onboarded")?.value;
    if (!onboarded) {
      const { data: profile } = await supabase
        .from("app_profile")
        .select("display_name")
        .eq("id", user.id)
        .single();

      if (!profile?.display_name) {
        const url = request.nextUrl.clone();
        url.pathname = inLanguage("/onboarding");
        return NextResponse.redirect(url);
      }

      // Mark as onboarded to skip future DB checks
      supabaseResponse.cookies.set("x-onboarded", "1", {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
  }

  // The session helper's response carries the refreshed auth cookies (and
  // x-onboarded above); they are copied onto the response that serves the page.
  return proceed(supabaseResponse);
}

export const config = {
  matcher: [
    // Static assets never meet the wall. Fonts were missing here, so every
    // anonymous visitor (the landing, the invite door) got the fallback
    // face: the woff2 request was redirected to /beta-access (found 9 Sep).
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2|woff|ttf|ico)$).*)",
  ],
};
