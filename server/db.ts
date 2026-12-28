// ── AGENT-OWNED: business data-access ────────────────────────────────────────
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "./_core/db";
import {
  addOnOrders,
  addOns,
  attendance,
  auditLogs,
  followUps,
  members,
  memberships,
  noShowCases,
  notifications,
  payments,
  plans,
  renewalOrders,
  settings,
  staff,
  streaks,
} from "../drizzle/schema";

export type Actor =
  | { kind: "staff"; staff: typeof staff.$inferSelect }
  | { kind: "member"; member: typeof members.$inferSelect }
  | null;

export async function getActor(userId: string): Promise<Actor> {
  const [s] = await db.select().from(staff).where(eq(staff.userId, userId)).limit(1);
  if (s) return { kind: "staff", staff: s };
  const [m] = await db.select().from(members).where(eq(members.userId, userId)).limit(1);
  if (m) return { kind: "member", member: m };
  return null;
}

export async function getSetting(key: string, fallback: string): Promise<string> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return row?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

export async function audit(input: {
  actorId?: string | null;
  actorName?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
}) {
  await db.insert(auditLogs).values({
    actorId: input.actorId ?? null,
    actorName: input.actorName ?? null,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId ?? null,
    before: input.before === undefined ? null : JSON.stringify(input.before),
    after: input.after === undefined ? null : JSON.stringify(input.after),
    reason: input.reason ?? null,
  });
}

// ── dates ────────────────────────────────────────────────────────────────────
export function todayISO(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(toISO + "T00:00:00Z") - Date.parse(fromISO + "T00:00:00Z")) / 86400000);
}
export function weekStartISO(d = new Date()): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = x.getUTCDay(); // 0 Sun
  const diff = day === 0 ? -6 : 1 - day;
  x.setUTCDate(x.getUTCDate() + diff);
  return x.toISOString().slice(0, 10);
}

// ── plans ────────────────────────────────────────────────────────────────────
export async function listPlans(activeOnly = false) {
  const rows = await db.select().from(plans).orderBy(asc(plans.durationMonths));
  return activeOnly ? rows.filter((p) => p.active) : rows;
}
export async function updatePlan(id: string, patch: { basePrice?: number; discountPct?: number; active?: boolean; name?: string }) {
  const [row] = await db.update(plans).set(patch).where(eq(plans.id, id)).returning();
  return row;
}

// ── members ──────────────────────────────────────────────────────────────────
export async function listMembers() {
  return db.select().from(members).orderBy(asc(members.name));
}
export async function getMember(id: string) {
  const [row] = await db.select().from(members).where(eq(members.id, id)).limit(1);
  return row ?? null;
}
export async function getMemberByPhone(phone: string) {
  const [row] = await db.select().from(members).where(eq(members.phone, phone)).limit(1);
  return row ?? null;
}
export async function updateMember(id: string, patch: Partial<typeof members.$inferInsert>) {
  const [row] = await db.update(members).set(patch).where(eq(members.id, id)).returning();
  return row;
}

export async function activeMembership(memberId: string) {
  const rows = await db
    .select()
    .from(memberships)
    .where(eq(memberships.memberId, memberId))
    .orderBy(desc(memberships.expiryDate));
  return rows[0] ?? null;
}
export async function listMemberships(memberId: string) {
  return db.select().from(memberships).where(eq(memberships.memberId, memberId)).orderBy(desc(memberships.expiryDate));
}

// ── attendance ───────────────────────────────────────────────────────────────
export async function listAttendance(memberId: string, limit = 60) {
  return db
    .select()
    .from(attendance)
    .where(eq(attendance.memberId, memberId))
    .orderBy(desc(attendance.checkedInAt))
    .limit(limit);
}
export async function lastCheckIn(memberId: string) {
  const [row] = await db
    .select()
    .from(attendance)
    .where(eq(attendance.memberId, memberId))
    .orderBy(desc(attendance.checkedInAt))
    .limit(1);
  return row ?? null;
}
export async function todayCheckIns() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return db
    .select({ a: attendance, m: members })
    .from(attendance)
    .innerJoin(members, eq(members.id, attendance.memberId))
    .where(gte(attendance.checkedInAt, start))
    .orderBy(desc(attendance.checkedInAt))
    .limit(200);
}

