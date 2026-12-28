import { Link } from "wouter";
import { useAuth } from "@/_core/useAuth";
import { useMe } from "@/components/Shell";

export default function Home() {
  const { user } = useAuth();
  const me = useMe();
  const actor = me.data?.actor;
  const go = actor?.kind === "member" ? "/m" : actor?.kind === "staff" ? (actor.role === "owner" ? "/o" : "/s") : null;

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">IH</span>
            <span className="display text-xl">Iron House Gym</span>
          </div>
          {user ? (
            <Link to={go ?? "/login"} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              Open app
            </Link>
          ) : (
            <Link to="/login" className="rounded-md border border-border px-4 py-2 text-sm">
              Log in
            </Link>
          )}
        </div>

        <section className="mt-16 max-w-2xl">
          <p className="text-xs uppercase tracking-[0.2em] text-primary">Retention system · Tier-2 India</p>
          <h1 className="mt-3 text-5xl leading-[1.05] sm:text-6xl">
            Members who stop coming, <span className="text-primary">caught early.</span>
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            QR attendance, fair streaks, timely renewals and transparent add-ons — one mobile-first app for the member,
            the front desk and the owner.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/login" className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
              Log in to the demo
            </Link>
            <Link to="/signup" className="rounded-lg border border-border px-5 py-3 text-sm">
              Create an account
            </Link>
          </div>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          {[
            { t: "Member", d: "Check in with a rotating QR, see your streak, renew in three taps, pick add-ons only if you want them.", to: "/login" },
            { t: "Front desk", d: "Today's check-ins, assisted check-in with a mandatory reason, and the no-show call list.", to: "/login" },
            { t: "Owner", d: "Actionable dashboard: red list, renewals due, payment verification, plans, stock and audit log.", to: "/login" },
          ].map((c) => (
            <div key={c.t} className="rounded-xl border border-border bg-card p-5">
              <div className="display text-2xl">{c.t}</div>
              <p className="mt-2 text-sm text-muted-foreground">{c.d}</p>
            </div>
          ))}
        </section>

        <section className="mt-12 rounded-xl border border-border bg-card p-5">
          <div className="text-sm font-medium">Demo accounts (dev seed)</div>
          <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
            <div><span className="text-foreground">Owner</span><br />owner@ironhouse.in</div>
            <div><span className="text-foreground">Front desk</span><br />desk@ironhouse.in</div>
            <div><span className="text-foreground">Member</span><br />member@ironhouse.in</div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Password for all three: gym12345</p>
        </section>

        <p className="mt-10 text-xs text-muted-foreground">
          Payments are simulated. No card or UPI details are stored. Not medical or transformation advice.
        </p>
      </div>
    </div>
  );
}
