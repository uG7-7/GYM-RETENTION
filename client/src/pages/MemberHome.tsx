import { Link } from "wouter";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, ErrorBox, Badge, inr, fmtDate, fmtDateTime } from "@/components/Shell";

export default function MemberHome() {
  const q = trpc.member.home.useQuery();
  if (q.isLoading) return <Shell title="Home"><Loading /></Shell>;
  if (q.error) return <Shell title="Home"><ErrorBox message={q.error.message} /></Shell>;
  const d = q.data!;
  const m = d.member;
  const ms = d.membership;
  const streak = d.streak;
  const visits = streak?.visits ?? 0;
  const goal = m.weeklyGoal;

  return (
    <Shell title={`Namaste, ${m.name.split(" ")[0]}`} sub="Aaj ka plan — check in, stay on streak.">
      {d.showReminder && (
        <Link to="/m/renew" className="mb-4 block rounded-xl border border-primary/40 bg-primary/10 p-4">
          <div className="text-sm font-medium text-primary">
            Renewal reminder — {d.daysLeft} day{d.daysLeft === 1 ? "" : "s"} left
          </div>
          <div className="text-sm text-muted-foreground">Tap to see 3, 6 and 12-month options.</div>
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Membership</div>
            {ms ? <Badge tone={ms.status === "active" ? "good" : "warn"}>{ms.status}</Badge> : <Badge tone="bad">none</Badge>}
          </div>
          <div className="display mt-2 text-3xl">{d.plan?.name ?? "—"}</div>
          <div className="mt-1 text-sm text-muted-foreground">
            Expires <span className="text-foreground">{fmtDate(ms?.expiryDate)}</span>
            {d.daysLeft !== null && <> · {d.daysLeft} days left</>}
          </div>
          <div className="mt-3 text-sm text-muted-foreground">Paid {inr(ms?.pricePaid ?? 0)}</div>
        </Card>

        <Card>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">This week</div>
          <div className="mt-2 flex items-end gap-2">
            <span className="num display text-4xl">{visits}</span>
            <span className="pb-1 text-sm text-muted-foreground">/ {goal} visits</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (visits / goal) * 100)}%` }} />
          </div>
          <div className="mt-2 text-sm text-muted-foreground">
            Current streak <span className="text-foreground">{streak?.currentStreak ?? 0} weeks</span> · Best {streak?.bestStreak ?? 0}
          </div>
        </Card>
      </div>

      <Link
        to="/m/checkin"
        className="mt-4 flex items-center justify-between rounded-xl bg-primary p-5 text-primary-foreground"
      >
        <div>
          <div className="display text-2xl">Scan & check in</div>
          <div className="text-sm opacity-80">One tap at the gym door</div>
        </div>
        <span className="text-3xl">→</span>
      </Link>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { to: "/m/attendance", t: "History" },
          { to: "/m/streak", t: "Streak rules" },
          { to: "/m/renew", t: "Renew" },
          { to: "/m/addons", t: "Add-ons" },
        ].map((x) => (
          <Link key={x.to} to={x.to} className="rounded-xl border border-border bg-card p-4 text-sm hover:bg-accent">
            {x.t}
          </Link>
        ))}
      </div>

      <Card className="mt-4">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Last check-in</div>
        <div className="mt-1 text-sm">{d.lastCheckIn ? fmtDateTime(d.lastCheckIn.checkedInAt) : "No check-ins yet"}</div>
      </Card>
    </Shell>
  );
}
