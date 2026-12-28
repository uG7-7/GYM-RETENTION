import { useEffect, useState } from "react";
import { trpc } from "@/_core/trpc";
import { Shell, Card, Loading, Badge } from "@/components/Shell";

type Result =
  | { status: "success"; at: string }
  | { status: "duplicate"; at: string }
  | { status: "invalid" }
  | { status: "expired"; message?: string }
  | { status: "paused"; message?: string }
  | { status: "offline_sync"; at: string };

export default function MemberCheckin() {
  const qr = trpc.member.qrCurrent.useQuery(undefined, { refetchInterval: 15000 });
  const checkin = trpc.member.checkin.useMutation();
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (qr.data?.code && !code) setCode(qr.data.code);
  }, [qr.data, code]);

  async function submit(useOffline = false) {
    setErr(null);
    setResult(null);
    try {
      const res = await checkin.mutateAsync({
        code: code.trim(),
        idempotencyKey: `qr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        offline: useOffline,
        at: new Date().toISOString(),
      });
      if (res.status === "success" && useOffline) setResult({ status: "offline_sync", at: res.at as unknown as string });
      else setResult(res as Result);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Check-in failed");
    }
  }

  return (
    <Shell title="QR check-in" sub="Scan the gym's rotating QR at the door.">
      <Card>
        <div className="text-xs uppercase tracking-wide text-muted-foreground">Current gym QR (rotates every 60s)</div>
        {qr.isLoading ? (
          <Loading label="Fetching QR…" />
        ) : (
          <>
            <div className="mt-2 rounded-lg border border-border bg-secondary p-4 text-center">
              <div className="num text-2xl font-semibold tracking-wider text-primary">{qr.data?.code}</div>
              <div className="mt-1 text-xs text-muted-foreground">Expires in {qr.data?.expiresIn}s</div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              In a real gym this is displayed at the entrance. Here you can copy it or type a wrong code to test the invalid state.
            </p>
          </>
        )}
      </Card>

      <Card className="mt-4">
        <label className="text-sm font-medium">QR code</label>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-3 text-base"
          placeholder="GYM-…"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => submit(false)}
            disabled={checkin.isPending}
            className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {checkin.isPending ? "Checking…" : "Check in"}
          </button>
          <button
            onClick={() => submit(true)}
            disabled={checkin.isPending}
            className="rounded-lg border border-border px-4 py-3 text-sm"
          >
            Simulate offline sync
          </button>
        </div>
        {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      </Card>

      {result && (
        <Card className="mt-4">
          {result.status === "success" && (
            <div>
              <Badge tone="good">Success</Badge>
              <div className="display mt-2 text-2xl">Check-in recorded</div>
              <p className="text-sm text-muted-foreground">Streak updated. Any open no-show case was resolved.</p>
            </div>
          )}
          {result.status === "offline_sync" && (
            <div>
              <Badge tone="warn">Offline sync</Badge>
              <div className="display mt-2 text-2xl">Saved, will sync</div>
              <p className="text-sm text-muted-foreground">Recorded with source = offline_sync. Duplicate window still applies.</p>
            </div>
          )}
          {result.status === "duplicate" && (
            <div>
              <Badge tone="warn">Duplicate</Badge>
              <div className="display mt-2 text-2xl">Already checked in</div>
              <p className="text-sm text-muted-foreground">A check-in exists within the last 60 minutes.</p>
            </div>
          )}
          {result.status === "invalid" && (
            <div>
              <Badge tone="bad">Invalid QR</Badge>
              <div className="display mt-2 text-2xl">Code not valid</div>
              <p className="text-sm text-muted-foreground">The QR is expired or not from this gym. Ask the front desk.</p>
            </div>
          )}
          {result.status === "expired" && (
            <div>
              <Badge tone="bad">Expired membership</Badge>
              <div className="display mt-2 text-2xl">Membership not active</div>
              <p className="text-sm text-muted-foreground">{result.message ?? "Renew to check in."}</p>
            </div>
          )}
          {result.status === "paused" && (
            <div>
              <Badge tone="warn">Paused</Badge>
              <div className="display mt-2 text-2xl">Membership paused</div>
              <p className="text-sm text-muted-foreground">{result.message}</p>
            </div>
          )}
        </Card>
      )}
    </Shell>
  );
}
