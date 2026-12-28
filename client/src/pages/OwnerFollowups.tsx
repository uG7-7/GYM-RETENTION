import { useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, fmtDate } from "@/components/Shell";

const OUTCOMES = [
  { v: "will_return", l: "Will return" },
  { v: "injured", l: "Injured" },
  { v: "travelling", l: "Travelling" },
  { v: "timing", l: "Timing issue" },
  { v: "unhappy", l: "Unhappy" },
  { v: "no_response", l: "No response" },
  { v: "cancelled", l: "Cancelled" },
] as const;

export default function OwnerFollowups() {
  const red = trpc.owner.redList.useQuery();
  const add = trpc.owner.addFollowUp.useMutation();
  const utils = trpc.useUtils();
  const [openId, setOpenId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string>("will_return");
  const [note, setNote] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(caseId: string, memberId: string) {
    setErr(null);
    setMsg(null);
    try {
      await add.mutateAsync({
        caseId,
        memberId,
        outcome: outcome as (typeof OUTCOMES)[number]["v"],
        note: note || undefined,
        nextActionDate: nextDate || undefined,
      });
      setMsg("Follow-up recorded.");
      setOpenId(null);
      setNote("");
      setNextDate("");
      await utils.owner.redList.invalidate();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <Shell title="Follow-ups" sub="Log the outcome of every call. History stays auditable.">
      {msg && <div className="mb-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-primary">{msg}</div>}
      {err && <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-300">{err}</div>}

      {red.isLoading ? (
        <Loading />
      ) : red.data && red.data.length > 0 ? (
        <div className="space-y-2">
          {red.data.map((r) => (
            <Card key={r.caseId}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-base font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.phone} · {r.absentDays} days absent · last follow-up{" "}
                    {r.lastFollowUp ? `${r.lastFollowUp.outcome} (${fmtDate(r.lastFollowUp.at)})` : "none"}
                  </div>
                </div>
                <button
                  onClick={() => setOpenId(openId === r.caseId ? null : r.caseId)}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                >
                  Mark outcome
                </button>
              </div>
              {openId === r.caseId && (
                <div className="mt-3 space-y-2 border-t border-border pt-3">
                  <div className="flex flex-wrap gap-2">
                    {OUTCOMES.map((o) => (
                      <button
                        key={o.v}
                        onClick={() => setOutcome(o.v)}
                        className={`rounded-lg border px-3 py-1.5 text-xs ${outcome === o.v ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Note (optional)"
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={nextDate}
                      onChange={(e) => setNextDate(e.target.value)}
                      className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    />
                    <span className="text-xs text-muted-foreground">Next action date (required for some outcomes)</span>
                  </div>
                  <button
                    onClick={() => submit(r.caseId, r.memberId)}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                  >
                    Save follow-up
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <Empty title="No open cases" body="Run the no-show scan from the dashboard to open cases." />
      )}
    </Shell>
  );
}
