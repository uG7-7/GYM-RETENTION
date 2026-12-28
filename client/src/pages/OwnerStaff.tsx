import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge } from "@/components/Shell";

export default function OwnerStaff() {
  const q = trpc.owner.staff.useQuery();
  if (q.isLoading) return <Shell title="Staff"><Loading /></Shell>;
  return (
    <Shell title="Staff" sub="Owner, front desk and trainers.">
      <div className="space-y-2">
        {q.data?.map((s) => (
          <Card key={s.id} className="flex items-center justify-between py-3">
            <div>
              <div className="text-sm font-medium">{s.name}</div>
              <div className="text-xs text-muted-foreground">
                {s.phone ?? "—"} {s.qualification ? `· ${s.qualification}` : ""}
              </div>
            </div>
            <Badge tone={s.role === "owner" ? "good" : "muted"}>{s.role}</Badge>
          </Card>
        ))}
      </div>
    </Shell>
  );
}
