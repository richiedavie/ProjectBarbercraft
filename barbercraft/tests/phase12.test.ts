import { describe, it, expect, beforeEach, vi } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  completeBooking,
  markBookingNoShow,
  cancelBookingByCapster,
} from "@/server/services/bookings";
import {
  createShift,
  autoCompleteOverdueBookings,
} from "@/server/services/shifts";
import {
  recordEarning,
  markEarningPaid,
} from "@/server/services/wallet";
import * as walletService from "@/server/services/wallet";
import { runBackfill } from "../scripts/backfill-earnings";
import { getCapsterWalletData } from "@/lib/queries/capster";
import { getUserNotifications } from "@/server/services/notifications";
import { DomainError } from "@/server/errors";

describe("Phase 12 Automated Tests: Earnings & Payment Status Ledger", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
  });

  // 1. Satu earning per booking (klik ganda complete handled, owner lawan cron bersamaan handled)
  it("1. Satu earning per booking dihasilkan, klik ganda dan konkurensi cron ditangani secara idempotent", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Panggil completeBooking dua kali secara paralel (simulasi klik ganda / owner lawan cron)
    const results = await Promise.allSettled([
      completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id }),
      completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    expect(fulfilled.length).toBeGreaterThanOrEqual(1);

    // Cek bahwa baris Transaction untuk booking ini tepat SATU
    const txRows = await testPrisma.transaction.findMany({
      where: { bookingId: booking.id },
    });
    expect(txRows.length).toBe(1);
    expect(txRows[0].type).toBe("EARNING");
    expect(txRows[0].status).toBe("PENDING");
    expect(txRows[0].paidAt).toBeNull();
    expect(txRows[0].amount).toBe(shift.payAmount);
  });

  // 2. Tidak ada earning untuk NO_SHOW / CANCELLED
  it("2. Booking NO_SHOW atau CANCELLED tidak pernah menghasilkan catatan earning", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
      capsterCount: 2,
    });

    // shift masa depan untuk b2 agar bisa dibatalkan
    const shiftFuture = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() + 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 32 * 3600 * 1000),
    });

    const b1 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });

    const b2 = await createTestBooking({
      shiftId: shiftFuture.id,
      capsterId: capster2.profile.id,
      status: "ACCEPTED",
    });

    // b1 dijadikan NO_SHOW
    await markBookingNoShow({
      bookingId: b1.id,
      ownerUserId: owner.user.id,
      reason: "Tidak hadir tanpa kabar",
    });

    // b2 dibatalkan oleh capster
    await cancelBookingByCapster({
      bookingId: b2.id,
      capsterProfileId: capster2.profile.id,
      reason: "Mendadak sakit parah",
    });

    const txRows = await testPrisma.transaction.findMany({
      where: {
        bookingId: { in: [b1.id, b2.id] },
      },
    });
    expect(txRows.length).toBe(0);
  });

  // 3. Nominal earning berupa snapshot dan tidak berubah jika payAmount shift berubah di database
  it("3. Nominal earning merupakan snapshot dan tidak berubah sekalipun payAmount shift diubah di database", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const originalAmount = 250000;
    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    await completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id });

    // Verifikasi earning awal
    const txRecord = await testPrisma.transaction.findUnique({
      where: { bookingId: booking.id },
    });
    expect(txRecord?.amount).toBe(originalAmount);

    // Coba manipulasi langsung shift payAmount di DB
    await testPrisma.shift.update({
      where: { id: shift.id },
      data: { payAmount: 500000 },
    });

    // Earning di Transaction harus tetap 250000 (snapshot)
    const refreshedTx = await testPrisma.transaction.findUnique({
      where: { bookingId: booking.id },
    });
    expect(refreshedTx?.amount).toBe(originalAmount);
  });

  // 4. markEarningPaid otorisasi: owner lain ditolak
  it("4. markEarningPaid menolak eksekusi dari owner yang bukan pemilik barbershop terkait", async () => {
    const ownerA = await createTestOwner();
    const ownerB = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: ownerA.profile.id,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    await completeBooking({ bookingId: booking.id, ownerUserId: ownerA.user.id });

    const txRecord = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });

    // Owner B mencoba mark paid -> harus ditolak NOT_OWNER
    await expect(
      markEarningPaid({
        transactionId: txRecord.id,
        ownerUserId: ownerB.user.id,
      })
    ).rejects.toThrow(DomainError);

    // Status transaksi tetap PENDING
    const unchanged = await testPrisma.transaction.findUnique({
      where: { id: txRecord.id },
    });
    expect(unchanged?.status).toBe("PENDING");
    expect(unchanged?.paidAt).toBeNull();
  });

  // 5. markEarningPaid hanya PENDING ke COMPLETED dan bersifat idempotent
  it("5. markEarningPaid mengubah PENDING ke COMPLETED, mengisi paidAt, memicu notifikasi EARNING_PAID, dan idempotent", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    await completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id });

    const txRecord = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });

    // Tandai sudah dibayar pertama kali
    const paidResult = await markEarningPaid({
      transactionId: txRecord.id,
      ownerUserId: owner.user.id,
    });

    expect(paidResult?.status).toBe("COMPLETED");
    expect(paidResult?.paidAt).toBeInstanceOf(Date);

    // Verifikasi Capster menerima notifikasi EARNING_PAID
    const capsterNotifs = await getUserNotifications(capster.user.id);
    const paidNotif = capsterNotifs.find((n) => n.type === "EARNING_PAID");
    expect(paidNotif).toBeDefined();
    expect((paidNotif?.data as Record<string, unknown>).amount).toBe(shift.payAmount);

    // Panggil kedua kali (idempotent)
    const idempotentResult = await markEarningPaid({
      transactionId: txRecord.id,
      ownerUserId: owner.user.id,
    });
    expect(idempotentResult?.status).toBe("COMPLETED");
    expect(idempotentResult?.paidAt).toEqual(paidResult?.paidAt);
  });

  // 6. Batas minggu WIB pada query pendapatan (Senin 00:00 s/d Minggu 23:59 Asia/Jakarta)
  it("6. getCapsterWalletData mengagregasi pendapatan minggu ini tepat pada batas Senin 00:00 s/d Minggu 23:59 WIB", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // Hitung waktu saat ini dalam Asia/Jakarta
    const now = new Date();
    const jakartaTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const dayOfWeek = jakartaTime.getUTCDay();
    const distanceToMonday = (dayOfWeek + 6) % 7;

    const mondayJakarta = new Date(jakartaTime);
    mondayJakarta.setUTCDate(jakartaTime.getUTCDate() - distanceToMonday);
    mondayJakarta.setUTCHours(0, 0, 0, 0);

    const startOfWeekUtc = new Date(mondayJakarta.getTime() - 7 * 60 * 60 * 1000);

    // 1 menit sebelum Senin 00:00 WIB (minggu lalu)
    const justBeforeWeek = new Date(startOfWeekUtc.getTime() - 60 * 1000);
    // Tepat Senin 00:00 WIB (minggu ini)
    const startOfWeekTime = new Date(startOfWeekUtc.getTime() + 1000);

    const shiftA = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
    const shiftB = await createTestShift({ shopId: owner.profile.id, payAmount: 300000 });

    const bookingPast = await createTestBooking({
      shiftId: shiftA.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: bookingPast.id },
      data: { completedAt: justBeforeWeek },
    });
    await testPrisma.transaction.create({
      data: {
        userId: capster.user.id,
        bookingId: bookingPast.id,
        type: "EARNING",
        amount: 200000,
        status: "COMPLETED",
        paidAt: justBeforeWeek,
        createdAt: justBeforeWeek,
      },
    });

    const bookingThisWeek = await createTestBooking({
      shiftId: shiftB.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: bookingThisWeek.id },
      data: { completedAt: startOfWeekTime },
    });
    await testPrisma.transaction.create({
      data: {
        userId: capster.user.id,
        bookingId: bookingThisWeek.id,
        type: "EARNING",
        amount: 300000,
        status: "PENDING",
        createdAt: startOfWeekTime,
      },
    });

    const walletData = await getCapsterWalletData(capster.user.id);
    // Hanya bookingThisWeek (300.000) yang masuk minggu ini
    expect(walletData.metrics.weekEarnings).toBe(300000);
    expect(walletData.metrics.totalPaid).toBe(200000);
    expect(walletData.metrics.pendingPayment).toBe(300000);
  });

  // 7. Script backfill dry-run dan apply (idempotent)
  it("7. Script backfill-earnings mendukung mode dry-run default dan apply yang idempotent", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 250000,
    });

    // Buat booking COMPLETED tanpa transaksi
    const b = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: b.id },
      data: { completedAt: new Date() },
    });

    // 1. Dry-Run
    const dryRunRes = await runBackfill([]);
    expect(dryRunRes.count).toBe(1);
    expect(dryRunRes.applied).toBe(false);

    // Belum ada transaksi yang dibuat
    const countBefore = await testPrisma.transaction.count({
      where: { bookingId: b.id },
    });
    expect(countBefore).toBe(0);

    // 2. Apply
    const applyRes = await runBackfill(["--apply"]);
    expect(applyRes.count).toBe(1);
    expect(applyRes.applied).toBe(true);

    const txAfter = await testPrisma.transaction.findUnique({
      where: { bookingId: b.id },
    });
    expect(txAfter).toBeDefined();
    expect(txAfter?.amount).toBe(250000);
    expect(txAfter?.status).toBe("PENDING");

    // 3. Jalankan apply lagi -> Idempotent (count 0)
    const rerunRes = await runBackfill(["--apply"]);
    expect(rerunRes.count).toBe(0);
  });

  // 8. Cron auto-complete dan isolasi error per shift (satu shift rusak, shift lain tetap sukses)
  it("8. Cron auto-complete tetap memproses shift berikutnya jika salah satu shift mengalami error", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const cutoff = new Date(Date.now() - 30 * 3600 * 1000); // 30 jam yang lalu

    const shift1 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(cutoff.getTime() - 8 * 3600 * 1000),
      endAt: cutoff,
    });

    const shift2 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(cutoff.getTime() - 8 * 3600 * 1000),
      endAt: cutoff,
    });

    const b1 = await createTestBooking({
      shiftId: shift1.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });

    const b2 = await createTestBooking({
      shiftId: shift2.id,
      capsterId: capster2.profile.id,
      status: "ACCEPTED",
    });

    // Spy / stub: gagalkan recordEarning HANYA untuk shift1
    const originalRecordEarning = walletService.recordEarning;
    vi.spyOn(walletService, "recordEarning").mockImplementation(
      async (client, params) => {
        if (params.shiftId === shift1.id) {
          throw new Error("Simulasi database error pada shift1");
        }
        return await originalRecordEarning(client, params);
      }
    );

    // Jalankan cron auto-complete
    const cronResult = await autoCompleteOverdueBookings(10);

    // Shift2 harus tetap sukses terproses (processedShifts: 1)
    expect(cronResult.processedShifts).toBe(1);

    // Shift 1 gagal dan di-rollback: tetap ACCEPTED
    const refreshedB1 = await testPrisma.booking.findUnique({
      where: { id: b1.id },
    });
    expect(refreshedB1?.status).toBe("ACCEPTED");

    // Shift 2 berhasil: menjadi COMPLETED dan earning tercatat
    const refreshedB2 = await testPrisma.booking.findUnique({
      where: { id: b2.id },
    });
    expect(refreshedB2?.status).toBe("COMPLETED");

    const txB2 = await testPrisma.transaction.findUnique({
      where: { bookingId: b2.id },
    });
    expect(txB2?.status).toBe("PENDING");
  });

  // 9. Validasi ketat payAmount pada createShift (harus bilangan bulat positif)
  it("9. createShift menolak payAmount negatif, nol, atau desimal", async () => {
    const owner = await createTestOwner();

    // 1. payAmount negatif
    await expect(
      createShift({
        shopId: owner.profile.id,
        data: {
          title: "Shift Negatif",
          date: "2026-12-01",
          startTime: "10:00",
          endTime: "18:00",
          payAmount: -50000,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(DomainError);

    // 2. payAmount nol
    await expect(
      createShift({
        shopId: owner.profile.id,
        data: {
          title: "Shift Nol",
          date: "2026-12-01",
          startTime: "10:00",
          endTime: "18:00",
          payAmount: 0,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(DomainError);

    // 3. payAmount desimal
    await expect(
      createShift({
        shopId: owner.profile.id,
        data: {
          title: "Shift Desimal",
          date: "2026-12-01",
          startTime: "10:00",
          endTime: "18:00",
          payAmount: 150000.5,
          capsterCount: 1,
          requiredSkills: [],
        },
      })
    ).rejects.toThrow(DomainError);
  });
});
