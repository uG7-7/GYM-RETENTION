import { useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, Badge, fmtDate, fmtDateTime } from "@/components/Shell";

export default function OwnerMembers() {
  const list = trpc.owner.members.useQuery();
  const detail = trpc.owner.memberDetail.useMutation();
  const assisted = trpc.owner.assistedCheckIn.useMutation();
  const pause = trpc.owner.pauseMembership.useMutation();
  const resume = trpc.owner.resumeMembership.useMutation();
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  async function open(id: string) {
    setSelected(id);
    setMsg(null);
    setErr(null);
    await detail.mutateAsync({ id });
  }

  const filtered = (list.data ?? []).filter(
    (m) => m.name.toLowerCase().includes(search.toLowerCase()) || m.phone.includes(search),
  );

  return (
    <Shell title="Members" sub="Lookup, pause, assisted check-in.">
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search name or phone"
        className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm"
      />
      {msg && <div className="mt-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-primary">{msg}</div>}
      {err && <div className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-300">{err}</div>}

      <div className="mt-4 space-y-2">
        {list.isLoading ? (
          <Loading />
        ) : filtered.length === 0 ? (
          <Empty title="No members found" body="Try a different name or phone number." />
        ) : (
          filtered.map((m) => (
            <Card key={m.id} className="py-3">
              <button onClick={() => open(m.id)} className="flex w-full items-center justify-between text-left">
                <div>
                  <div className="text-sm font-medium">{m.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {m.phone} · {m.planName} · expires {fmtDate(m.expiry)}
                  </div>
                </div>
                <Badge tone={m.membershipStatus === "active" ? "good" : "warn"}>{m.membershipStatus ?? "none"}</Badge>
              </button>
            </Card>
          ))
        )}
      </div>

      {selected && detail.data && (
        <Card className="mt-5">
          <div className="flex items-start justify-between">
            <div>
              <div className="display text-2xl">{detail.data.member.name}</div>
              <div className="text-xs text-muted-foreground">
                {detail.data.member.phone} · joined {fmtDate(detail.data.member.joinedAt)} · trainer {detail.data.member.trainerId ? "assigned" : "—"}
              </div>
            </div>
            <button onClick={() => setSelected(null)} className="text-xs text-muted-foreground">Close</button>
          </div>

          <div className="mt-4">
            <div className="text-sm font-medium">Assisted check-in</div>
            <div className="mt-2 flex gap-2">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason (mandatory)"
                className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm"
              />
              <button
                onClick={async () => {
                  setErr(null);
                  setMsg(null);
                  try {
                    const r = await assisted.mutateAsync({ memberId: detail.data!.member.id, reason });
                    setMsg(`Assisted check-in: ${r.status}`);
                    setReason("");
                    await utils.owner.todayCheckIns.invalidate();
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : "Failed");
                  }
                }}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                Check in
              </button>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-sm font-medium">Memberships</div>
            <div className="mt-2 space-y-2">
              {detail.data.memberships.map((ms) => (
                <div key={ms.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                  <div>
                    <div>{fmtDate(ms.startDate)} → {fmtDate(ms.expiryDate)}</div>
                    <div className="text-xs text-muted-foreground">{ms.status} · paid ₹{ms.pricePaid}</div>
                  </div>
                  {ms.status === "active" ? (
                    <button
                      onClick={async () => {
                        setErr(null);
                        try {
                          await pause.mutateAsync({
                            membershipId: ms.id,
                            pauseStart: new Date().toISOString().slice(0, 10),
                            pauseEnd: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                            reason: "Approved pause (7 days)",
                          });
                          setMsg("Membership paused for 7 days.");
                          await detail.mutateAsync({ id: detail.data!.member.id });
                        } catch (e) {
                          setErr(e instanceof Error ? e.message : "Failed");
                        }
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs"
                    >
                      Pause 7 days
                    </button>
                  ) : ms.status === "paused" ? (
                    <button
                      onClick={async () => {
                        setErr(null);
                        try {
                          await resume.mutateAsync({ membershipId: ms.id, reason: "Member returned" });
                          setMsg("Membership resumed.");
                          await detail.mutateAsync({ id: detail.data!.member.id });
                        } catch (e) {
                          setErr(e instanceof Error ? e.message : "Failed");
                        }
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs"
                    >
                      Resume
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <div className="text-sm font-medium">Recent attendance</div>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              {detail.data.attendance.length === 0 ? "No check-ins." : detail.data.attendance.map((a) => (
                <div key={a.id}>{fmtDateTime(a.checkedInAt)} · {a.method}{a.reason ? ` · ${a.reason}` : ""}</div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </Shell>
  );
}
