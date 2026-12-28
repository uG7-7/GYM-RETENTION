import { pgTable, uuid, text, timestamp, index, bigint, integer, boolean, date, uniqueIndex } from "drizzle-orm/pg-core";

// ── SYSTEM TABLES (do not edit) ──────────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    contentType: text("content_type"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("files_owner_idx").on(t.ownerId), index("files_created_idx").on(t.createdAt)],
);

// ── BUSINESS TABLES ──────────────────────────────────────────────────────────

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    role: text("role").notNull().default("staff"),
    phone: text("phone"),
    qualification: text("qualification"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("staff_user_idx").on(t.userId), index("staff_role_idx").on(t.role)],
);

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    durationMonths: integer("duration_months").notNull(),
    basePrice: integer("base_price").notNull(),
    discountPct: integer("discount_pct").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plans_active_idx").on(t.active)],
);

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    status: text("status").notNull().default("active"),
    joinedAt: date("joined_at").notNull(),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    preferredChannel: text("preferred_channel").notNull().default("whatsapp"),
    weeklyGoal: integer("weekly_goal").notNull().default(4),
    streakMode: text("streak_mode").notNull().default("weekly"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("members_phone_uq").on(t.phone),
    index("members_user_idx").on(t.userId),
    index("members_status_idx").on(t.status),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").notNull().references(() => plans.id),
    startDate: date("start_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    status: text("status").notNull().default("active"),
    pricePaid: integer("price_paid").notNull().default(0),
    paymentId: uuid("payment_id"),
    pauseStart: date("pause_start"),
    pauseEnd: date("pause_end"),
    pauseReason: text("pause_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("memberships_member_idx").on(t.memberId),
    index("memberships_expiry_idx").on(t.expiryDate),
    index("memberships_status_idx").on(t.status),
  ],
);

export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull().defaultNow(),
    method: text("method").notNull().default("qr"),
    source: text("source").notNull().default("online"),
    reason: text("reason"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("attendance_idem_uq").on(t.idempotencyKey),
    index("attendance_member_time_idx").on(t.memberId, t.checkedInAt),
  ],
);

export const streaks = pgTable(
  "streaks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    weekStart: date("week_start").notNull(),
    visits: integer("visits").notNull().default(0),
    goal: integer("goal").notNull().default(4),
    plannedVisits: integer("planned_visits").notNull().default(0),
    restDays: integer("rest_days").notNull().default(0),
    paused: boolean("paused").notNull().default(false),
    currentStreak: integer("current_streak").notNull().default(0),
    bestStreak: integer("best_streak").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("streaks_member_week_uq").on(t.memberId, t.weekStart)],
);

export const noShowCases = pgTable(
  "no_show_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    absentDays: integer("absent_days").notNull(),
    threshold: integer("threshold").notNull(),
    status: text("status").notNull().default("open"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolutionReason: text("resolution_reason"),
  },
  (t) => [
    index("noshow_member_status_idx").on(t.memberId, t.status),
    index("noshow_status_idx").on(t.status),
  ],
);

export const followUps = pgTable(
  "follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id").references(() => noShowCases.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => staff.id, { onDelete: "set null" }),
    outcome: text("outcome").notNull(),
    note: text("note"),
    nextActionDate: date("next_action_date"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("followups_case_idx").on(t.caseId), index("followups_member_idx").on(t.memberId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "set null" }),
    amount: integer("amount").notNull(),
    method: text("method").notNull().default("simulated"),
    status: text("status").notNull().default("created"),
    providerRef: text("provider_ref").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    receiptNo: text("receipt_no"),
    purpose: text("purpose").notNull().default("renewal"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("payments_provider_ref_uq").on(t.providerRef),
    uniqueIndex("payments_idem_uq").on(t.idempotencyKey),
    index("payments_member_idx").on(t.memberId),
    index("payments_status_idx").on(t.status),
  ],
);

export const renewalOrders = pgTable(
  "renewal_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").notNull().references(() => plans.id),
    amount: integer("amount").notNull(),
    discount: integer("discount").notNull().default(0),
    status: text("status").notNull().default("created"),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("renewal_orders_member_idx").on(t.memberId), index("renewal_orders_status_idx").on(t.status)],
);

export const addOns = pgTable(
  "add_ons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    validityDays: integer("validity_days").notNull().default(30),
    description: text("description"),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    qualification: text("qualification"),
    stock: integer("stock"),
    capacity: integer("capacity"),
    sessions: integer("sessions"),
    cancellationTerms: text("cancellation_terms"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("addons_type_idx").on(t.type), index("addons_active_idx").on(t.active)],
);

export const addOnOrders = pgTable(
  "add_on_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    addonId: uuid("addon_id").notNull().references(() => addOns.id),
    qty: integer("qty").notNull().default(1),
    amount: integer("amount").notNull(),
    status: text("status").notNull().default("pending"),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    sessionsTotal: integer("sessions_total").notNull().default(0),
    sessionsUsed: integer("sessions_used").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("addon_orders_member_idx").on(t.memberId), index("addon_orders_status_idx").on(t.status)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().references(() => members.id, { onDelete: "cascade" }),
    channel: text("channel").notNull().default("whatsapp"),
    template: text("template").notNull(),
    status: text("status").notNull().default("queued"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    meta: text("meta"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_member_status_idx").on(t.memberId, t.status)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: text("before"),
    after: text("after"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_entity_idx").on(t.entity, t.entityId)],
);

// legacy scaffold table (kept so the first migration stays consistent)
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    notes: text("notes"),
    coverUrl: text("cover_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_owner_idx").on(t.ownerId)],
);
