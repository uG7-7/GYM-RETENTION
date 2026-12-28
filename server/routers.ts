// ── AGENT-OWNED: tRPC API surface ────────────────────────────────────────────
import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc";
import { authProvider, registerLocalUser, AuthError, EmailTakenError } from "./_core/auth";
import { db, isUniqueViolation } from "./_core/db";
import * as q from "./db";
import {
  addOnOrders,
  addOns,
  attendance,
  followUps,
  members,
  memberships,
  noShowCases,
  notifications,
  payments,
  plans,
  renewalOrders,
  streaks,
} from "../drizzle/schema";

const authRouter = router({
  me: publicProcedure.query(({ ctx }) => ctx.user),

  signup: publicProcedure
    .input(z.object({ email: z.email(), password: z.string().min(8), name: z.string().max(80).optional() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocalUser(input.email, input.password, input.name);
        await authProvider().login(ctx.c, input.email, input.password);
        return user;
      } catch (e: unknown) {
        if (e instanceof EmailTakenError) throw new TRPCError({ code: "CONFLICT", message: e.message });
        throw e;
      }
    }),

  login: publicProcedure
    .input(z.object({ email: z.email(), password: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await authProvider().login(ctx.c, input.email, input.password);
      } catch (e) {
        if (e instanceof AuthError) throw new TRPCError({ code: "UNAUTHORIZED", message: e.message });
        throw e;
      }
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    await authProvider().logout(ctx.c);
    return { ok: true };
  }),
});

// ── helpers ──────────────────────────────────────────────────────────────────
async function requireActor(userId: string) {
  const actor = await q.getActor(userId);
  if (!actor) throw new TRPCError({ code: "FORBIDDEN", message: "No gym profile is linked to this account." });
  return actor;
}
async function requireStaff(userId: string, roles: string[] = ["owner", "staff"]) {
  const actor = await requireActor(userId);
  if (actor.kind !== "staff" || !roles.includes(actor.staff.role))
    throw new TRPCError({ code: "FORBIDDEN", message: "You do not have permission for this action." });
  return actor.staff;
}
async function requireMember(userId: string) {
  const actor = await requireActor(userId);
  if (actor.kind !== "member") throw new TRPCError({ code: "FORBIDDEN", message: "Member access only." });
  return actor.member;
}

const QR_SLOT_SECONDS = 60;
function qrCodeForSlot(secret: string, slot: number) {
  const sig = createHmac("sha256", secret).update(String(slot)).digest("hex").slice(0, 8).toUpperCase();
  return `GYM-${slot}-${sig}`;
}
function verifyQr(code: string, secret: string, now = Date.now()) {
  const m = /^GYM-(\d+)-([A-F0-9]{8})$/.exec(code.trim().toUpperCase());
  if (!m) return { ok: false as const, reason: "invalid" };
  const slot = Number(m[1]);
  const current = Math.floor(now / 1000 / QR_SLOT_SECONDS);
  if (slot !== current && slot !== current - 1) return { ok: false as const, reason: "invalid" };
  if (qrCodeForSlot(secret, slot) !== `GYM-${slot}-${m[2]}`) return { ok: false as const, reason: "invalid" };
  return { ok: true as const, slot };
}

const DUPLICATE_WINDOW_MIN = 60;

