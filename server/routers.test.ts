import { describe, expect, it, vi } from "vitest";
import { makeCaller } from "./_core/test-caller";

vi.mock("./_core/auth", () => {
  class AuthError extends Error {}
  return {
    authProvider: () => ({ login: vi.fn(), logout: vi.fn(), getSession: vi.fn() }),
    registerLocalUser: vi.fn(),
    AuthError,
    EmailTakenError: class EmailTakenError extends AuthError {},
  };
});

vi.mock("./_core/storage", () => ({
  storageCommit: vi.fn(),
  storageDeleteOwned: vi.fn(),
  storageListByOwner: vi.fn(),
  storagePutUrl: vi.fn(),
  StorageError: class StorageError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock("./_core/db", () => ({
  db: {},
  isUniqueViolation: () => false,
}));

vi.mock("./db", () => ({
  getActor: vi.fn(),
  getSetting: vi.fn(),
  setSetting: vi.fn(),
  audit: vi.fn(),
  listPlans: vi.fn(),
  updatePlan: vi.fn(),
  listMembers: vi.fn(),
  getMember: vi.fn(),
  getMemberByPhone: vi.fn(),
  updateMember: vi.fn(),
  activeMembership: vi.fn(),
  listMemberships: vi.fn(),
  listAttendance: vi.fn(),
  lastCheckIn: vi.fn(),
  todayCheckIns: vi.fn(),
  getWeekStreak: vi.fn(),
  listStreaks: vi.fn(),
  openCases: vi.fn(),
  listCases: vi.fn(),
  listFollowUps: vi.fn(),
  listPayments: vi.fn(),
  listRenewalOrders: vi.fn(),
  listAddOns: vi.fn(),
  listAddOnOrders: vi.fn(),
  listStaff: vi.fn(),
  listNotifications: vi.fn(),
  listAudit: vi.fn(),
  dashboard: vi.fn(),
  dataQuality: vi.fn(),
  todayISO: () => "2026-12-24",
  addDaysISO: (iso: string) => iso,
  daysBetween: () => 0,
  weekStartISO: () => "2026-12-21",
}));

const { appRouter } = await import("./routers");

describe("auth surface", () => {
  it("exposes me as null for anonymous callers", async () => {
    const caller = makeCaller({ user: null });
    const me = await caller.auth.me();
    expect(me).toBeNull();
  });

  it("rejects protected procedures without a session", async () => {
    const caller = makeCaller({ user: null });
    await expect(caller.member.home()).rejects.toThrow();
  });
});

describe("router shape", () => {
  it("registers member, owner and me routers", () => {
    expect(Object.keys(appRouter._def.procedures)).toEqual(
      expect.arrayContaining(["member.home", "owner.dashboard", "me"]),
    );
  });
});
