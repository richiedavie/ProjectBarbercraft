import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { acceptApplicant } from "@/server/services/bookings";
import { createOrSelectPaymentOrder, handlePaymentWebhook } from "@/server/services/payments";
import { createBookingTip } from "@/server/services/tips";
import { getAuthorizedInvoiceData } from "@/server/services/invoice";
import {
  buildCapsterMonthlyFinanceCsv,
  buildOwnerMonthlyFinanceCsv,
  getCapsterMonthlyFinancialReport,
  getOwnerMonthlyFinancialReport,
} from "@/lib/queries/monthly-finance";
import { getSandboxWebhookToken } from "@/server/payments";

describe("Phase 29 Automated Tests: Invoice Resmi & Laporan Keuangan Bulanan WIB", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. InvoiceNumber persisten INV/BC/YYYYMM/... saat lunas & proteksi anti-IDOR pada getAuthorizedInvoiceData", async () => {
    const owner = await createTestOwner({ shopName: "Roots Kemang" });
    const outsiderOwner = await createTestOwner({ shopName: "Toko Luar" });
    const capster = await createTestCapster({ name: "Capster Resmi" });
    const outsiderCapster = await createTestCapster({ name: "Capster Luar" });
    const admin = await testPrisma.user.create({
      data: { email: "admin_inv@test.com", name: "Admin Inv", role: "ADMIN" },
    });

    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 300000,
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "PENDING",
    });

    await acceptApplicant({
      bookingId: booking.id,
      shopId: owner.profile.id,
      requireEscrow: true,
    });

    const order = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
    });

    await handlePaymentWebhook({
      rawBody: JSON.stringify({
        eventId: "evt_inv_1",
        eventType: "payment.paid",
        externalId: order.externalId,
        amount: order.totalAmount,
        status: "PAID",
        paidAt: "2026-11-15T10:00:00.000Z",
      }),
      headers: { "x-callback-token": getSandboxWebhookToken() },
    });

    const paidOrder = await testPrisma.paymentOrder.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(paidOrder.invoiceNumber).toMatch(/^INV\/BC\/202611\/[A-Z0-9]{6}$/);

    // Anti-IDOR: pihak luar ditolak FORBIDDEN
    await expect(
      getAuthorizedInvoiceData(booking.id, {
        id: outsiderOwner.user.id,
        role: "OWNER",
        suspendedAt: null,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      getAuthorizedInvoiceData(booking.id, {
        id: outsiderCapster.user.id,
        role: "CAPSTER",
        suspendedAt: null,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Owner, Capster terkait, & Admin diizinkan
    const invOwner = await getAuthorizedInvoiceData(booking.id, {
      id: owner.user.id,
      role: "OWNER",
      suspendedAt: null,
    });
    expect(invOwner.invoiceNumber).toBe(paidOrder.invoiceNumber);
    expect(invOwner.paymentStatus).toBe("PAID");
    expect(invOwner.platformFee).toBe(15000);
    expect(invOwner.ownerTotalAmount).toBe(315000);

    const invCapster = await getAuthorizedInvoiceData(booking.id, {
      id: capster.user.id,
      role: "CAPSTER",
      suspendedAt: null,
    });
    expect(invCapster.capsterNetAmount).toBe(300000);

    const invAdmin = await getAuthorizedInvoiceData(booking.id, {
      id: admin.id,
      role: "ADMIN",
      suspendedAt: null,
    });
    expect(invAdmin.viewMode).toBe("ADMIN");
  });

  it("2. Akurasi batas bulan WIB pada Laporan Keuangan Bulanan Owner & Capster + proteksi CSV injection", async () => {
    const owner = await createTestOwner({ shopName: "=SUM(1,2) Shop" });
    const capster = await createTestCapster({ name: "+CapsterFormula" });

    // Shift 1: 30 Nov 2026 pukul 23:30 WIB (= 2026-11-30T16:30:00Z) -> harus masuk November 2026
    const novStart = new Date("2026-11-30T16:30:00.000Z");
    const novEnd = new Date("2026-11-30T19:30:00.000Z");
    const shiftNov = await createTestShift({
      shopId: owner.profile.id,
      startAt: novStart,
      endAt: novEnd,
      payAmount: 200000,
    });
    const bNov = await createTestBooking({
      shiftId: shiftNov.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: bNov.id },
      data: { completedAt: novEnd },
    });
    await testPrisma.transaction.create({
      data: {
        bookingId: bNov.id,
        userId: capster.user.id,
        type: "EARNING",
        amount: 200000,
        status: "COMPLETED",
        paidAt: novEnd,
      },
    });
    await createBookingTip({
      bookingId: bNov.id,
      ownerUserId: owner.user.id,
      amount: 25000,
      requireEscrow: false,
    });

    // Shift 2: 1 Des 2026 pukul 00:30 WIB (= 2026-11-30T17:30:00Z) -> harus masuk Desember 2026, BUKAN November
    const decStart = new Date("2026-11-30T17:30:00.000Z");
    const decEnd = new Date("2026-11-30T20:30:00.000Z");
    const shiftDec = await createTestShift({
      shopId: owner.profile.id,
      startAt: decStart,
      endAt: decEnd,
      payAmount: 300000,
    });
    const bDec = await createTestBooking({
      shiftId: shiftDec.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.transaction.create({
      data: {
        bookingId: bDec.id,
        userId: capster.user.id,
        type: "EARNING",
        amount: 300000,
        status: "COMPLETED",
        paidAt: decEnd,
      },
    });

    const ownerNov = await getOwnerMonthlyFinancialReport(owner.profile.id, 2026, 11);
    expect(ownerNov.rows).toHaveLength(1);
    expect(ownerNov.summary.completedShiftsCount).toBe(1);
    expect(ownerNov.summary.totalBasePay).toBe(200000);
    expect(ownerNov.summary.totalTipsGiven).toBe(25000);
    expect(ownerNov.summary.grandTotalPaid).toBe(225000);

    const capsterNov = await getCapsterMonthlyFinancialReport(capster.profile.id, 2026, 11);
    expect(capsterNov.rows).toHaveLength(1);
    expect(capsterNov.summary.totalBaseEarnings).toBe(200000);
    expect(capsterNov.summary.totalTipsReceived).toBe(25000);
    expect(capsterNov.summary.totalDisbursed).toBe(225000);
    expect(capsterNov.summary.totalWorkHours).toBe(3);

    const ownerDec = await getOwnerMonthlyFinancialReport(owner.profile.id, 2026, 12);
    expect(ownerDec.rows).toHaveLength(1);
    expect(ownerDec.summary.totalBasePay).toBe(300000);

    // Cek UTF-8 BOM & proteksi CSV Formula Injection
    const ownerCsv = buildOwnerMonthlyFinanceCsv(ownerNov);
    expect(ownerCsv.startsWith("\uFEFF")).toBe(true);
    expect(ownerCsv).toContain("'+CapsterFormula");

    const capsterCsv = buildCapsterMonthlyFinanceCsv(capsterNov);
    expect(capsterCsv.startsWith("\uFEFF")).toBe(true);
    expect(capsterCsv).toContain("'=SUM(1,2) Shop");
  });
});