async function recordCheckIn(input: {
  memberId: string;
  method: "qr" | "assisted";
  source: "online" | "offline_sync";
  reason?: string | null;
  createdBy?: string | null;
  idempotencyKey: string;
  at?: Date;
}) {
  const at = input.at ?? new Date();
  // duplicate window
  const since = new Date(at.getTime() - DUPLICATE_WINDOW_MIN * 60000);
  const [dup] = await db
    .select()
    .from(attendance)
    .where(and(eq(attendance.memberId, input.memberId), gte(attendance.checkedInAt, since)))
    .limit(1);
  if (dup) return { status: "duplicate" as const, at: dup.checkedInAt };

  try {
    const [row] = await db
      .insert(attendance)
      .values({
        memberId: input.memberId,
        checkedInAt: at,
        method: input.method,
        source: input.source,
        reason: input.reason ?? null,
        createdBy: input.createdBy ?? null,
        idempotencyKey: input.idempotencyKey,
      })
      .returning();
    if (!row) return { status: "duplicate" as const, at };
  } catch (e) {
    if (isUniqueViolation(e)) return { status: "duplicate" as const, at };
    throw e;
  }

  // streak update (weekly goal mode)
  const member = await q.getMember(input.memberId);
  const ws = q.weekStartISO(at);
  const existing = await q.getWeekStreak(input.memberId, ws);
  const goal = member?.weeklyGoal ?? 4;
  if (existing) {
    const visits = existing.visits + 1;
    const met = visits >= goal;
    await db
      .update(streaks)
      .set({
        visits,
        goal,
        currentStreak: met ? Math.max(existing.currentStreak, 1) : existing.currentStreak,
        bestStreak: Math.max(existing.bestStreak, met ? 1 : 0),
        updatedAt: new Date(),
      })
      .where(eq(streaks.id, existing.id));
  } else {
    await db.insert(streaks).values({
      memberId: input.memberId,
      weekStart: ws,
      visits: 1,
      goal,
      currentStreak: 0,
      bestStreak: 0,
    });
  }

  // resolve open no-show case
  const [openCase] = await db
    .select()
    .from(noShowCases)
    .where(and(eq(noShowCases.memberId, input.memberId), eq(noShowCases.status, "open")))
    .limit(1);
  if (openCase) {
    await db
      .update(noShowCases)
      .set({
        status: "resolved",
        resolvedAt: at,
        resolvedBy: input.createdBy ?? null,
        resolutionReason: "Returned to gym (check-in)",
      })
      .where(eq(noShowCases.id, openCase.id));
  }
  return { status: "success" as const, at };
}

