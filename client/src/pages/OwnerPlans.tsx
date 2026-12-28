import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, inr } from "@/components/Shell";

export default function OwnerPlans() {
  const q = trpc.owner.plans.useQuery();
  const upd = trpc.owner.updatePlan.useMutation();
  const utils = trpc.useUtils();
  if (q.isLoading) return <Shell title="Plans"><Loading /></Shell>;

  return (
    <Shell title="Plans & pricing" sub="Base price and discount per plan.">
      <div className="grid gap-4 sm:grid-cols-2">
        {q.data?.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between">
              <div className="display text-2xl">{p.name}</div>
              <span className="text-xs text-muted-foreground">{p.durationMonths} months</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-xs text-muted-foreground">
                Base price (₹)
                <input
                  type="number"
                  defaultValue={p.basePrice}
                  onBlur={async (e) => {
                    const v = Number(e.target.value);
                    if (v !== p.basePrice) {
                      await upd.mutateAsync({ id: p.id, basePrice: v });
                      await utils.owner.plans.invalidate();
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="text-xs text-muted-foreground">
                Discount %
                <input
                  type="number"
                  defaultValue={p.discountPct}
                  onBlur={async (e) => {
                    const v = Number(e.target.value);
                    if (v !== p.discountPct) {
                      await upd.mutateAsync({ id: p.id, discountPct: v });
                      await utils.owner.plans.invalidate();
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
            <div className="mt-2 text-sm text-muted-foreground">
              Final: <span className="text-foreground">{inr(p.basePrice - Math.round((p.basePrice * p.discountPct) / 100))}</span>
            </div>
          </Card>
        ))}
      </div>
    </Shell>
  );
}
