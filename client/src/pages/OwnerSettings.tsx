import { useEffect, useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading } from "@/components/Shell";

export default function OwnerSettings() {
  const q = trpc.owner.settings.useQuery();
  const upd = trpc.owner.updateSettings.useMutation();
  const utils = trpc.useUtils();
  const [threshold, setThreshold] = useState(10);
  const [reminder, setReminder] = useState(7);
  const [windows, setWindows] = useState("14,7,3,0");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (q.data) {
      setThreshold(q.data.noShowThresholdDays);
      setReminder(q.data.reminderDays);
      setWindows(q.data.reminderWindows);
    }
  }, [q.data]);

  if (q.isLoading) return <Shell title="Settings"><Loading /></Shell>;

  return (
    <Shell title="Gym settings" sub="Thresholds and reminder windows.">
      <Card>
        <label className="text-sm font-medium">No-show threshold (days)</label>
        <input
          type="number"
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="mt-2 w-32 rounded-lg border border-input bg-background px-3 py-2 text-sm"
        />
        <p className="mt-1 text-xs text-muted-foreground">Members absent this many days open a case. Paused, frozen, expired and cancelled are excluded.</p>
      </Card>
      <Card className="mt-4">
        <label className="text-sm font-medium">Renewal reminder starts (days before expiry)</label>
        <input
          type="number"
          value={reminder}
          onChange={(e) => setReminder(Number(e.target.value))}
          className="mt-2 w-32 rounded-lg border border-input bg-background px-3 py-2 text-sm"
        />
      </Card>
      <Card className="mt-4">
        <label className="text-sm font-medium">Reminder windows (comma-separated days)</label>
        <input
          value={windows}
          onChange={(e) => setWindows(e.target.value)}
          className="mt-2 w-48 rounded-lg border border-input bg-background px-3 py-2 text-sm"
        />
      </Card>
      <button
        onClick={async () => {
          await upd.mutateAsync({ noShowThresholdDays: threshold, reminderDays: reminder, reminderWindows: windows });
          await utils.owner.settings.invalidate();
          setSaved(true);
        }}
        className="mt-4 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
      >
        Save settings
      </button>
      {saved && <span className="ml-3 text-sm text-primary">Saved.</span>}
    </Shell>
  );
}