// ── member router ────────────────────────────────────────────────────────────
const memberRouter = router({
  home: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    const ms = await q.activeMembership(m.id);
    const plan = ms ? (await q.listPlans()).find((p) => p.id === ms.planId) ?? null : null;
    const ws = q.weekStartISO();
    const streak = await q.getWeekStreak(m.id, ws);
    const last = await q.lastCheckIn(m.id);
    const today = q.todayISO();
    const daysLeft = ms ? q.daysBetween(today, ms.expiryDate) : null;
    const reminderDays = Number(await q.getSetting("reminder_days", "7"));
    return {
      member: m,
      membership: ms,
      plan,
      streak,
      lastCheckIn: last,
      daysLeft,
      reminderDays,
      showReminder: daysLeft !== null && daysLeft <= reminderDays,
    };
  }),

  qrCurrent: protectedProcedure.query(async ({ ctx }) => {
    await requireMember(ctx.user.id);
    const secret = await q.getSetting("gym_qr_secret", "demo-gym-secret");
    const slot = Math.floor(Date.now() / 1000 / QR_SLOT_SECONDS);
    return { code: qrCodeForSlot(secret, slot), expiresIn: QR_SLOT_SECONDS - (Math.floor(Date.now() / 1000) % QR_SLOT_SECONDS) };
  }),

  checkin: protectedProcedure
    .input(
      z.object({
        code: z.string().max(64),
        idempotencyKey: z.string().max(80),
        offline: z.boolean().optional(),
        at: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const m = await requireMember(ctx.user.id);
      const secret = await q.getSetting("gym_qr_secret", "demo-gym-secret");
      const at = input.at ? new Date(input.at) : new Date();
      const v = verifyQr(input.code, secret, at.getTime());
      if (!v.ok) return { status: "invalid" as const };

      const ms = await q.activeMembership(m.id);
      const today = q.todayISO(at);
      if (!ms) return { status: "expired" as const, message: "No membership found." };
      if (ms.status === "paused" || ms.status === "frozen")
        return { status: "paused" as const, message: "Membership is paused — check-in is not counted." };
      if (ms.status === "cancelled") return { status: "expired" as const, message: "Membership cancelled." };
      if (ms.expiryDate < today) return { status: "expired" as const, message: `Membership expired on ${ms.expiryDate}.` };

      const res = await recordCheckIn({
        memberId: m.id,
        method: "qr",
        source: input.offline ? "offline_sync" : "online",
        idempotencyKey: input.idempotencyKey,
        at,
      });
      return res;
    }),

  attendance: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    return q.listAttendance(m.id, 60);
  }),

  streak: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    const weeks = await q.listStreaks(m.id, 12);
    const ms = await q.activeMembership(m.id);
    return { member: m, weeks, membership: ms };
  }),

  renewOptions: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    const ms = await q.activeMembership(m.id);
    const all = await q.listPlans(true);
    const today = q.todayISO();
    const daysLeft = ms ? q.daysBetween(today, ms.expiryDate) : null;
    const reminderDays = Number(await q.getSetting("reminder_days", "7"));
    return {
      plans: all.filter((p) => [3, 6, 12].includes(p.durationMonths)),
      membership: ms,
      daysLeft,
      reminderDays,
      showReminder: daysLeft !== null && daysLeft <= reminderDays,
    };
  }),

  createRenewal: protectedProcedure
    .input(z.object({ planId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const m = await requireMember(ctx.user.id);
      const [plan] = await db.select().from(plans).where(eq(plans.id, input.planId)).limit(1);
      if (!plan || !plan.active) throw new TRPCError({ code: "NOT_FOUND", message: "Plan not available." });
      const discount = Math.round((plan.basePrice * plan.discountPct) / 100);
      const amount = plan.basePrice - discount;
      const [order] = await db
        .insert(renewalOrders)
        .values({ memberId: m.id, planId: plan.id, amount, discount, status: "created" })
        .returning();
      const [pay] = await db
        .insert(payments)
        .values({
          memberId: m.id,
          amount,
          status: "created",
          providerRef: `SIM-${randomUUID().slice(0, 8).toUpperCase()}`,
          idempotencyKey: `renew-${order.id}`,
          purpose: "renewal",
        })
        .returning();
      await db.update(renewalOrders).set({ paymentId: pay.id }).where(eq(renewalOrders.id, order.id));
      return { order, payment: pay, plan };
    }),

  payRenewal: protectedProcedure
    .input(z.object({ orderId: z.uuid(), outcome: z.enum(["paid", "failed"]) }))
    .mutation(async ({ ctx, input }) => {
      const m = await requireMember(ctx.user.id);
      const [order] = await db.select().from(renewalOrders).where(eq(renewalOrders.id, input.orderId)).limit(1);
      if (!order || order.memberId !== m.id) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found." });
      if (order.status === "paid") return { status: "paid" as const, already: true };
      if (!order.paymentId) throw new TRPCError({ code: "BAD_REQUEST", message: "No payment attached." });

      if (input.outcome === "failed") {
        await db.update(payments).set({ status: "failed" }).where(eq(payments.id, order.paymentId));
        await db.update(renewalOrders).set({ status: "failed" }).where(eq(renewalOrders.id, order.id));
        return { status: "failed" as const };
      }

      // mark pending then verify (simulated provider callback)
      await db.update(payments).set({ status: "pending" }).where(eq(payments.id, order.paymentId));
      await db.update(renewalOrders).set({ status: "pending" }).where(eq(renewalOrders.id, order.id));

      // verify: only one activation per payment
      const [pay] = await db.select().from(payments).where(eq(payments.id, order.paymentId)).limit(1);
      if (!pay) throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found." });
      if (pay.status === "paid") return { status: "paid" as const, already: true };

      const [plan] = await db.select().from(plans).where(eq(plans.id, order.planId)).limit(1);
      const today = q.todayISO();
      const current = await q.activeMembership(m.id);
      const base = current && current.expiryDate >= today ? current.expiryDate : today;
      const newExpiry = q.addDaysISO(base, (plan?.durationMonths ?? 1) * 30);
      const receiptNo = `RCPT-${Date.now().toString(36).toUpperCase()}`;

      const [updatedPay] = await db
        .update(payments)
        .set({ status: "paid", verifiedAt: new Date(), receiptNo })
        .where(and(eq(payments.id, pay.id), eq(payments.status, "pending")))
        .returning();
      if (!updatedPay) return { status: "paid" as const, already: true };

      const [ms] = await db
        .insert(memberships)
        .values({
          memberId: m.id,
          planId: order.planId,
          startDate: today,
          expiryDate: newExpiry,
          status: "active",
          pricePaid: order.amount,
          paymentId: pay.id,
        })
        .returning();
      await db.update(payments).set({ membershipId: ms.id }).where(eq(payments.id, pay.id));
      await db.update(renewalOrders).set({ status: "paid" }).where(eq(renewalOrders.id, order.id));
      await db.update(members).set({ status: "active" }).where(eq(members.id, m.id));
      await q.audit({
        actorId: ctx.user.id,
        actorName: m.name,
        action: "renewal.paid",
        entity: "membership",
        entityId: ms.id,
        after: { expiryDate: newExpiry, amount: order.amount, receiptNo },
      });
      return { status: "paid" as const, expiryDate: newExpiry, receiptNo };
    }),

  addons: protectedProcedure.query(async ({ ctx }) => {
    await requireMember(ctx.user.id);
    const list = await q.listAddOns(true);
    const trainers = await q.listStaff();
    return list.map((a) => ({
      ...a,
      trainerName: a.trainerId ? trainers.find((t) => t.id === a.trainerId)?.name ?? null : null,
    }));
  }),

  buyAddon: protectedProcedure
    .input(z.object({ addonId: z.uuid(), qty: z.number().int().min(1).max(5) }))
    .mutation(async ({ ctx, input }) => {
      const m = await requireMember(ctx.user.id);
      const [a] = await db.select().from(addOns).where(eq(addOns.id, input.addonId)).limit(1);
      if (!a || !a.active) throw new TRPCError({ code: "NOT_FOUND", message: "Add-on not available." });
      if (a.stock !== null && a.stock < input.qty)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Out of stock — please check back later." });
      const amount = a.price * input.qty;
      const [pay] = await db
        .insert(payments)
        .values({
          memberId: m.id,
          amount,
          status: "paid",
          verifiedAt: new Date(),
          providerRef: `SIM-${randomUUID().slice(0, 8).toUpperCase()}`,
          idempotencyKey: `addon-${randomUUID()}`,
          receiptNo: `RCPT-${Date.now().toString(36).toUpperCase()}`,
          purpose: "addon",
        })
        .returning();
      const [order] = await db
        .insert(addOnOrders)
        .values({
          memberId: m.id,
          addonId: a.id,
          qty: input.qty,
          amount,
          status: "paid",
          paymentId: pay.id,
          sessionsTotal: (a.sessions ?? 0) * input.qty,
        })
        .returning();
      if (a.stock !== null) {
        await db
          .update(addOns)
          .set({ stock: sql`${addOns.stock} - ${input.qty}` })
          .where(eq(addOns.id, a.id));
      }
      await q.audit({
        actorId: ctx.user.id,
        actorName: m.name,
        action: "addon.purchased",
        entity: "add_on_order",
        entityId: order.id,
        after: { addon: a.name, amount },
      });
      return { order, payment: pay };
    }),

  myAddonOrders: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    return db
      .select({ o: addOnOrders, a: addOns })
      .from(addOnOrders)
      .innerJoin(addOns, eq(addOns.id, addOnOrders.addonId))
      .where(eq(addOnOrders.memberId, m.id))
      .orderBy(desc(addOnOrders.createdAt))
      .limit(50);
  }),

  updatePrefs: protectedProcedure
    .input(
      z.object({
        preferredChannel: z.enum(["whatsapp", "sms", "none"]),
        marketingConsent: z.boolean(),
        weeklyGoal: z.number().int().min(1).max(7).optional(),
        streakMode: z.enum(["weekly", "planned"]).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const m = await requireMember(ctx.user.id);
      const [row] = await db
        .update(members)
        .set({
          preferredChannel: input.preferredChannel,
          marketingConsent: input.marketingConsent,
          ...(input.weeklyGoal ? { weeklyGoal: input.weeklyGoal } : {}),
          ...(input.streakMode ? { streakMode: input.streakMode } : {}),
        })
        .where(eq(members.id, m.id))
        .returning();
      await q.audit({
        actorId: ctx.user.id,
        actorName: m.name,
        action: "member.prefs_updated",
        entity: "member",
        entityId: m.id,
        after: input,
      });
      return row;
    }),

  myNotifications: protectedProcedure.query(async ({ ctx }) => {
    const m = await requireMember(ctx.user.id);
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.memberId, m.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
  }),
});

