import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, fmtDateTime } from "@/components/Shell";

export default function OwnerAudit() {
  const q = trpc.owner.audit.useQuery();
  return (
    <Shell title="Audit log" sub="Every correction, reversal and follow-up is recorded.">
      {q.isLoading ? (
        <Loading />
      ) : q.data && q.data.length > 0 ? (
        <div className="space-y-2">
          {q.data.map((a) => (
            <Card key={a.id} className="py-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium">{a.action}</div>
                <div className="text-xs text-muted-foreground">{fmtDateTime(a.createdAt)}</div>
              </div>
              <div className="text-xs text-muted-foreground">
                {a.actorName ?? "system"} · {a.entity}
                {a.reason ? ` · reason: ${a.reason}` : ""}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty title="No audit entries yet" body="Actions like pauses, refunds and follow-ups will appear here." />
      )}
    </Shell>
  );
}
