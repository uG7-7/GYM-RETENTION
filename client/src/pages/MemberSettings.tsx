import { useEffect, useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading } from "@/components/Shell";

export default function MemberSettings() {
  const home = trpc.member.home.useQuery();
  const prefs = trpc.member.updatePrefs.useMutation();
  const utils = trpc.useUtils();
  const [channel, setChannel] = useState<"whatsapp" | "sms" | "none">("whatsapp");
  const [consent, setConsent] = useState(false);
  const [goal, setGoal] = useState(4);
  const [mode, setMode] = useState<"weekly" | "planned">("weekly");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (home.data) {
      setChannel(home.data.member.preferredChannel as "whatsapp" | "sms" | "none");
      setConsent(home.data.member.marketingConsent);
      setGoal(home.data.member.weeklyGoal);
      setMode(home.data.member.streakMode as "weekly" | "planned");
    }
  }, [home.data]);

  if (home.isLoading) return <Shell title="Settings"><Loading /></Shell>;

  async function save() {
    setSaved(false);
    await prefs.mutateAsync({ preferredChannel: channel, marketingConsent: consent, weeklyGoal: goal, streakMode: mode });
    await utils.member.home.invalidate();
    setSaved(true);
  }

  return (
    <Shell title="Communication & streak" sub="You control how the gym contacts you.">
      <Card>
        <div className="text-sm font-medium">Preferred channel</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(["whatsapp", "sms", "none"] as const).map((c) => (
            <button
              key={c}
              onClick={() => setChannel(c)}
              className={`rounded-lg border px-4 py-2 text-sm ${channel === c ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
            >
              {c === "none" ? "Do not message me" : c.toUpperCase()}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-start gap-2 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
          <span>
            I agree to receive renewal reminders and offers. Unchecking opts me out of marketing messages.
          </span>
        </label>
      </Card>

      <Card className="mt-4">
        <div className="text-sm font-medium">Weekly attendance goal</div>
        <div className="mt-2 flex gap-2">
          {[2, 3, 4, 5, 6].map((g) => (
            <button
              key={g}
              onClick={() => setGoal(g)}
              className={`h-10 w-10 rounded-lg border text-sm ${goal === g ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="mt-4 text-sm font-medium">Streak mode</div>
        <div className="mt-2 flex gap-2">
          {(["weekly", "planned"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-lg border px-4 py-2 text-sm ${mode === m ? "border-primary bg-primary/10 text-primary" : "border-border"}`}
            >
              {m === "weekly" ? "Weekly goal" : "Planned visits"}
            </button>
          ))}
        </div>
      </Card>

      <button onClick={save} className="mt-4 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">
        Save preferences
      </button>
      {saved && <span className="ml-3 text-sm text-primary">Saved.</span>}
    </Shell>
  );
}
