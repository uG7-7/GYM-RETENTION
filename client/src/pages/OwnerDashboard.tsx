import { trpc } from "@/_core/trpc";
import { Shell, Card, Stat, Loading, Empty, Badge, inr, fmtDate, fmtDateTime } from "@/components/Shell";
import { Link } from "wouter";

export default function OwnerDashboard() {
  const dash = trpc.owner.dashboard.useQuery();
  const red = trpc.owner.redList.useQuery();
  const summary = trpc.owner.dailySummary.useQuery();
  const dq = trpc.owner.dataQuality.useQuery();
  const scan = trpc.owner.runNoShowScan.useMutation();
  const remind = trpc.owner.runReminders.useMutation();
  const utils = trpc.useUtils();

  if (dash.isLoading) return <Shell title="Owner dashboard"><Loading /></Shell>;
  const d = dash.data!;

  return (
    <Shell title="Owner dashboard" sub="Actionable lists first — what needs a call today.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Active members" value={d.activeMembers} />
        <Stat label="Today's check-ins" value={d.todayCheckIns} />
        <Stat label="7-day active" value={d.weekActive} />
        <Stat label="Open no-show cases" value={d.openCases} />
        <Stat label="Returned (7d)" value={d.returnedMembers} />
        <Stat label="Renewals due (7d)" value={d.renewalsDue} />
        <Stat label="Renewal collection (MTD)" value={inr(d.renewalCollection)} />
        <Stat label="Add-on revenue (MTD)" value={inr(d.addonRevenue)} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={async () => {
            await scan.mutateAsync();
            await utils.owner.redList.invalidate();
            await utils.owner.dashboard.invalidate();
          }}
          disabled={scan.isPending}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {scan.isPending ? "Scanning…" : "Run no-show scan"}
        </button>
        <button
          onClick={async () => {
            await remind.mutateAsync();
            await utils.owner.dashboard.invalidate();
          }}
          disabled={remind.isPending}
          className="rounded-lg border border-border px-4 py-2 text-sm"
        >
          {remind.isPending ? "Queueing…" : "Run renewal reminders"}
        </button>
        {scan.data && <span className="self-center text-xs text-muted-foreground">Opened {scan.data.opened} case(s)</span>}
        {remind.data && (
          <span className="self-center text-xs text-muted-foreground">
            Queued {remind.data.queued}, opted-out {remind.data.skipped}
          </span>
        )}
      </div>

      <h2 className="mt-8 text-xl">Red list — absent members</h2>
      <p className="text-sm text-muted-foreground">Paused, frozen, expired and cancelled memberships are excluded.</p>
      <div className="mt-3 space-y-2">
        {red.isLoading ? (
          <Loading />
        ) : red.data && red.data.length > 0 ? (
          red.data.map((r) => (
            <Card key={r.caseId}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-base font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.phone} · {r.plan} · expires {fmtDate(r.expiry)} · trainer {r.trainer}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Last check-in {r.lastCheckIn ? fmtDateTime(r.lastCheckIn) : "never"} ·{" "}
                    <span className="text-amber-300">{r.absentDays} days absent</span>
                  </div>
                  {r.lastFollowUp && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      Last follow-up: {r.lastFollowUp.outcome} on {fmtDate(r.lastFollowUp.at)}
                      {r.lastFollowUp.nextActionDate ? ` · next ${fmtDate(r.lastFollowUp.nextActionDate)}` : ""}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`tel:${r.phone}`} className="rounded-lg border border-border px-3 py-1.5 text-xs">Call</a>
                  <a
                    href={`https://wa.me/91${r.phone}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-border px-3 py-1.5 text-xs"
                  >
                    WhatsApp
                  </a>
                  <Link to="/o/followups" className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
                    Mark outcome
                  </Link>
                </div>
              </div>
            </Card>
          ))
        ) : (
          <Empty title="No open no-show cases" body="Run the no-show scan to check members who have crossed the threshold." />
        )}
      </div>

      <h2 className="mt-8 text-xl">Daily owner summary</h2>
      {summary.data && (
        <Card className="mt-3">
          <div className="text-xs text-muted-foreground">{summary.data.date}</div>
          <div className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><div className="text-muted-foreground">Check-ins</div><div className="num text-xl">{summary.data.checkIns}</div></div>
            <div><div className="text-muted-foreground">New risk cases</div><div className="num text-xl">{summary.data.newRiskCases}</div></div>
            <div><div className="text-muted-foreground">Follow-ups</div><div className="num text-xl">{summary.data.followUps}</div></div>
            <div><div className="text-muted-foreground">Renewals</div><div className="num text-xl">{summary.data.renewals} · {inr(summary.data.renewalAmount)}</div></div>
          </div>
        </Card>
      )}

      <h2 className="mt-8 text-xl">Data-quality alerts</h2>
      <div className="mt-3 space-y-2">
        {dq.data && dq.data.length > 0 ? (
          dq.data.map((a, i) => (
            <Card key={i} className="flex items-center justify-between py-3">
              <span className="text-sm">{a.message}</span>
              <Badge tone="warn">{a.kind}</Badge>
            </Card>
          ))
        ) : (
          <Card className="text-sm text-muted-foreground">No data-quality issues found.</Card>
        )}
      </div>
    </Shell>
  );
}
