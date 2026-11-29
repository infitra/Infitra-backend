import Link from "next/link";

/**
 * The cream-theme auth card and its form parts, shared by the password
 * reset pages (29 Nov 2026). Same look as the sign-in card: white card on
 * the wave, white-on-slate inputs, orange primary button, cyan links.
 */

export const inputClass =
  "w-full px-4 py-3 rounded-xl text-sm focus:outline-none transition-colors";
export const inputStyle: React.CSSProperties = {
  backgroundColor: "rgba(255,255,255,0.78)",
  border: "1px solid rgba(15,34,41,0.15)",
  color: "#0F2229",
};
export const labelClass =
  "block text-[10px] font-bold uppercase tracking-wider mb-2 font-headline";
export const labelStyle: React.CSSProperties = { color: "rgba(15,34,41,0.55)" };

export const primaryButtonClass =
  "w-full mt-2 py-3.5 rounded-full text-white text-sm font-headline transition-transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100";
export const primaryButtonStyle: React.CSSProperties = {
  backgroundColor: "#FF6130",
  fontWeight: 700,
  boxShadow: "0 4px 14px rgba(255,97,48,0.35), 0 2px 6px rgba(255,97,48,0.20)",
};

export function AuthCard({
  title,
  lead,
  children,
}: {
  title: string;
  lead: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="rounded-3xl p-8 md:p-10"
      style={{
        backgroundColor: "rgba(255,255,255,0.85)",
        border: "1px solid rgba(15,34,41,0.08)",
        boxShadow: "0 16px 48px rgba(15,34,41,0.06)",
      }}
    >
      <h1
        className="text-2xl font-headline tracking-tight mb-2"
        style={{ color: "#0F2229", fontWeight: 700, letterSpacing: "-0.02em" }}
      >
        {title}
      </h1>
      <p className="text-sm mb-8 leading-relaxed" style={{ color: "#64748b" }}>
        {lead}
      </p>
      {children}
    </div>
  );
}

export function AuthError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mb-6 p-3 rounded-xl"
      style={{
        backgroundColor: "rgba(255,97,48,0.10)",
        border: "1px solid rgba(255,97,48,0.30)",
      }}
    >
      <p className="text-sm" style={{ color: "#FF6130" }}>
        {message}
      </p>
    </div>
  );
}

export function BackToSignIn() {
  return (
    <p className="text-center text-xs mt-6">
      <Link
        href="/login"
        className="hover:opacity-80"
        style={{ color: "#0891b2", fontWeight: 700 }}
      >
        Back to sign in
      </Link>
    </p>
  );
}