// ── owner / staff router ─────────────────────────────────────────────────────
const ownerRouter = router({
  dashboard: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return q.dashboard();
  }),

  redList: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    const cases = await q.openCases();
    const allStaff = await q.listStaff();
    const allPlans = await q.listPlans();
    const out = [];
    for (const { c, m } of cases) {
      const ms = await q.activeMembership(m.id);
      const last = await q.lastCheckIn(m.id);
      const [fu] = await db
        .select()
        .from(followUps)
        .where(eq(followUps.caseId, c.id))
        .orderBy(desc(followUps.createdAt))
        .limit(1);
      out.push({
        caseId: c.id,
        memberId: m.id,
        name: m.name,
        phone: m.phone,
        plan: ms ? allPlans.find((p) => p.id === ms.planId)?.name ?? "—" : "—",
        expiry: ms?.expiryDate ?? "—",
        lastCheckIn: last?.checkedInAt ?? null,
        absentDays: c.absentDays,
        trainer: m.trainerId ? allStaff.find((s) => s.id === m.trainerId)?.name ?? "—" : "—",
        lastFollowUp: fu ? { outcome: fu.outcome, at: fu.createdAt, nextActionDate: fu.nextActionDate } : null,
      });
    }
    return out;
  }),

  addFollowUp: protectedProcedure
    .input(
      z.object({
        caseId: z.uuid(),
        memberId: z.uuid(),
        outcome: z.enum(["will_return", "injured", "travelling", "timing", "unhappy", "no_response", "cancelled"]),
        note: z.string().max(500).optional(),
        nextActionDate: z.string().max(20).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner", "staff"]);
      const needsDate = ["will_return", "travelling", "timing", "no_response"].includes(input.outcome);
      if (needsDate && !input.nextActionDate)
        throw new TRPCError({ code: "BAD_REQUEST", message: "Next action date is required for this outcome." });
      const [row] = await db
        .insert(followUps)
        .values({
          caseId: input.caseId,
          memberId: input.memberId,
          staffId: s.id,
          outcome: input.outcome,
          note: input.note ?? null,
          nextActionDate: input.nextActionDate ?? null,
        })
        .returning();
      if (input.outcome === "cancelled") {
        await db
          .update(noShowCases)
          .set({ status: "dismissed", resolvedAt: new Date(), resolvedBy: ctx.user.id, resolutionReason: "Member cancelled" })
          .where(eq(noShowCases.id, input.caseId));
      }
      await q.audit({
        actorId: ctx.user.id,
        actorName: s.name,
        action: "followup.created",
        entity: "follow_up",
        entityId: row.id,
        after: input,
      });
      return row;
    }),

  members: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    const list = await q.listMembers();
    const allPlans = await q.listPlans();
    const allStaff = await q.listStaff();
    const out = [];
    for (const m of list) {
      const ms = await q.activeMembership(m.id);
      const last = await q.lastCheckIn(m.id);
      out.push({
        ...m,
        planName: ms ? allPlans.find((p) => p.id === ms.planId)?.name ?? "—" : "—",
        expiry: ms?.expiryDate ?? null,
        membershipStatus: ms?.status ?? null,
        lastCheckIn: last?.checkedInAt ?? null,
        trainerName: m.trainerId ? allStaff.find((s) => s.id === m.trainerId)?.name ?? null : null,
      });
    }
    return out;
  }),

  memberDetail: protectedProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await requireStaff(ctx.user.id, ["owner", "staff"]);
      const m = await q.getMember(input.id);
      if (!m) throw new TRPCError({ code: "NOT_FOUND", message: "Member not found." });
      const ms = await q.listMemberships(m.id);
      const att = await q.listAttendance(m.id, 20);
      const cases = await db.select().from(noShowCases).where(eq(noShowCases.memberId, m.id)).orderBy(desc(noShowCases.openedAt)).limit(10);
      const fus = await db.select().from(followUps).where(eq(followUps.memberId, m.id)).orderBy(desc(followUps.createdAt)).limit(10);
      return { member: m, memberships: ms, attendance: att, cases, followUps: fus };
    }),

  pauseMembership: protectedProcedure
    .input(z.object({ membershipId: z.uuid(), pauseStart: z.string().max(20), pauseEnd: z.string().max(20), reason: z.string().min(3).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [before] = await db.select().from(memberships).where(eq(memberships.id, input.membershipId)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found." });
      const [row] = await db
        .update(memberships)
        .set({ status: "paused", pauseStart: input.pauseStart, pauseEnd: input.pauseEnd, pauseReason: input.reason })
        .where(eq(memberships.id, input.membershipId))
        .returning();
      await db.update(members).set({ status: "paused" }).where(eq(members.id, before.memberId));
      await q.audit({
        actorId: ctx.user.id,
        actorName: s.name,
        action: "membership.paused",
        entity: "membership",
        entityId: input.membershipId,
        before,
        after: row,
        reason: input.reason,
      });
      return row;
    }),

  resumeMembership: protectedProcedure
    .input(z.object({ membershipId: z.uuid(), reason: z.string().min(3).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [before] = await db.select().from(memberships).where(eq(memberships.id, input.membershipId)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Membership not found." });
      const [row] = await db
        .update(memberships)
        .set({ status: "active", pauseStart: null, pauseEnd: null, pauseReason: null })
        .where(eq(memberships.id, input.membershipId))
        .returning();
      await db.update(members).set({ status: "active" }).where(eq(members.id, before.memberId));
      await q.audit({
        actorId: ctx.user.id,
        actorName: s.name,
        action: "membership.resumed",
        entity: "membership",
        entityId: input.membershipId,
        before,
        after: row,
        reason: input.reason,
      });
      return row;
    }),

  assistedCheckIn: protectedProcedure
    .input(z.object({ memberId: z.uuid(), reason: z.string().min(3).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner", "staff"]);
      const m = await q.getMember(input.memberId);
      if (!m) throw new TRPCError({ code: "NOT_FOUND", message: "Member not found." });
      const ms = await q.activeMembership(m.id);
      const today = q.todayISO();
      if (!ms || ms.expiryDate < today) throw new TRPCError({ code: "BAD_REQUEST", message: "Membership expired — cannot check in." });
      if (ms.status === "paused" || ms.status === "frozen")
        throw new TRPCError({ code: "BAD_REQUEST", message: "Membership is paused — resume it first." });
      const res = await recordCheckIn({
        memberId: m.id,
        method: "assisted",
        source: "online",
        reason: input.reason,
        createdBy: ctx.user.id,
        idempotencyKey: `assisted-${randomUUID()}`,
      });
      await q.audit({
        actorId: ctx.user.id,
        actorName: s.name,
        action: "attendance.assisted",
        entity: "attendance",
        entityId: m.id,
        after: { status: res.status },
        reason: input.reason,
      });
      return res;
    }),

  todayCheckIns: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    const rows = await q.todayCheckIns();
    return rows.map(({ a, m }) => ({
      id: a.id,
      memberId: m.id,
      name: m.name,
      phone: m.phone,
      at: a.checkedInAt,
      method: a.method,
      source: a.source,
      reason: a.reason,
    }));
  }),

  plans: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    return q.listPlans();
  }),

  updatePlan: protectedProcedure
    .input(z.object({ id: z.uuid(), basePrice: z.number().int().min(0).max(1000000).optional(), discountPct: z.number().int().min(0).max(100).optional(), active: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [before] = await db.select().from(plans).where(eq(plans.id, input.id)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Plan not found." });
      const row = await q.updatePlan(input.id, { basePrice: input.basePrice, discountPct: input.discountPct, active: input.active });
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "plan.updated", entity: "plan", entityId: input.id, before, after: row });
      return row;
    }),

  addons: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    const list = await q.listAddOns();
    const allStaff = await q.listStaff();
    return list.map((a) => ({ ...a, trainerName: a.trainerId ? allStaff.find((t) => t.id === a.trainerId)?.name ?? null : null }));
  }),

  updateAddon: protectedProcedure
    .input(z.object({ id: z.uuid(), price: z.number().int().min(0).max(1000000).optional(), stock: z.number().int().min(0).max(10000).optional(), capacity: z.number().int().min(0).max(10000).optional(), active: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [before] = await db.select().from(addOns).where(eq(addOns.id, input.id)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Add-on not found." });
      const patch: Record<string, unknown> = {};
      if (input.price !== undefined) patch.price = input.price;
      if (input.stock !== undefined) patch.stock = input.stock;
      if (input.capacity !== undefined) patch.capacity = input.capacity;
      if (input.active !== undefined) patch.active = input.active;
      const [row] = await db.update(addOns).set(patch).where(eq(addOns.id, input.id)).returning();
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "addon.updated", entity: "add_on", entityId: input.id, before, after: row });
      return row;
    }),

  addonOrders: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner", "staff"]);
    return q.listAddOnOrders(100);
  }),

  fulfilAddonOrder: protectedProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner", "staff"]);
      const [row] = await db
        .update(addOnOrders)
        .set({ status: "fulfilled" })
        .where(and(eq(addOnOrders.id, input.id), eq(addOnOrders.status, "paid")))
        .returning();
      if (!row) throw new TRPCError({ code: "BAD_REQUEST", message: "Order is not in a paid state." });
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "addon_order.fulfilled", entity: "add_on_order", entityId: input.id });
      return row;
    }),

  useSession: protectedProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner", "staff"]);
      const [before] = await db.select().from(addOnOrders).where(eq(addOnOrders.id, input.id)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found." });
      if (before.sessionsUsed >= before.sessionsTotal)
        throw new TRPCError({ code: "BAD_REQUEST", message: "No sessions left on this package." });
      const [row] = await db
        .update(addOnOrders)
        .set({ sessionsUsed: before.sessionsUsed + 1 })
        .where(eq(addOnOrders.id, input.id))
        .returning();
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "pt.session_used", entity: "add_on_order", entityId: input.id, before, after: row });
      return row;
    }),

  renewals: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    const orders = await q.listRenewalOrders(100);
    const pays = await q.listPayments(100);
    return { orders, payments: pays };
  }),

  verifyPayment: protectedProcedure
    .input(z.object({ paymentId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [p] = await db.select().from(payments).where(eq(payments.id, input.paymentId)).limit(1);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found." });
      if (p.status !== "pending") throw new TRPCError({ code: "BAD_REQUEST", message: "Only pending payments can be verified." });
      const [row] = await db
        .update(payments)
        .set({ status: "paid", verifiedAt: new Date(), receiptNo: p.receiptNo ?? `RCPT-${Date.now().toString(36).toUpperCase()}` })
        .where(and(eq(payments.id, p.id), eq(payments.status, "pending")))
        .returning();
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "payment.verified", entity: "payment", entityId: p.id, before: p, after: row });
      return row;
    }),

  refundPayment: protectedProcedure
    .input(z.object({ paymentId: z.uuid(), reason: z.string().min(3).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      const [p] = await db.select().from(payments).where(eq(payments.id, input.paymentId)).limit(1);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found." });
      if (p.status !== "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "Only paid payments can be refunded." });
      const [row] = await db.update(payments).set({ status: "refunded" }).where(eq(payments.id, p.id)).returning();
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "payment.refunded", entity: "payment", entityId: p.id, before: p, after: row, reason: input.reason });
      return row;
    }),

  staff: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return q.listStaff();
  }),

  settings: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return {
      noShowThresholdDays: Number(await q.getSetting("no_show_threshold_days", "10")),
      reminderDays: Number(await q.getSetting("reminder_days", "7")),
      reminderWindows: await q.getSetting("reminder_windows", "14,7,3,0"),
      gymQrSecret: await q.getSetting("gym_qr_secret", "demo-gym-secret"),
    };
  }),

  updateSettings: protectedProcedure
    .input(z.object({ noShowThresholdDays: z.number().int().min(1).max(60).optional(), reminderDays: z.number().int().min(1).max(30).optional(), reminderWindows: z.string().max(40).optional() }))
    .mutation(async ({ ctx, input }) => {
      const s = await requireStaff(ctx.user.id, ["owner"]);
      if (input.noShowThresholdDays !== undefined) await q.setSetting("no_show_threshold_days", String(input.noShowThresholdDays));
      if (input.reminderDays !== undefined) await q.setSetting("reminder_days", String(input.reminderDays));
      if (input.reminderWindows !== undefined) await q.setSetting("reminder_windows", input.reminderWindows);
      await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "settings.updated", entity: "settings", after: input });
      return { ok: true };
    }),

  audit: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return q.listAudit(100);
  }),

  notifications: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return q.listNotifications(100);
  }),

  // ── automations ────────────────────────────────────────────────────────────
  runNoShowScan: protectedProcedure.mutation(async ({ ctx }) => {
    const s = await requireStaff(ctx.user.id, ["owner"]);
    const threshold = Number(await q.getSetting("no_show_threshold_days", "10"));
    const today = q.todayISO();
    const allMembers = await q.listMembers();
    let opened = 0;
    for (const m of allMembers) {
      if (m.status !== "active") continue;
      const ms = await q.activeMembership(m.id);
      if (!ms || ms.status !== "active" || ms.expiryDate < today) continue;
      const last = await q.lastCheckIn(m.id);
      const absentDays = last ? q.daysBetween(q.todayISO(last.checkedInAt), today) : q.daysBetween(ms.startDate, today);
      if (absentDays < threshold) continue;
      const [existing] = await db
        .select()
        .from(noShowCases)
        .where(and(eq(noShowCases.memberId, m.id), eq(noShowCases.status, "open")))
        .limit(1);
      if (existing) continue;
      await db.insert(noShowCases).values({ memberId: m.id, absentDays, threshold, status: "open" });
      opened++;
    }
    await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "automation.no_show_scan", entity: "no_show_case", after: { opened, threshold } });
    return { opened, threshold };
  }),

  runReminders: protectedProcedure.mutation(async ({ ctx }) => {
    const s = await requireStaff(ctx.user.id, ["owner"]);
    const windows = (await q.getSetting("reminder_windows", "14,7,3,0")).split(",").map((x) => Number(x.trim())).filter((n) => !Number.isNaN(n));
    const today = q.todayISO();
    const allMembers = await q.listMembers();
    let queued = 0;
    let skipped = 0;
    for (const m of allMembers) {
      const ms = await q.activeMembership(m.id);
      if (!ms || ms.status !== "active") continue;
      const daysLeft = q.daysBetween(today, ms.expiryDate);
      if (!windows.includes(daysLeft)) continue;
      const template = `renewal_reminder_${daysLeft}d`;
      const [existing] = await db
        .select()
        .from(notifications)
        .where(and(eq(notifications.memberId, m.id), eq(notifications.template, template)))
        .limit(1);
      if (existing) continue;
      const optedOut = m.preferredChannel === "none" || !m.marketingConsent;
      await db.insert(notifications).values({
        memberId: m.id,
        channel: m.preferredChannel,
        template,
        status: optedOut ? "opted_out" : "queued",
        meta: JSON.stringify({ daysLeft, expiry: ms.expiryDate }),
      });
      if (optedOut) skipped++;
      else queued++;
    }
    await q.audit({ actorId: ctx.user.id, actorName: s.name, action: "automation.renewal_reminders", entity: "notification", after: { queued, skipped, windows } });
    return { queued, skipped, windows };
  }),

  dailySummary: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    const d = await q.dashboard();
    const today = q.todayISO();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const newCases = await db.select().from(noShowCases).where(gte(noShowCases.openedAt, start));
    const fus = await db.select().from(followUps).where(gte(followUps.createdAt, start));
    const pays = await db.select().from(payments).where(and(eq(payments.status, "paid"), gte(payments.verifiedAt, start)));
    const addonOrdersToday = await db.select().from(addOnOrders).where(gte(addOnOrders.createdAt, start));
    return {
      date: today,
      checkIns: d.todayCheckIns,
      newRiskCases: newCases.length,
      followUps: fus.length,
      renewals: pays.filter((p) => p.purpose === "renewal").length,
      renewalAmount: pays.filter((p) => p.purpose === "renewal").reduce((s, p) => s + p.amount, 0),
      addonActions: addonOrdersToday.length,
      addonAmount: addonOrdersToday.reduce((s, o) => s + o.amount, 0),
    };
  }),

  dataQuality: protectedProcedure.query(async ({ ctx }) => {
    await requireStaff(ctx.user.id, ["owner"]);
    return q.dataQuality();
  }),
});

export const appRouter = router({
  auth: authRouter,
  member: memberRouter,
  owner: ownerRouter,
  me: protectedProcedure.query(async ({ ctx }) => {
    const actor = await q.getActor(ctx.user.id);
    return {
      user: ctx.user,
      actor: actor
        ? actor.kind === "staff"
          ? { kind: "staff" as const, role: actor.staff.role, name: actor.staff.name, staffId: actor.staff.id }
          : { kind: "member" as const, name: actor.member.name, memberId: actor.member.id }
        : null,
    };
  }),
});

export type AppRouter = typeof appRouter;