// ── streaks ──────────────────────────────────────────────────────────────────
export async function getWeekStreak(memberId: string, weekStart: string) {
  const [row] = await db
    .select()
    .from(streaks)
    .where(and(eq(streaks.memberId, memberId), eq(streaks.weekStart, weekStart)))
    .limit(1);
  return row ?? null;
}
export async function listStreaks(memberId: string, limit = 12) {
  return db.select().from(streaks).where(eq(streaks.memberId, memberId)).orderBy(desc(streaks.weekStart)).limit(limit);
}

// ── no-show cases ────────────────────────────────────────────────────────────
export async function openCases() {
  return db
    .select({ c: noShowCases, m: members })
    .from(noShowCases)
    .innerJoin(members, eq(members.id, noShowCases.memberId))
    .where(eq(noShowCases.status, "open"))
    .orderBy(desc(noShowCases.absentDays))
    .limit(200);
}
export async function listCases(limit = 100) {
  return db
    .select({ c: noShowCases, m: members })
    .from(noShowCases)
    .innerJoin(members, eq(members.id, noShowCases.memberId))
    .orderBy(desc(noShowCases.openedAt))
    .limit(limit);
}
export async function listFollowUps(caseId?: string, limit = 100) {
  const q = db.select().from(followUps).orderBy(desc(followUps.createdAt)).limit(limit);
  if (caseId) return db.select().from(followUps).where(eq(followUps.caseId, caseId)).orderBy(desc(followUps.createdAt));
  return q;
}

// ── payments / renewals ──────────────────────────────────────────────────────
export async function listPayments(limit = 100) {
  return db
    .select({ p: payments, m: members })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .orderBy(desc(payments.createdAt))
    .limit(limit);
}
export async function listRenewalOrders(limit = 100) {
  return db
    .select({ r: renewalOrders, m: members, p: plans })
    .from(renewalOrders)
    .innerJoin(members, eq(members.id, renewalOrders.memberId))
    .innerJoin(plans, eq(plans.id, renewalOrders.planId))
    .orderBy(desc(renewalOrders.createdAt))
    .limit(limit);
}

// ── add-ons ──────────────────────────────────────────────────────────────────
export async function listAddOns(activeOnly = false) {
  const rows = await db.select().from(addOns).orderBy(asc(addOns.type), asc(addOns.name));
  return activeOnly ? rows.filter((a) => a.active) : rows;
}
export async function listAddOnOrders(limit = 100) {
  return db
    .select({ o: addOnOrders, m: members, a: addOns })
    .from(addOnOrders)
    .innerJoin(members, eq(members.id, addOnOrders.memberId))
    .innerJoin(addOns, eq(addOns.id, addOnOrders.addonId))
    .orderBy(desc(addOnOrders.createdAt))
    .limit(limit);
}

// ── staff ────────────────────────────────────────────────────────────────────
export async function listStaff() {
  return db.select().from(staff).orderBy(asc(staff.role), asc(staff.name));
}

