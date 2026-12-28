import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge, inr, fmtDate } from "@/components/Shell";

export default function OwnerAddons() {
  const q = trpc.owner.addons.useQuery();
  const orders = trpc.owner.addonOrders.useQuery();
  const upd = trpc.owner.updateAddon.useMutation();
  const fulfil = trpc.owner.fulfilAddonOrder.useMutation();
  const useSession = trpc.owner.useSession.useMutation();
  const utils = trpc.useUtils();
  if (q.isLoading) return <Shell title="Add-ons"><Loading /></Shell>;

  return (
    <Shell title="Add-ons & stock" sub="Prices, stock, capacity and fulfilment.">
      <div className="grid gap-4 sm:grid-cols-2">
        {q.data?.map((a) => (
          <Card key={a.id}>
            <div className="flex items-start justify-between">
              <div>
                <Badge>{a.type}</Badge>
                <div className="display mt-2 text-xl">{a.name}</div>
              </div>
              <div className="num text-lg font-semibold">{inr(a.price)}</div>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              {a.trainerName ? `Trainer: ${a.trainerName} · ` : ""}
              {a.stock !== null ? `Stock: ${a.stock}` : ""}
              {a.capacity !== null ? ` · Capacity: ${a.capacity}` : ""}
            </div>
            <div className="mt-3 flex gap-2">
              {a.stock !== null && (
                <input
                  type="number"
                  defaultValue={a.stock}
                  onBlur={async (e) => {
                    const v = Number(e.target.value);
                    if (v !== a.stock) {
                      await upd.mutateAsync({ id: a.id, stock: v });
                      await utils.owner.addons.invalidate();
                    }
                  }}
                  className="w-24 rounded-lg border border-input bg-background px-2 py-1.5 text-sm"
                />
              )}
              <input
                type="number"
                defaultValue={a.price}
                onBlur={async (e) => {
                  const v = Number(e.target.value);
                  if (v !== a.price) {
                    await upd.mutateAsync({ id: a.id, price: v });
                    await utils.owner.addons.invalidate();
                  }
                }}
                className="w-28 rounded-lg border border-input bg-background px-2 py-1.5 text-sm"
              />
            </div>
          </Card>
        ))}
      </div>

      <h2 className="mt-8 text-xl">Add-on orders</h2>
      <div className="mt-3 space-y-2">
        {orders.data && orders.data.length > 0 ? (
          orders.data.map(({ o, m, a }) => (
            <Card key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <div className="text-sm font-medium">{m.name} · {a.name}</div>
                <div className="text-xs text-muted-foreground">
                  {inr(o.amount)} · {o.status} · {fmtDate(o.createdAt)}
                  {o.sessionsTotal > 0 ? ` · ${o.sessionsUsed}/${o.sessionsTotal} sessions` : ""}
                </div>
              </div>
              <div className="flex gap-2">
                {o.status === "paid" && (
                  <button
                    onClick={async () => {
                      await fulfil.mutateAsync({ id: o.id });
                      await utils.owner.addonOrders.invalidate();
                    }}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Mark fulfilled
                  </button>
                )}
                {o.sessionsTotal > 0 && o.sessionsUsed < o.sessionsTotal && (
                  <button
                    onClick={async () => {
                      await useSession.mutateAsync({ id: o.id });
                      await utils.owner.addonOrders.invalidate();
                    }}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs"
                  >
                    Use session
                  </button>
                )}
              </div>
            </Card>
          ))
        ) : (
          <Card className="text-sm text-muted-foreground">No add-on orders yet.</Card>
        )}
      </div>
    </Shell>
  );
}
