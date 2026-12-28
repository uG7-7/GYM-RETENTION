import { useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge, inr } from "@/components/Shell";

const TYPE_LABEL: Record<string, string> = { pt: "Personal Training", diet: "Diet Plan", supplement: "Supplements" };

export default function MemberAddons() {
  const q = trpc.member.addons.useQuery();
  const orders = trpc.member.myAddonOrders.useQuery();
  const buy = trpc.member.buyAddon.useMutation();
  const utils = trpc.useUtils();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function purchase(id: string, name: string) {
    setMsg(null);
    setErr(null);
    try {
      await buy.mutateAsync({ addonId: id, qty: 1 });
      setMsg(`Purchased: ${name}. Receipt saved.`);
      await utils.member.myAddonOrders.invalidate();
      await utils.member.addons.invalidate();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Purchase failed");
    }
  }

  return (
    <Shell title="Add-ons" sub="Optional extras. Nothing is pre-selected.">
      {msg && <div className="mb-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm text-primary">{msg}</div>}
      {err && <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-red-300">{err}</div>}

      {q.isLoading ? (
        <Loading />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {q.data?.map((a) => {
            const out = a.stock !== null && a.stock <= 0;
            return (
              <Card key={a.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge>{TYPE_LABEL[a.type] ?? a.type}</Badge>
                    <div className="display mt-2 text-xl">{a.name}</div>
                  </div>
                  <div className="num text-xl font-semibold">{inr(a.price)}</div>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{a.description}</p>
                <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <div>Validity: {a.validityDays} days</div>
                  {a.trainerName && <div>Trainer: {a.trainerName} · {a.qualification}</div>}
                  {a.sessions ? <div>Sessions: {a.sessions}</div> : null}
                  {a.stock !== null && <div>Stock: {a.stock} left</div>}
                  {a.capacity !== null && <div>Capacity: {a.capacity}</div>}
                  <div>Cancellation: {a.cancellationTerms}</div>
                </dl>
                <button
                  onClick={() => purchase(a.id, a.name)}
                  disabled={out || buy.isPending}
                  className="mt-4 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                >
                  {out ? "Out of stock" : "Buy (simulated)"}
                </button>
              </Card>
            );
          })}
        </div>
      )}

      <h2 className="mt-8 text-xl">My add-on orders</h2>
      <div className="mt-3 space-y-2">
        {orders.data && orders.data.length > 0 ? (
          orders.data.map(({ o, a }) => (
            <Card key={o.id} className="flex items-center justify-between py-3">
              <div>
                <div className="text-sm font-medium">{a.name}</div>
                <div className="text-xs text-muted-foreground">
                  {inr(o.amount)} · {o.status}
                  {o.sessionsTotal > 0 ? ` · ${o.sessionsUsed}/${o.sessionsTotal} sessions used` : ""}
                </div>
              </div>
              <Badge tone={o.status === "fulfilled" ? "good" : "muted"}>{o.status}</Badge>
            </Card>
          ))
        ) : (
          <Card className="text-sm text-muted-foreground">No add-ons purchased yet.</Card>
        )}
      </div>
    </Shell>
  );
}
