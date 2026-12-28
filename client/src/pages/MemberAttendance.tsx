import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Empty, Badge, fmtDateTime } from "@/components/Shell";

export default function MemberAttendance() {
  const q = trpc.member.attendance.useQuery();
  return (
    <Shell title="Attendance history" sub="Every check-in, with date and time.">
      {q.isLoading ? (
        <Loading />
      ) : q.data && q.data.length > 0 ? (
        <div className="space-y-2">
          {q.data.map((a) => (
            <Card key={a.id} className="flex items-center justify-between py-3">
              <div>
                <div className="text-sm font-medium">{fmtDateTime(a.checkedInAt)}</div>
                <div className="text-xs text-muted-foreground">
                  {a.method === "qr" ? "QR scan" : "Assisted"} · {a.source === "offline_sync" ? "offline sync" : "online"}
                  {a.reason ? ` · ${a.reason}` : ""}
                </div>
              </div>
              <Badge tone={a.method === "qr" ? "good" : "warn"}>{a.method}</Badge>
            </Card>
          ))}
        </div>
      ) : (
        <Empty title="No check-ins yet" body="Your first QR scan at the gym will appear here." />
      )}
    </Shell>
  );
}
