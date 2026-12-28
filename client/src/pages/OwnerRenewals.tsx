import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, Badge, inr, fmtDate } from "@/components/Shell";

export default function OwnerRenewals() {
  const q = trpc.owner.renewals.useQuery();
  const verify = trpc.owner.verifyPayment.useMutation();
  const refund = trpc.owner.refundPayment.useMutation();
  const utils = trpc.useUtils();

  if (q.isLoading) return <Shell title="Renewals"><Loading /></Shell>;
  const { orders, payments } = q.data!;

  return (
    <Shell title="Renewal pipeline" sub="Orders, payments and verification.">
      <h2 className="text-xl">Renewal orders</h2>
      <div className="mt-3 space-y-2">
        {orders.length === 0 ? (
          <Empty title="No renewal orders yet" body="Orders appear when a member starts a renewal." />
        ) : (
          orders.map(({ r, m, p }) => (
            <Card key={r.id} className="flex items-center justify-between py-3">
              <div>
                <div className="text-sm font-medium">{m.name} · {p.name}</div>
                <div className="text-xs text-muted-foreground">
                  {inr(r.amount)} (discount {inr(r.discount)}) · {fmtDate(r.createdAt)}
                </div>
              </div>
              <Badge tone={r.status === "paid" ? "good" : r.status === "failed" ? "bad" : "warn"}>{r.status}</Badge>
            </Card>
          ))
        )}
      </div>

      <h2 className="mt-8 text-xl">Payments</h2>
      <div className="mt-3 space-y-2">
        {payments.length === 0 ? (
          <Empty title="No payments yet" body="Simulated payments will appear here." />
        ) : (
          payments.map(({ p, m }) => (
            <Card key={p.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium">{m.name} · {inr(p.amount)}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.providerRef} · {p.purpose} · {p.status}
                    {p.receiptNo ? ` · ${p.receiptNo}` : ""}
                  </div>
                </div>
                <div className="flex gap-2">
                  {p.status === "pending" && (
                    <button
                      onClick={async () => {
                        await verify.mutateAsync({ paymentId: p.id });
                        await utils.owner.renewals.invalidate();
                      }}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                    >
                      Verify
                    </button>
                  )}
                  {p.status === "paid" && (
                    <button
                      onClick={async () => {
                        await refund.mutateAsync({ paymentId: p.id, reason: "Refund requested at desk" });
                        await utils.owner.renewals.invalidate();
                      }}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs"
                    >
                      Refund
                    </button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </Shell>
  );
}
