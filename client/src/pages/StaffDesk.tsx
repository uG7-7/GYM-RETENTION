import { useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, Badge, fmtDateTime } from "@/components/Shell";

export default function StaffDesk() {
  const today = trpc.owner.todayCheckIns.useQuery();
  const members = trpc.owner.members.useQuery();
  const assisted = trpc.owner.assistedCheckIn.useMutation();
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const filtered = (members.data ?? []).filter(
    (m) => m.name.toLowerCase().includes(search.toLowerCase()) || m.phone.includes(search),
  );

  return (
    <Shell title="Front desk" sub="Today's check-ins and assisted check-in.">
      {msg && <div className="mb-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-primary">{msg}</div>}
      {err && <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-300">{err}</div>}

      <h2 className="text-xl">Today's check-ins</h2>
      <div className="mt-3 space-y-2">
        {today.isLoading ? (
          <Loading />
        ) : today.data && today.data.length > 0 ? (
          today.data.map((c) => (
            <Card key={c.id} className="flex items-center justify-between py-3">
              <div>
                <div className="text-sm font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground">
                  {fmtDateTime(c.at)} · {c.method}
                  {c.reason ? ` · ${c.reason}` : ""}
                </div>
              </div>
              <Badge tone={c.method === "qr" ? "good" : "warn"}>{c.method}</Badge>
            </Card>
          ))
        ) : (
          <Empty title="No check-ins yet today" body="QR scans and assisted check-ins will show up here." />
        )}
      </div>

      <h2 className="mt-8 text-xl">Assisted check-in</h2>
      <p className="text-sm text-muted-foreground">A reason is mandatory and is written to the audit log.</p>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search member by name or phone"
        className="mt-3 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
      />
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (mandatory)"
        className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
      />
      <div className="mt-3 space-y-2">
        {filtered.slice(0, 8).map((m) => (
          <Card key={m.id} className="flex items-center justify-between py-3">
            <div>
              <div className="text-sm font-medium">{m.name}</div>
              <div className="text-xs text-muted-foreground">{m.phone} · {m.planName}</div>
            </div>
            <button
              onClick={async () => {
                setErr(null);
                setMsg(null);
                try {
                  const r = await assisted.mutateAsync({ memberId: m.id, reason });
                  setMsg(`${m.name}: ${r.status}`);
                  setReason("");
                  await utils.owner.todayCheckIns.invalidate();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : "Failed");
                }
              }}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Check in
            </button>
          </Card>
        ))}
      </div>
    </Shell>
  );
}
