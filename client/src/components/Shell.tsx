import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/_core/useAuth";
import { trpc } from "@/_core/trpc";
import { cn } from "@/lib/utils";

export function useMe() {
  return trpc.me.useQuery();
}

export function Shell({ children, title, sub }: { children: ReactNode; title?: string; sub?: string }) {
  const { user, logout } = useAuth();
  const me = useMe();
  const [loc] = useLocation();
  const actor = me.data?.actor;

  const nav =
    actor?.kind === "member"
      ? [
          { to: "/m", label: "Home" },
          { to: "/m/checkin", label: "Check-in" },
          { to: "/m/attendance", label: "History" },
          { to: "/m/streak", label: "Streak" },
          { to: "/m/renew", label: "Renew" },
          { to: "/m/addons", label: "Add-ons" },
          { to: "/m/settings", label: "Settings" },
        ]
      : actor?.kind === "staff" && actor.role === "owner"
        ? [
            { to: "/o", label: "Dashboard" },
            { to: "/o/members", label: "Members" },
            { to: "/o/followups", label: "Follow-ups" },
            { to: "/o/renewals", label: "Renewals" },
            { to: "/o/plans", label: "Plans" },
            { to: "/o/addons", label: "Add-ons" },
            { to: "/o/staff", label: "Staff" },
            { to: "/o/settings", label: "Settings" },
            { to: "/o/audit", label: "Audit" },
          ]
        : actor?.kind === "staff"
          ? [
              { to: "/s", label: "Front desk" },
              { to: "/o/members", label: "Members" },
              { to: "/o/followups", label: "Follow-ups" },
            ]
          : [];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              IH
            </span>
            <span className="display text-lg leading-none">Iron House</span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            {user ? (
              <>
                <span className="hidden text-muted-foreground sm:inline">{actor?.name ?? user.name ?? user.email}</span>
                <button
                  onClick={() => logout()}
                  className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login" className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                Log in
              </Link>
            )}
          </div>
        </div>
        {nav.length > 0 && (
          <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
            {nav.map((n) => {
              const active = loc === n.to || (n.to !== "/m" && n.to !== "/o" && loc.startsWith(n.to));
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors",
                    active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 pb-24">
        {title && (
          <div className="mb-5">
            <h1 className="text-3xl leading-tight sm:text-4xl">{title}</h1>
            {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border bg-card p-4", className)}>{children}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="num mt-1 text-2xl font-semibold text-foreground">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
      <div className="display text-xl">{title}</div>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="animate-pulse rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">{label}</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive-foreground">
      {message}
    </div>
  );
}

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "good" | "warn" | "bad" }) {
  const tones = {
    muted: "bg-secondary text-secondary-foreground",
    good: "bg-primary/15 text-primary",
    warn: "bg-amber-400/15 text-amber-300",
    bad: "bg-destructive/20 text-red-300",
  };
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function inr(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

export function fmtDate(v: string | Date | null | undefined) {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateTime(v: string | Date | null | undefined) {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
