"use client";

import { useState, useTransition } from "react";
import { formatMoney, formatMajor } from "@/lib/money";
import { useRouter } from "next/navigation";
import {
  anonymizeUser,
  setApplicationStatus,
  regrantTx,
  resendReceipt,
  forceEndSession,
  setWorkspaceEnabled,
  setAnnounceOk,
  mintCreatorInvite,
} from "./actions";

/**
 * Founder-only operations board. Plain and functional on purpose: tables,
 * numbers, buttons. All data arrives pre-loaded from the server page; every
 * action re-validates /admin so the board refreshes after each mutation.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type J = any;

const INK = "#0F2229";
const MUT = "#475569";
const OK = "#0a7a4b";
const BAD = "#b42318";
const WARN = "#b45309";

// Supabase Free plan database limit. It changes with the plan: update it on
// the Pro flip (29 Nov 2026, after pg_cron history pushed us past it). The
// storage line turns amber at 60% (300 MB) and red at 80% (400 MB) of it.
const DB_LIMIT_MB = 500;

const mb = (bytes: number | null | undefined) => {
  if (bytes == null) return "–";
  const v = Number(bytes) / (1024 * 1024);
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} MB`;
};

const chf = (cents: number | null | undefined) =>
  cents == null ? "–" : formatMoney(Number(cents));

// Device timezone on purpose (founder call): the board is read wherever
// the founder happens to be, unlike session times which pin a zone.
const dt = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-CH", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "–";

const TABS = ["Pulse", "Money", "Payouts", "People", "Applications", "Experiences", "Log"] as const;
type Tab = (typeof TABS)[number];

export function AdminShell(props: {
  pulse: J;
  money: J;
  payouts: J;
  people: J;
  applications: J;
  experiences: J;
  log: J;
  invites: J;
}) {
  const [tab, setTab] = useState<Tab>("Pulse");
  const [busy, startTransition] = useTransition();
  // A notice is one line of text plus, for the invite mint, the join link
  // on its own with a copy button. It stays until dismissed.
  const [notice, setNotice] = useState<{ text: string; link?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  const run = (label: string, fn: () => Promise<{ ok: boolean; error?: string; detail?: unknown }>) => {
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      const d = res.detail as Record<string, unknown> | undefined;
      const link = d && typeof d.url === "string" ? d.url : undefined;
      const rest = d && !link ? " · " + JSON.stringify(d).slice(0, 200) : "";
      setCopied(false);
      setNotice(
        res.ok
          ? { text: `${label}: done${rest}`, link }
          : { text: `${label} FAILED: ${res.error}` }
      );
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen px-4 py-6 md:px-8" style={{ backgroundColor: "#F2EFE8", color: INK }}>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-baseline justify-between flex-wrap gap-2 mb-5">
          <h1 className="text-2xl font-headline" style={{ fontWeight: 700 }}>
            INFITRA · Admin
          </h1>
          <span className="text-xs flex items-center gap-3" style={{ color: MUT }}>
            All actions are audited. Times in your local timezone.
            <a href="/dashboard" className="underline">Back to workspace</a>
          </span>
        </div>

        <div className="flex gap-1.5 flex-wrap mb-5">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="px-3.5 py-1.5 rounded-full text-sm font-headline"
              style={{
                fontWeight: 600,
                backgroundColor: tab === t ? INK : "rgba(15,34,41,0.06)",
                color: tab === t ? "#fff" : INK,
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {notice && (
          <div
            className="mb-4 px-3 py-2 rounded-lg text-sm"
            style={{
              backgroundColor: notice.text.includes("FAILED") ? "rgba(180,35,24,0.08)" : "rgba(10,122,75,0.08)",
              color: notice.text.includes("FAILED") ? BAD : OK,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div>{notice.text}</div>
                {notice.link && (
                  <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                    <code className="text-xs break-all select-all" style={{ color: INK }}>
                      {notice.link}
                    </code>
                    <button
                      type="button"
                      className="text-xs px-2 py-0.5 rounded border cursor-pointer"
                      style={{ borderColor: "rgba(15,34,41,0.2)", color: INK, backgroundColor: "white" }}
                      onClick={() => {
                        navigator.clipboard.writeText(notice.link!).then(() => setCopied(true));
                      }}
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss"
                className="text-base leading-none cursor-pointer"
                style={{ color: MUT }}
                onClick={() => setNotice(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}
        {busy && <div className="mb-4 text-sm" style={{ color: MUT }}>Working…</div>}

        {tab === "Pulse" && <Pulse pulse={props.pulse} />}
        {tab === "Money" && <Money money={props.money} run={run} />}
        {tab === "Payouts" && <Payouts payouts={props.payouts} />}
        {tab === "People" && <People people={props.people} invites={props.invites} run={run} />}
        {tab === "Applications" && <Applications data={props.applications} run={run} />}
        {tab === "Experiences" && <Experiences data={props.experiences} run={run} />}
        {tab === "Log" && <Log log={props.log} />}
      </div>
    </div>
  );
}

/* ---------- shared bits ---------- */

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl p-4 mb-4" style={{ backgroundColor: "#fff", border: "1px solid rgba(15,34,41,0.08)" }}>
      <h2 className="text-sm font-headline uppercase tracking-wider mb-3" style={{ fontWeight: 700, color: MUT }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className="text-left px-2 py-1.5 whitespace-nowrap" style={{ color: MUT, fontWeight: 600, borderBottom: "1px solid rgba(15,34,41,0.12)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td className="px-2 py-2 text-sm" style={{ color: MUT }} colSpan={head.length}>Nothing here.</td></tr>
          )}
          {rows.map((r, i) => (
            <tr key={i} style={{ borderBottom: "1px solid rgba(15,34,41,0.05)" }}>
              {r.map((c, j) => (
                <td key={j} className="px-2 py-1.5 align-top whitespace-nowrap">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tile({ label, value, alarm }: { label: string; value: string | number; alarm?: boolean }) {
  return (
    <div className="rounded-xl px-4 py-3" style={{ backgroundColor: alarm ? "rgba(180,35,24,0.08)" : "#fff", border: `1px solid ${alarm ? "rgba(180,35,24,0.35)" : "rgba(15,34,41,0.08)"}` }}>
      <div className="text-[11px] uppercase tracking-wider" style={{ color: alarm ? BAD : MUT, fontWeight: 600 }}>{label}</div>
      <div className="text-xl font-headline" style={{ fontWeight: 700, color: alarm ? BAD : INK }}>{value}</div>
    </div>
  );
}

function ActionBtn({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className="px-2.5 py-1 rounded-md text-xs font-headline"
      style={{ fontWeight: 600, backgroundColor: danger ? "rgba(180,35,24,0.08)" : "rgba(15,34,41,0.06)", color: danger ? BAD : INK, border: `1px solid ${danger ? "rgba(180,35,24,0.3)" : "rgba(15,34,41,0.12)"}` }}
    >
      {label}
    </button>
  );
}

/* ---------- Pulse ---------- */

const DOMAINS: { key: string; label: string }[] = [
  { key: "money", label: "Money" },
  { key: "live", label: "Live" },
  { key: "comms", label: "Email" },
  { key: "jobs", label: "Jobs" },
  { key: "accounts", label: "Accounts" },
];

function HealthTile({ label, failing }: { label: string; failing: number }) {
  const ok = failing === 0;
  return (
    <div
      className="rounded-xl px-4 py-3"
      style={{
        backgroundColor: ok ? "rgba(10,122,75,0.08)" : "rgba(180,35,24,0.10)",
        border: `1px solid ${ok ? "rgba(10,122,75,0.30)" : "rgba(180,35,24,0.45)"}`,
      }}
    >
      <div className="text-[11px] uppercase tracking-wider" style={{ color: ok ? OK : BAD, fontWeight: 600 }}>
        {label}
      </div>
      <div className="text-xl font-headline" style={{ fontWeight: 700, color: ok ? OK : BAD }}>
        {ok ? "OK" : `${failing} issue${failing === 1 ? "" : "s"}`}
      </div>
    </div>
  );
}

function Pulse({ pulse }: { pulse: J }) {
  const checks: J[] = pulse?.checks ?? [];
  const counts = pulse?.counts ?? {};
  const cron: J[] = pulse?.cron ?? [];
  const edge: J[] = pulse?.edge_calls_24h ?? [];
  const failedEmails: J[] = pulse?.outbox_failed_rows ?? [];
  const receiptsHistorical = pulse?.receipts_missing_historical ?? 0;
  const storage = pulse?.storage ?? {};
  const dbShare = Number(storage.db_bytes ?? 0) / (DB_LIMIT_MB * 1024 * 1024);
  const dbColor = dbShare >= 0.8 ? BAD : dbShare >= 0.6 ? WARN : OK;

  const red = checks.filter((c) => !c.ok);
  const failingByDomain = (d: string) => checks.filter((c) => c.domain === d && !c.ok).length;

  return (
    <>
      {/* Health tiles: green = the checks below were verified just now. */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <HealthTile label="Overall system" failing={red.length} />
        {DOMAINS.map((d) => (
          <HealthTile key={d.key} label={d.label} failing={failingByDomain(d.key)} />
        ))}
      </div>

      {/* Red checks first, loudly, with what-to-do. */}
      {red.length > 0 && (
        <Card title="NEEDS YOU — failing checks">
          <Table
            head={["Domain", "Check", "Count", "What it means"]}
            rows={red.map((c) => [
              c.domain,
              <strong key="l" style={{ color: BAD }}>{c.label}</strong>,
              <strong key="n" style={{ color: BAD }}>{c.count}</strong>,
              <span key="h" className="text-xs whitespace-normal">{c.hint}</span>,
            ])}
          />
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
        <Tile label="Participants" value={counts.participants ?? 0} />
        <Tile label="Experts" value={counts.experts ?? 0} />
        <Tile label="Signups 7d" value={counts.signups_7d ?? 0} />
        <Tile label="Live now" value={counts.live_now ?? 0} />
        <Tile label="Sessions next 7d" value={counts.sessions_upcoming_7d ?? 0} />
        <Tile label="Published experiences" value={counts.experiences_published ?? 0} />
      </div>

      {failedEmails.length > 0 && (
        <Card title="Failing emails">
          <Table
            head={["Kind", "To", "Attempts", "Last error", "Enqueued"]}
            rows={failedEmails.map((r) => [
              r.kind,
              r.to_email,
              r.attempts,
              <span key="e" className="text-xs" style={{ color: BAD }}>{r.last_error}</span>,
              dt(r.enqueued_at),
            ])}
          />
        </Card>
      )}

      <Card title="Cron heartbeat">
        <Table
          head={["Job", "Schedule", "Runs every", "Last status", "Last run", "Minutes ago"]}
          rows={cron.map((c) => [
            <span key="j" style={c.is_stale ? { color: BAD, fontWeight: 700 } : undefined}>
              {c.job}{c.is_stale ? " · STALE" : ""}
            </span>,
            <code key="s" className="text-xs">{c.schedule}</code>,
            c.expected_every_minutes >= 1440
              ? "day"
              : `${c.expected_every_minutes} min`,
            // A job not run yet only alarms once it misses its own window
            // (admin_pulse counts that from when it was scheduled).
            <span key="st" style={{ color: c.last_status === "succeeded" ? OK : c.last_status == null && !c.is_stale ? MUT : BAD, fontWeight: 600 }}>
              {c.last_status ?? (c.is_stale ? "never ran" : "not run yet")}
            </span>,
            dt(c.last_run_at),
            <span key="m" style={c.is_stale ? { color: BAD, fontWeight: 700 } : undefined}>
              {c.minutes_since_run ?? "–"}
            </span>,
          ])}
        />
        <p className="text-sm mt-3">
          <span style={{ color: dbColor, fontWeight: 700 }}>
            Database {mb(storage.db_bytes)} of {DB_LIMIT_MB} MB
          </span>
          <span className="text-xs" style={{ color: MUT }}>
            {" "}· scheduler history {mb(storage.cron_history_bytes)} · pg_net responses {mb(storage.http_responses_bytes)}
          </span>
        </p>
      </Card>

      {/* Full check list: green rows prove WHAT was verified, not just that
          nothing screamed. This is the anti-dead-spot view. */}
      <Card title={`All checks (${checks.length}) — verified on this page load`}>
        <Table
          head={["", "Domain", "Check", "What it watches"]}
          rows={checks.map((c) => [
            c.ok
              ? <span key="s" style={{ color: OK, fontWeight: 700 }}>✓</span>
              : <strong key="s" style={{ color: BAD }}>{c.count}</strong>,
            c.domain,
            <span key="l" style={!c.ok ? { color: BAD, fontWeight: 600 } : undefined}>{c.label}</span>,
            <span key="h" className="text-xs whitespace-normal" style={{ color: MUT }}>{c.hint}</span>,
          ])}
        />
        <p className="text-xs mt-3" style={{ color: MUT }}>
          Known limit: edge-function runtime errors live in the Supabase logs,
          not the database. Their consequences are what these checks catch
          (a dead webhook shows as &quot;webhook stuck&quot; or &quot;paid but no
          entitlement&quot;; a dead room-precreate shows as &quot;session imminent,
          no room&quot;).
          {receiptsHistorical > 0 &&
            ` · ${receiptsHistorical} pre-pipeline purchases without receipts are history, not an alarm.`}
        </p>
      </Card>

      <Card title="Edge calls · last 24h">
        <Table head={["Function", "Calls"]} rows={edge.map((e) => [e.fn, e.calls])} />
      </Card>
    </>
  );
}

/* ---------- Money ---------- */

function Money({ money, run }: { money: J; run: (l: string, fn: () => Promise<J>) => void }) {
  const t = money?.totals ?? {};
  const recent: J[] = money?.recent ?? [];
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Tile label="Gross · all time" value={chf(t.gross_all)} />
        <Tile label="Gross · 30d" value={chf(t.gross_30d)} />
        <Tile label="INFITRA cut · all" value={chf(t.platform_cut_all)} />
        <Tile label="Experts cut · all" value={chf(t.creator_cut_all)} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Tile label="Purchases" value={t.succeeded_count ?? 0} />
        <Tile label="Refunds" value={t.refunded_count ?? 0} alarm={(t.refunded_count ?? 0) > 0} />
        <Tile label="Refunded amount" value={chf(t.refunded_all)} />
        <Tile label="Gross · 7d" value={chf(t.gross_7d)} />
      </div>
      <Card title="Recent transactions (100)">
        <Table
          head={["When", "Buyer", "Target", "Amount", "Status", "Entitled", "Receipt", "Stripe", "Repair"]}
          rows={recent.map((r) => [
            dt(r.created_at),
            <span key="b" title={r.buyer_email}>{r.buyer_name ?? r.buyer_email ?? "?"}</span>,
            <span key="t" className="max-w-[16rem] truncate inline-block">{r.target_kind}: {r.target_title}</span>,
            chf(r.amount_gross_cents),
            <span key="s" style={{ color: r.status === "succeeded" ? OK : r.status === "refunded" ? BAD : MUT, fontWeight: 600 }}>{r.status}</span>,
            r.entitled == null ? "–" : r.entitled ? "✓" : <span key="e" style={{ color: BAD, fontWeight: 700 }}>MISSING</span>,
            r.receipt_sent ? "✓" : <span key="rc" style={{ color: BAD, fontWeight: 700 }}>no</span>,
            r.provider_payment_id ? (
              <a key="st" className="underline text-xs" href={`https://dashboard.stripe.com/payments/${r.provider_payment_id}`} target="_blank" rel="noreferrer">open</a>
            ) : "–",
            <span key="rep" className="flex gap-1">
              {r.status === "succeeded" && r.entitled === false && (
                <ActionBtn label="Re-grant" onClick={() => { if (confirm("Re-grant entitlements for this transaction?")) run("Re-grant", () => regrantTx(r.id)); }} />
              )}
              {r.status === "succeeded" && !r.receipt_sent && (
                <ActionBtn label="Re-send receipt" onClick={() => { if (confirm("Enqueue the receipt email again?")) run("Re-send receipt", () => resendReceipt(r.id)); }} />
              )}
            </span>,
          ])}
        />
      </Card>
    </>
  );
}

/* ---------- Payouts ---------- */

function Payouts({ payouts }: { payouts: J }) {
  const xs: J[] = payouts?.experiences ?? [];
  const hist: J[] = payouts?.payout_history ?? [];
  return (
    <>
      {xs.map((x) => {
        const cut = Number(x.creator_cut_cents ?? 0);
        return (
          <Card key={x.id} title={`${x.title} · ${x.status}`}>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
              <Tile label="Members" value={x.members} />
              <Tile label="Gross" value={chf(x.gross_cents)} />
              <Tile label="Experts cut" value={chf(x.creator_cut_cents)} />
              <Tile label="INFITRA cut" value={chf(x.platform_cut_cents)} />
              <Tile label="Refunds" value={x.refunded_count} alarm={x.refunded_count > 0} />
            </div>
            <Table
              head={["Expert", "Split %", "Amount owed"]}
              rows={[
                [x.owner_name + " (owner)", `${x.owner_percent}%`, chf(Math.round((cut * x.owner_percent) / 100))],
                ...(x.cohosts as J[]).map((ch) => [ch.name, `${ch.percent}%`, chf(Math.round((cut * ch.percent) / 100))]),
              ]}
            />
            <p className="text-xs mt-2" style={{ color: MUT }}>
              Payout window: within 14 days of the experience ending. Pay in the back half so refunds surface first.
            </p>
          </Card>
        );
      })}
      <Card title="Payout history (recorded)">
        <Table
          head={["When", "Expert", "Amount", "Note"]}
          rows={hist.map((h) => [dt(h.created_at), h.creator, formatMajor(h.amount, h.currency), h.note ?? "–"])}
        />
      </Card>
    </>
  );
}

/* ---------- People ---------- */

function People({ people, invites, run }: { people: J; invites: J; run: (l: string, fn: () => Promise<J>) => void }) {
  const [q, setQ] = useState("");
  const inviteRows: J[] = invites ?? [];
  const list: J[] = (people ?? []).filter((p: J) => {
    if (!q) return true;
    const hay = `${p.display_name ?? ""} ${p.username ?? ""} ${p.email ?? ""}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  const doAnonymize = (p: J) => {
    const typed = prompt(
      `This anonymizes "${p.display_name}" (${p.email}) permanently: profile scrubbed, content voice removed, login locked. Financial records stay (bookkeeping duty).\n\nType ANONYMIZE to confirm.`
    );
    if (typed !== "ANONYMIZE") return;
    const reason = prompt("Reason (goes to the audit log):") ?? "";
    run("Anonymize", () => anonymizeUser(p.id, reason));
  };

  // Accounts-lite (6 Sep 2026): the workspace opens in the anchor
  // conversation, never by itself. One click here, one line in the log.
  const doWorkspace = (p: J) => {
    const enabling = !p.workspace_enabled;
    const note =
      prompt(
        enabling
          ? `Open the workspace for "${p.display_name}"? They will be asked for their legal name on the first visit. Note for the log:`
          : `Close the workspace for "${p.display_name}"? Their card and account stay. Note for the log:`
      ) ?? null;
    if (note === null) return;
    run(enabling ? "Open workspace" : "Close workspace", () => setWorkspaceEnabled(p.id, enabling, note));
  };

  // Featuring in posts is part of the deal; this records a withdrawal
  // ("please stop posting my card") or lifts it again.
  const doPosts = (p: J) => {
    const off = p.announce_ok !== false;
    const note = prompt(
      off
        ? `Record that "${p.display_name}" withdrew from posts? Note for the log:`
        : `Allow posts about "${p.display_name}" again? Note for the log:`,
    );
    if (note === null) return;
    run(off ? "Posts withdrawn" : "Posts allowed", () => setAnnounceOk(p.id, !off, note));
  };

  const doMint = () => {
    // An expert's welcome email greets them by the first word of this note.
    const note = prompt("Who is this invite for? Full name first, an expert's welcome email greets them by it. (Goes to the log; the code is single-use, 60 days.)");
    if (note === null) return;
    run("Mint invite", () => mintCreatorInvite(note));
  };

  const isCreator = (p: J) => p.role === "creator" || p.role === "admin";
  // Signing up is not joining: the card is live only once they publish it.
  // card_was_live (the once-ever member welcome) tells withdrawn from never published.
  const cardState = (p: J): [string, string] =>
    p.community_visibility === "public" || p.community_visibility === "members"
      ? [p.community_visibility, OK]
      : p.card_was_live ? ["withdrawn", MUT] : ["pending", WARN];
  const card = (p: J) => {
    if (p.is_admin && p.community_visibility === "none") return "–";
    const [label, color] = cardState(p);
    return <span key="c" style={{ color }}>{label}</span>;
  };
  const redeemerCard = (id: string) => {
    const p = (people ?? []).find((x: J) => x.id === id);
    if (!p) return null;
    const [label, color] = cardState(p);
    return <span style={{ color }}> · card {label === "public" || label === "members" ? "live" : label}</span>;
  };

  return (
    <Card title={`People (${list.length})`}>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by name, username, email…"
          className="w-full md:w-96 px-3 py-1.5 rounded-lg text-sm"
          style={{ border: "1px solid rgba(15,34,41,0.15)", backgroundColor: "#fff" }}
        />
        <ActionBtn label="Mint expert invite" onClick={doMint} />
        <span className="text-xs" style={{ color: MUT }}>
          The notice above shows the code and the join URL; paste it into the You&apos;re-in message.
        </span>
      </div>
      <Table
        head={["Joined", "Name", "Email", "Role", "Type", "Workspace", "Card", "Purchases", "Memberships", "Terms", "Banned", ""]}
        rows={list.map((p) => [
          dt(p.created_at),
          <span key="n" title={isCreator(p) ? `Brings: ${p.brings ?? "–"}\nNext to them: ${p.seeks ?? "–"}\nPosts: ${p.announce_ok ? "ok" : "withdrawn"}` : ""}>{p.display_name ?? "–"}{p.is_admin ? " ★" : ""}{p.is_founding_expert ? " ⚑" : ""}</span>,
          p.email ?? "–",
          p.role,
          isCreator(p) ? p.entity_type ?? "expert" : "–",
          isCreator(p) ? (
            <span key="w" style={{ color: p.workspace_enabled ? OK : MUT }}>
              {p.workspace_enabled ? "open" : "closed"}
            </span>
          ) : (
            "–"
          ),
          isCreator(p) ? card(p) : "–",
          p.purchases,
          p.memberships,
          p.terms_version ? `v${p.terms_version}` : "–",
          p.banned_until ? <span key="b" style={{ color: BAD }}>yes</span> : "–",
          <span key="acts" className="inline-flex gap-1.5">
            {isCreator(p) && !p.is_admin && (
              <ActionBtn label={p.workspace_enabled ? "Close workspace" : "Open workspace"} onClick={() => doWorkspace(p)} />
            )}
            {isCreator(p) && !p.is_admin && p.community_visibility === "public" && (
              <ActionBtn label={p.announce_ok === false ? "Posts on" : "Posts off"} onClick={() => doPosts(p)} />
            )}
            {p.is_admin ? null : <ActionBtn label="Anonymize" danger onClick={() => doAnonymize(p)} />}
          </span>,
        ])}
      />
      <div className="mt-6">
        <h3 className="text-sm font-headline mb-2" style={{ fontWeight: 700 }}>
          Expert invites ({inviteRows.length})
        </h3>
        <Table
          head={["Minted", "For", "Code", "Join link", "Redeemed by", "Expires"]}
          rows={inviteRows.map((i) => [
            dt(i.created_at),
            i.note ?? "–",
            <code key="c" style={{ fontSize: 12 }}>{i.code}</code>,
            i.redeemed_at || i.revoked ? (
              "–"
            ) : (
              <code key="u" style={{ fontSize: 11 }}>{`https://www.infitra.fit/join-as-expert?code=${i.code}`}</code>
            ),
            i.redeemed_at ? (
              <span key="r"><span style={{ color: OK }}>{i.redeemed_name ?? "yes"} · {dt(i.redeemed_at)}</span>{redeemerCard(i.redeemed_by)}</span>
            ) : i.revoked ? (
              <span key="r" style={{ color: BAD }}>revoked</span>
            ) : (
              <span key="r" style={{ color: MUT }}>open</span>
            ),
            dt(i.expires_at),
          ])}
        />
      </div>
    </Card>
  );
}

/* ---------- Applications ---------- */

// Must match app_pilot_application_status_check in the DB exactly.
const APP_STATUSES = ["new", "contacted", "accepted", "declined"];

function Applications({ data, run }: { data: J; run: (l: string, fn: () => Promise<J>) => void }) {
  const apps: J[] = data?.applications ?? [];
  const waitlist: J[] = data?.waitlist ?? [];
  return (
    <>
      <Card title={`Pilot applications (${apps.length})`}>
        <Table
          head={["When", "Name", "Type", "Email", "Expertise", "Audience", "Partner", "Status", "Set status"]}
          rows={apps.map((a) => [
            dt(a.created_at),
            a.name,
            a.applicant_type ?? "expert",
            a.email,
            <span key="x" className="max-w-[14rem] truncate inline-block" title={a.expertise ?? ""}>{a.expertise}</span>,
            a.audience_size_range ?? "–",
            a.has_partner ? "yes" : "no",
            <strong key="s">{a.status ?? "new"}</strong>,
            <span key="set" className="flex gap-1">
              {APP_STATUSES.filter((s) => s !== (a.status ?? "new")).map((s) => (
                <ActionBtn key={s} label={s} onClick={() => run(`Status → ${s}`, () => setApplicationStatus(a.id, s))} />
              ))}
            </span>,
          ])}
        />
      </Card>
      <Card title={`Participant waitlist (${waitlist.length})`}>
        <Table head={["When", "Email", "Source"]} rows={waitlist.map((w) => [dt(w.created_at), w.email, w.source ?? "–"])} />
      </Card>
    </>
  );
}

/* ---------- Experiences ---------- */

function Experiences({ data, run }: { data: J; run: (l: string, fn: () => Promise<J>) => void }) {
  const xs: J[] = data ?? [];
  return (
    <>
      {xs.map((x) => (
        <Card key={x.id} title={`${x.title} · ${x.status} · ${x.owner_name}`}>
          <div className="text-xs mb-2" style={{ color: MUT }}>
            {x.start_date ?? "?"} → {x.end_date ?? "?"} · {x.members} members · {chf(x.gross_cents)} gross
          </div>
          <Table
            head={["Session", "Start", "Min", "Status", "Room", "Live state", ""]}
            rows={(x.sessions as J[]).map((s) => {
              const live = s.started_at && !s.ended_at;
              return [
                <span key="t" className="max-w-[16rem] truncate inline-block">{s.title}</span>,
                dt(s.start_time),
                s.duration_minutes,
                s.status,
                s.has_room ? "✓" : "–",
                live ? <strong key="l" style={{ color: BAD }}>LIVE</strong> : s.ended_at ? "ended" : "upcoming",
                live ? (
                  <ActionBtn key="e" label="Force end" danger onClick={() => { if (confirm(`Force-end "${s.title}"? Participants are dropped into the reflection flow.`)) run("Force end", () => forceEndSession(s.id)); }} />
                ) : null,
              ];
            })}
          />
        </Card>
      ))}
    </>
  );
}

/* ---------- Log ---------- */

function Log({ log }: { log: J }) {
  const rows: J[] = log ?? [];
  return (
    <Card title="Admin action log">
      <Table
        head={["When", "Admin", "Action", "Target", "Detail"]}
        rows={rows.map((l) => [
          dt(l.created_at),
          l.admin_name,
          <strong key="a">{l.action}</strong>,
          <code key="t" className="text-xs">{l.target ?? "–"}</code>,
          <code key="d" className="text-xs max-w-[20rem] truncate inline-block">{l.detail ? JSON.stringify(l.detail) : "–"}</code>,
        ])}
      />
    </Card>
  );
}
