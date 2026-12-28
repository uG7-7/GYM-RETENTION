import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge, fmtDate } from "@/components/Shell";

export default function MemberStreak() {
  const q = trpc.member.streak.useQuery();
  if (q.isLoading) return <Shell title="Streak"><Loading /></Shell>;
  const d = q.data!;
  const m = d.member;
  return (
    <Shell title="Streak rules" sub="Fair by design — rest days and approved pauses don't break it.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Your mode</div>
          <div className="display mt-1 text-2xl">{m.streakMode === "planned" ? "Planned-visit streak" : "Weekly goal"}</div>
          <p className="mt-2 text-sm text-muted-foreground">
            {m.streakMode === "planned"
              ? "You set the days you plan to come. Missing an unplanned day never breaks the streak."
              : `Hit ${m.weeklyGoal} visits in a week to keep the streak. Rest days are yours to choose.`}
          </p>
        </Card>
        <Card>
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Approved pause</div>
          <div className="mt-1 text-sm">
            {d.membership?.status === "paused" ? (
              <Badge tone="warn">Paused until {fmtDate(d.membership.pauseEnd)}</Badge>
            ) : (
              <span className="text-muted-foreground">No active pause. Ask the front desk to pause for travel or injury.</span>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Paused weeks are excluded from the streak and from no-show scans.</p>
        </Card>
      </div>

      <h2 className="mt-6 text-xl">Last 12 weeks</h2>
      <div className="mt-3 space-y-2">
        {d.weeks.length === 0 ? (
          <Card className="text-sm text-muted-foreground">No weeks recorded yet.</Card>
        ) : (
          d.weeks.map((w) => (
            <Card key={w.id} className="flex items-center justify-between py-3">
              <div>
                <div className="text-sm">Week of {fmtDate(w.weekStart)}</div>
                <div className="text-xs text-muted-foreground">
                  {w.visits} / {w.goal} visits {w.paused ? "· paused" : ""}
                </div>
              </div>
              <Badge tone={w.visits >= w.goal ? "good" : "muted"}>{w.visits >= w.goal ? "Goal met" : "In progress"}</Badge>
            </Card>
          ))
        )}
      </div>
    </Shell>
  );
}
