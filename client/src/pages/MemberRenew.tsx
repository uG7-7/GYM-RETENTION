import { useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge, inr, fmtDate } from "@/components/Shell";

export default function MemberRenew() {
  const q = trpc.member.renewOptions.useQuery();
  const create = trpc.member.createRenewal.useMutation();
  const pay = trpc.member.payRenewal.useMutation();
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<string | null>(null);
  const [order, setOrder] = useState<{ orderId: string; amount: number; planName: string } | null>(null);
  const [state, setState] = useState<"idle" | "created" | "pending" | "paid" | "failed">("idle");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (q.isLoading) return <Shell title="Renew"><Loading /></Shell>;
  const d = q.data!;

  async function start(planId: string, planName: string) {
    setErr(null);
    setSelected(planId);
    try {
      const res = await create.mutateAsync({ planId });
      setOrder({ orderId: res.order.id, amount: res.order.amount, planName });
      setState("created");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create order");
    }
  }

  async function doPay(outcome: "paid" | "failed") {
    if (!order) return;
    setErr(null);
    setState("pending");
    try {
      const res = await pay.mutateAsync({ orderId: order.orderId, outcome });
      if (res.status === "paid") {
        setState("paid");
        setReceipt((res as { receiptNo?: string }).receiptNo ?? null);
        await utils.member.home.invalidate();
        await utils.member.renewOptions.invalidate();
      } else {
        setState("failed");
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Payment failed");
      setState("failed");
    }
  }

  return (
    <Shell title="Renew membership" sub="Choose 3, 6 or 12 months. Payment is simulated.">
      {d.showReminder && (
        <div className="mb-4 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
          <span className="font-medium text-primary">Reminder:</span> your membership expires in {d.daysLeft} day
          {d.daysLeft === 1 ? "" : "s"} ({fmtDate(d.membership?.expiryDate)}).
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {d.plans.map((p) => {
          const discount = Math.round((p.basePrice * p.discountPct) / 100);
          const final = p.basePrice - discount;
          return (
            <Card key={p.id} className={selected === p.id ? "border-primary" : ""}>
              <div className="display text-2xl">{p.name}</div>
              <div className="text-xs text-muted-foreground">{p.durationMonths} months</div>
              <div className="mt-3 text-sm text-muted-foreground line-through">{inr(p.basePrice)}</div>
              <div className="num text-3xl font-semibold">{inr(final)}</div>
              <div className="text-xs text-muted-foreground">
                {p.discountPct > 0 ? `${p.discountPct}% off · save ${inr(discount)}` : "No discount"}
              </div>
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                <li>• Full gym access for {p.durationMonths} months</li>
                <li>• QR check-in and streak tracking</li>
                <li>• Add-ons optional, never pre-selected</li>
              </ul>
              <button
                onClick={() => start(p.id, p.name)}
                disabled={create.isPending}
                className="mt-4 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Choose {p.name}
              </button>
            </Card>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Terms: membership starts today or extends from your current expiry, whichever is later. Refunds are handled at the
        front desk and recorded in the audit log. No card or UPI details are stored.
      </p>

      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}

      {order && (
        <Card className="mt-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Order</div>
              <div className="display text-2xl">{order.planName}</div>
            </div>
            <div className="num text-2xl font-semibold">{inr(order.amount)}</div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={state === "paid" ? "good" : state === "failed" ? "bad" : "warn"}>{state}</Badge>
            {state === "created" && (
              <>
                <button onClick={() => doPay("paid")} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                  Pay now (simulated)
                </button>
                <button onClick={() => doPay("failed")} className="rounded-lg border border-border px-4 py-2 text-sm">
                  Simulate failed payment
                </button>
              </>
            )}
            {state === "pending" && <span className="text-sm text-muted-foreground">Waiting for provider verification…</span>}
            {state === "paid" && (
              <span className="text-sm text-primary">
                Paid & verified. Membership extended. {receipt ? `Receipt ${receipt}` : ""}
              </span>
            )}
            {state === "failed" && <span className="text-sm text-red-300">Payment failed. Membership was not extended.</span>}
          </div>
        </Card>
      )}
    </Shell>
  );
}
