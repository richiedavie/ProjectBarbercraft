import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  getAdminAnalytics,
  getCapsterAnalytics,
  getOwnerAnalytics,
} from "@/lib/queries/analytics";
import { buildCsv, escapeCsvCell } from "@/lib/csv";

describe("Phase 17 Automated Tests: Analytics & Safe CSV Export", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Akurasi agregasi Owner (fill rate, pengeluaran bulanan, repeat capster) & Capster (jam kerja, pendapatan)", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster({ name: "Capster Andalan" });

    const now = new Date();
    const start = new Date(now.getTime() - 6 * 60 * 60 * 1000);
    const end = new Date(now.getTime() - 2 * 60 * 60 * 1000); // 4 jam

    const shift = await createTestShift({
      shopId: owner.profile.id,
      status: "COMPLETED",
      capsterCount: 1,
      payAmount: 250000,
      startAt: start,
      endAt: end,
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });

    await testPrisma.transaction.create({
      data: {
        bookingId: booking.id,
        userId: capster.user.id,
        type: "EARNING",
        amount: 250000,
        status: "COMPLETED",
        paidAt: now,
      },
    });

    const ownerStats = await getOwnerAnalytics(owner.user.id);
    expect(ownerStats.totalPaid).toBe(250000);
    expect(ownerStats.fillRatePercent).toBe(100);
    expect(ownerStats.completedShiftsCount).toBe(1);
    expect(ownerStats.repeatCapsters).toHaveLength(1);
    expect(ownerStats.repeatCapsters[0].name).toBe("Capster Andalan");

    const capsterStats = await getCapsterAnalytics(capster.user.id);
    expect(capsterStats.totalPaid).toBe(250000);
    expect(capsterStats.totalWorkHours).toBe(4);
    expect(capsterStats.avgEarningPerShift).toBe(250000);

    const adminStats = await getAdminAnalytics();
    expect(adminStats.applicationAcceptanceRate).toBe(100);
  });

  it("2. Output CSV diawali UTF-8 BOM (\\uFEFF) dan menetralkan formula injection (=, +, -, @)", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("\"'=SUM(A1:A2)\"");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("\"'+cmd|' /C calc'!A0\"");
    expect(escapeCsvCell("-100")).toBe("\"'-100\"");
    expect(escapeCsvCell("@evil")).toBe("\"'@evil\"");

    const csv = buildCsv(["Nama", "Catatan"], [["=HACK", "Normal"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\"'=HACK\"");
  });
});

