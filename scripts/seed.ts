import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../server/_core/db";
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
  settings,
  staff,
  streaks,
  users,
} from "../drizzle/schema";
import { eq } from "drizzle-orm";

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}
function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}
function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

async function main() {
  const existing = await db.select().from(plans).limit(1);
  if (existing.length > 0) {
    console.log("already seeded");
    return;
  }

  const pw = await bcrypt.hash("gym12345", 10);

  // accounts
  const [ownerUser] = await db
    .insert(users)
    .values({ email: "owner@ironhouse.in", passwordHash: pw, name: "Rajesh Kulkarni", role: "user" })
    .returning();
  const [staffUser] = await db
    .insert(users)
    .values({ email: "desk@ironhouse.in", passwordHash: pw, name: "Priya Deshmukh", role: "user" })
    .returning();
  const [memberUser] = await db
    .insert(users)
    .values({ email: "member@ironhouse.in", passwordHash: pw, name: "Amit Sharma", role: "user" })
    .returning();

  // staff
  const [owner] = await db
    .insert(staff)
    .values({ userId: ownerUser.id, name: "Rajesh Kulkarni", role: "owner", phone: "9822011001" })
    .returning();
  const [desk] = await db
    .insert(staff)
    .values({ userId: staffUser.id, name: "Priya Deshmukh", role: "staff", phone: "9822011002" })
    .returning();
  const trainers = await db
    .insert(staff)
    .values([
      { name: "Sandeep Patil", role: "trainer", phone: "9822011003", qualification: "ACSM Certified Personal Trainer" },
      { name: "Neha Joshi", role: "trainer", phone: "9822011004", qualification: "ISSA Certified Trainer, Nutrition Coach" },
      { name: "Vikram Rao", role: "trainer", phone: "9822011005", qualification: "NSCA-CPT, Strength & Conditioning" },
    ])
    .returning();

  // plans
  const planRows = await db
    .insert(plans)
    .values([
      { name: "Monthly", durationMonths: 1, basePrice: 1200, discountPct: 0 },
      { name: "Quarterly", durationMonths: 3, basePrice: 3200, discountPct: 10 },
      { name: "Half-Yearly", durationMonths: 6, basePrice: 5800, discountPct: 15 },
      { name: "Yearly", durationMonths: 12, basePrice: 10000, discountPct: 20 },
    ])
    .returning();
  const [monthly, quarterly, halfYearly, yearly] = planRows;

  // settings
  await db.insert(settings).values([
    { key: "no_show_threshold_days", value: "10" },
    { key: "reminder_days", value: "7" },
    { key: "reminder_windows", value: "14,7,3,0" },
    { key: "gym_qr_secret", value: "ironhouse-demo-secret" },
  ]);

  // add-ons
  const addonRows = await db
    .insert(addOns)
    .values([
      {
        type: "pt",
        name: "Personal Training — 8 sessions",
        price: 4000,
        validityDays: 30,
        description: "One-on-one coaching, 8 sessions in 30 days. Form correction and progressive plan.",
        trainerId: trainers[0].id,
        qualification: "ACSM Certified Personal Trainer",
        capacity: 12,
        sessions: 8,
        cancellationTerms: "Cancel before first session for full refund. After that, unused sessions are non-refundable.",
      },
      {
        type: "pt",
        name: "Personal Training — 12 sessions",
        price: 5500,
        validityDays: 45,
        description: "12 sessions over 45 days with a dedicated trainer.",
        trainerId: trainers[2].id,
        qualification: "NSCA-CPT, Strength & Conditioning",
        capacity: 10,
        sessions: 12,
        cancellationTerms: "Cancel before first session for full refund. After that, unused sessions are non-refundable.",
      },
      {
        type: "diet",
        name: "Custom Diet Plan — 1 month",
        price: 1500,
        validityDays: 30,
        description: "Personalised Indian meal plan based on your goals and food preferences. Not medical advice.",
        trainerId: trainers[1].id,
        qualification: "ISSA Certified Trainer, Nutrition Coach",
        capacity: 20,
        cancellationTerms: "Refund within 48 hours if the plan has not been shared yet.",
      },
      {
        type: "supplement",
        name: "Whey Protein — 1 kg",
        price: 2200,
        validityDays: 30,
        description: "1 kg whey protein concentrate. Pick up at the front desk.",
        stock: 14,
        cancellationTerms: "Sealed products can be returned within 7 days. Opened products are non-returnable.",
      },
      {
        type: "supplement",
        name: "Creatine Monohydrate — 250 g",
        price: 900,
        validityDays: 30,
        description: "250 g creatine monohydrate. Pick up at the front desk.",
        stock: 3,
        cancellationTerms: "Sealed products can be returned within 7 days. Opened products are non-returnable.",
      },
    ])
    .returning();

  // 30 members
  const names = [
    "Amit Sharma", "Priya Nair", "Rohit Verma", "Sneha Kulkarni", "Vikram Singh",
    "Anjali Desai", "Suresh Yadav", "Kavita Joshi", "Manish Gupta", "Pooja Reddy",
    "Arjun Mehta", "Neha Patil", "Deepak Chauhan", "Ritu Agarwal", "Sanjay Pawar",
    "Meera Iyer", "Karan Malhotra", "Shweta Tiwari", "Nitin Bansal", "Divya Menon",
    "Rahul Dubey", "Anita Rao", "Prakash Shetty", "Swati Mishra", "Ajay Thakur",
    "Lakshmi Pillai", "Harsh Vardhan", "Nisha Kapoor", "Gaurav Saxena", "Rekha Bhatt",
  ];

  const memberRows = [];
  for (let i = 0; i < names.length; i++) {
    const isDemo = i === 0;
    const [m] = await db
      .insert(members)
      .values({
        userId: isDemo ? memberUser.id : null,
        name: names[i],
        phone: `98220${String(20000 + i).slice(-5)}`,
        email: isDemo ? "member@ironhouse.in" : null,
        status: "active",
        joinedAt: iso(daysAgo(120 + i * 3)),
        trainerId: trainers[i % 3].id,
        marketingConsent: i % 4 !== 0,
        preferredChannel: i % 5 === 0 ? "sms" : "whatsapp",
        weeklyGoal: 4,
        streakMode: "weekly",
      })
      .returning();
    memberRows.push(m);
  }

  // memberships: 5 expiring within 7 days, rest spread
  const today = new Date();
  for (let i = 0; i < memberRows.length; i++) {
    const m = memberRows[i];
    let plan = planRows[i % 4];
    let expiry: Date;
    if (i < 5) {
      expiry = addDays(today, i + 1); // 1..5 days
      plan = i % 2 === 0 ? monthly : quarterly;
    } else if (i < 11) {
      expiry = addDays(today, 20 + i);
      plan = quarterly;
    } else {
      expiry = addDays(today, 40 + i * 5);
      plan = i % 3 === 0 ? yearly : halfYearly;
    }
    const start = addDays(expiry, -plan.durationMonths * 30);
    await db.insert(memberships).values({
      memberId: m.id,
      planId: plan.id,
      startDate: iso(start),
      expiryDate: iso(expiry),
      status: "active",
      pricePaid: plan.basePrice - Math.round((plan.basePrice * plan.discountPct) / 100),
    });
  }

  // attendance: 6 members absent 10-20 days (indices 5..10), others recent
  for (let i = 0; i < memberRows.length; i++) {
    const m = memberRows[i];
    if (i >= 5 && i <= 10) {
      const absent = 10 + (i - 5) * 2; // 10,12,14,16,18,20
      await db.insert(attendance).values({
        memberId: m.id,
        checkedInAt: daysAgo(absent),
        method: "qr",
        source: "online",
        idempotencyKey: `seed-${m.id}-last`,
      });
      continue;
    }
    // recent visits over last 10 days
    const visits = 3 + (i % 4);
    for (let v = 0; v < visits; v++) {
      const d = daysAgo(v * 2 + (i % 2));
      d.setHours(7 + (i % 10), 15, 0, 0);
      await db.insert(attendance).values({
        memberId: m.id,
        checkedInAt: d,
        method: v === 0 && i % 7 === 0 ? "assisted" : "qr",
        source: "online",
        reason: v === 0 && i % 7 === 0 ? "Forgot phone at home" : null,
        idempotencyKey: `seed-${m.id}-${v}`,
      });
    }
  }

  // streaks for current week
  const ws = new Date();
  const day = ws.getDay();
  ws.setDate(ws.getDate() - (day === 0 ? 6 : day - 1));
  for (let i = 0; i < memberRows.length; i++) {
    await db.insert(streaks).values({
      memberId: memberRows[i].id,
      weekStart: iso(ws),
      visits: i < 5 ? 2 : 3,
      goal: 4,
      currentStreak: i % 3,
      bestStreak: 4 + (i % 5),
    });
  }

  // no-show cases for the 6 absent members
  for (let i = 5; i <= 10; i++) {
    const absent = 10 + (i - 5) * 2;
    const [c] = await db
      .insert(noShowCases)
      .values({ memberId: memberRows[i].id, absentDays: absent, threshold: 10, status: "open" })
      .returning();
    if (i === 5) {
      await db.insert(followUps).values({
        caseId: c.id,
        memberId: memberRows[i].id,
        staffId: desk.id,
        outcome: "no_response",
        note: "Called once, no answer. Will try WhatsApp.",
        nextActionDate: iso(addDays(today, 2)),
      });
    }
  }

  // a couple of paid payments + addon orders
  const [pay1] = await db
    .insert(payments)
    .values({
      memberId: memberRows[0].id,
      amount: 1200,
      status: "paid",
      verifiedAt: daysAgo(20),
      providerRef: "SIM-SEED0001",
      idempotencyKey: "seed-pay-1",
      receiptNo: "RCPT-SEED01",
      purpose: "renewal",
    })
    .returning();
  await db.insert(addOnOrders).values({
    memberId: memberRows[0].id,
    addonId: addonRows[0].id,
    qty: 1,
    amount: 4000,
    status: "paid",
    paymentId: pay1.id,
    sessionsTotal: 8,
    sessionsUsed: 2,
  });
  await db.insert(notifications).values({
    memberId: memberRows[0].id,
    channel: "whatsapp",
    template: "renewal_reminder_7d",
    status: "queued",
    meta: JSON.stringify({ daysLeft: 7 }),
  });

  console.log("seeded", { owner: owner.name, desk: desk.name, members: memberRows.length });
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