// ── notifications ────────────────────────────────────────────────────────────
export async function listNotifications(limit = 100) {
  return db
    .select({ n: notifications, m: members })
    .from(notifications)
    .innerJoin(members, eq(members.id, notifications.memberId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

// ── audit ────────────────────────────────────────────────────────────────────
export async function listAudit(limit = 100) {
  return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
}

// ── dashboard ────────────────────────────────────────────────────────────────
export async function dashboard() {
  const today = todayISO();
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const allMembers = await db.select().from(members);
  const allMemberships = await db.select().from(memberships);
  const activeIds = new Set(
    allMemberships.filter((m) => m.status === "active" && m.expiryDate >= today).map((m) => m.memberId),
  );
  const activeMembers = allMembers.filter((m) => m.status === "active" && activeIds.has(m.id)).length;

  const startToday = new Date();
  startToday.setHours(0, 0, 0, 0);
  const todayRows = await db.select().from(attendance).where(gte(attendance.checkedInAt, startToday));
  const weekRows = await db.select().from(attendance).where(gte(attendance.checkedInAt, weekAgo));
  const weekActive = new Set(weekRows.map((r) => r.memberId)).size;

  const cases = await db.select().from(noShowCases).where(eq(noShowCases.status, "open"));
  const resolved = await db
    .select()
    .from(noShowCases)
    .where(and(eq(noShowCases.status, "resolved"), gte(noShowCases.resolvedAt, weekAgo)));

  const due = allMemberships.filter(
    (m) => m.status === "active" && m.expiryDate >= today && daysBetween(today, m.expiryDate) <= 7,
  );

  const paid = await db.select().from(payments).where(eq(payments.status, "paid"));
  const monthStart = today.slice(0, 8) + "01";
  const renewalCollection = paid
    .filter((p) => p.purpose === "renewal" && p.createdAt.toISOString().slice(0, 10) >= monthStart)
    .reduce((s, p) => s + p.amount, 0);
  const addonRevenue = paid
    .filter((p) => p.purpose === "addon" && p.createdAt.toISOString().slice(0, 10) >= monthStart)
    .reduce((s, p) => s + p.amount, 0);

  return {
    activeMembers,
    todayCheckIns: todayRows.length,
    weekActive,
    openCases: cases.length,
    returnedMembers: resolved.length,
    renewalsDue: due.length,
    renewalCollection,
    addonRevenue,
  };
}

// ── data quality ─────────────────────────────────────────────────────────────
export async function dataQuality() {
  const alerts: { kind: string; message: string; entityId?: string }[] = [];
  const allMembers = await db.select().from(members);
  const allMemberships = await db.select().from(memberships);
  const allAddons = await db.select().from(addOns);
  const allPayments = await db.select().from(payments);
  const allAttendance = await db.select().from(attendance);

  for (const m of allMembers) {
    const ms = allMemberships.filter((x) => x.memberId === m.id);
    if (ms.length === 0) alerts.push({ kind: "missing_expiry", message: `${m.name} has no membership record`, entityId: m.id });
    for (const x of ms) {
      if (!x.expiryDate) alerts.push({ kind: "missing_expiry", message: `${m.name} membership has no expiry date`, entityId: x.id });
    }
  }
  for (const p of allPayments) {
    if (p.status === "paid" && !p.verifiedAt)
      alerts.push({ kind: "unverified_paid", message: `Payment ${p.providerRef} is paid but not verified`, entityId: p.id });
  }
  for (const a of allAttendance) {
    if (a.method === "assisted" && !a.reason)
      alerts.push({ kind: "attendance_no_reason", message: `Assisted check-in without reason (${a.id.slice(0, 8)})`, entityId: a.id });
  }
  for (const a of allAddons) {
    if (a.stock !== null && a.stock < 0)
      alerts.push({ kind: "negative_stock", message: `${a.name} has negative stock (${a.stock})`, entityId: a.id });
  }
  // trainer double booking: two active PT add-on orders for same trainer overlapping validity
  const ptOrders = await db
    .select({ o: addOnOrders, a: addOns })
    .from(addOnOrders)
    .innerJoin(addOns, eq(addOns.id, addOnOrders.addonId))
    .where(inArray(addOnOrders.status, ["paid", "fulfilled"]));
  const byTrainer = new Map<string, number>();
  for (const { a } of ptOrders) {
    if (a.type === "pt" && a.trainerId) byTrainer.set(a.trainerId, (byTrainer.get(a.trainerId) ?? 0) + 1);
  }
  for (const [tid, count] of byTrainer) {
    if (count > 1) alerts.push({ kind: "trainer_double_booking", message: `Trainer has ${count} active PT packages`, entityId: tid });
  }
  return alerts;
}
