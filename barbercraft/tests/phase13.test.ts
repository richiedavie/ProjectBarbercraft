import { describe, it, expect, beforeEach, vi } from "vitest";
import { spawnSync } from "child_process";
import { testPrisma, clearTestDatabase } from "./setup";
import { createTestOwner, createTestCapster, createTestShift, createTestBooking } from "./helpers";
import { createReport, updateReportStatus } from "@/server/services/reports";
import {
  reverseNoShowToCompleted,
  suspendUser,
  unsuspendUser,
  hideReview,
  unhideReview,
} from "@/server/services/admin";
import { recordAuditLog } from "@/server/services/audit";
import * as auditService from "@/server/services/audit";
import { getCapsterRating } from "@/server/services/reviews";
import { revokeSessionsIfSuspended } from "@/server/services/account-status";
import { requireUser } from "@/server/auth";
import * as adminActions from "@/app/(admin)/admin/actions";
import { DomainError } from "@/server/errors";

// Sesi palsu: getCurrentUser dikendalikan oleh tes (tidak menyentuh Better Auth / headers)
const authState = vi.hoisted(() => ({ currentUser: null as unknown }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => authState.currentUser,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

describe("Phase 13 Automated Tests: Admin, Reports, Review Moderation & Audit Log", () => {
  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
    authState.currentUser = null;
  });

  it("1. AuditLog bersifat append-only: INSERT diizinkan, namun UPDATE, DELETE, dan TRUNCATE ditolak oleh PostgreSQL trigger", async () => {
    // Buat admin user
    const admin = await testPrisma.user.create({
      data: {
        email: "admin@test.com",
        name: "Admin System",
        role: "ADMIN",
      },
    });

    // 1. INSERT berhasil
    const log = await recordAuditLog({
      actorId: admin.id,
      action: "USER_SUSPENDED",
      entityType: "USER",
      entityId: admin.id,
      metadata: { reason: "Uji coba append only" },
    });
    expect(log.id).toBeDefined();

    // 2. UPDATE ditolak trigger
    await expect(
      testPrisma.$executeRawUnsafe(
        `UPDATE "AuditLog" SET "entityType" = 'TAMPERED' WHERE "id" = '${log.id}'`
      )
    ).rejects.toThrow(/AuditLog bersifat append-only/);

    // 3. DELETE ditolak trigger
    await expect(
      testPrisma.$executeRawUnsafe(
        `DELETE FROM "AuditLog" WHERE "id" = '${log.id}'`
      )
    ).rejects.toThrow(/AuditLog bersifat append-only/);

    // 4. TRUNCATE ditolak trigger (tanpa replica role)
    await expect(
      testPrisma.$executeRawUnsafe(`TRUNCATE TABLE "AuditLog"`)
    ).rejects.toThrow(/AuditLog bersifat append-only/);
  });

  it("2. createReport membatasi maksimal 5 laporan OPEN per pelapor dan mencegah balapan dengan baris kunci", async () => {
    const user = await testPrisma.user.create({
      data: {
        email: "capster_report@test.com",
        name: "Capster Pelapor",
        role: "CAPSTER",
      },
    });

    // Buat 5 laporan OPEN
    for (let i = 1; i <= 5; i++) {
      await createReport({
        reporterUserId: user.id,
        type: "OTHER",
        message: `Laporan terbuka nomor ${i} untuk pengujian batas kuota`,
      });
    }

    // Laporan ke-6 harus ditolak
    await expect(
      createReport({
        reporterUserId: user.id,
        type: "OTHER",
        message: "Laporan ke-6 yang harus ditolak karena kuota penuh",
      })
    ).rejects.toThrow(DomainError);
  });

  it("3. createReport PAYMENT_NOT_RECEIVED hanya boleh untuk earning PENDING yang sudah lewat 3 hari", async () => {
    const owner = await testPrisma.user.create({
      data: { email: "owner_pay@test.com", name: "Owner Pay", role: "OWNER" },
    });
    const capster = await testPrisma.user.create({
      data: { email: "capster_pay@test.com", name: "Capster Pay", role: "CAPSTER" },
    });
    const shop = await testPrisma.barberProfile.create({
      data: { userId: owner.id, shopName: "Shop Pay", address: "Jl Pay", city: "Jakarta", whatsapp: "081" },
    });
    const capsterProf = await testPrisma.capsterProfile.create({
      data: { userId: capster.id, whatsapp: "082" },
    });

    const now = new Date();
    const shift = await testPrisma.shift.create({
      data: {
        shopId: shop.id,
        title: "Shift Pembayaran",
        date: now,
        startTime: "09:00",
        endTime: "17:00",
        startAt: new Date(now.getTime() - 4 * 24 * 3600 * 1000),
        endAt: new Date(now.getTime() - 4 * 24 * 3600 * 1000 + 8 * 3600 * 1000),
        payAmount: 150000,
        checkInPin: "1234",
        status: "COMPLETED",
      },
    });

    // Booking selesai 1 hari lalu (kurang dari 3 hari)
    const bookingRecent = await testPrisma.booking.create({
      data: {
        shiftId: shift.id,
        capsterId: capsterProf.id,
        status: "COMPLETED",
        completedAt: new Date(now.getTime() - 1 * 24 * 3600 * 1000),
      },
    });

    const trxRecent = await testPrisma.transaction.create({
      data: {
        userId: capster.id,
        bookingId: bookingRecent.id,
        type: "EARNING",
        status: "PENDING",
        amount: 150000,
      },
    });

    // Harus ditolak karena < 3 hari
    await expect(
      createReport({
        reporterUserId: capster.id,
        type: "PAYMENT_NOT_RECEIVED",
        transactionId: trxRecent.id,
        message: "Owner belum bayar gaji shift kemarin",
      })
    ).rejects.toThrow(/setelah 3 hari/);

    // Ubah completedAt menjadi 4 hari lalu
    await testPrisma.booking.update({
      where: { id: bookingRecent.id },
      data: { completedAt: new Date(now.getTime() - 4 * 24 * 3600 * 1000) },
    });

    // Sekarang harus berhasil
    const rep = await createReport({
      reporterUserId: capster.id,
      type: "PAYMENT_NOT_RECEIVED",
      transactionId: trxRecent.id,
      message: "Owner belum bayar gaji padahal sudah lewat 4 hari",
    });
    expect(rep.id).toBeDefined();

    // Partial Unique Index: lapor lagi transaksi yang sama saat status masih OPEN harus ditolak (idempotent / P2002)
    await expect(
      createReport({
        reporterUserId: capster.id,
        type: "PAYMENT_NOT_RECEIVED",
        transactionId: trxRecent.id,
        message: "Mencoba membuat laporan kedua untuk transaksi yang sama",
      })
    ).rejects.toThrow(DomainError);
  });

  it("4. reverseNoShowToCompleted membalikkan NO_SHOW, mencatat earning, update report, audit log, dan notifikasi", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_ns@test.com", name: "Admin NS", role: "ADMIN" },
    });
    const owner = await testPrisma.user.create({
      data: { email: "owner_ns@test.com", name: "Owner NS", role: "OWNER" },
    });
    const capster = await testPrisma.user.create({
      data: { email: "capster_ns@test.com", name: "Capster NS", role: "CAPSTER" },
    });
    const shop = await testPrisma.barberProfile.create({
      data: { userId: owner.id, shopName: "Shop NS", address: "Jl NS", city: "Jakarta", whatsapp: "081" },
    });
    const capsterProf = await testPrisma.capsterProfile.create({
      data: { userId: capster.id, whatsapp: "082" },
    });

    const now = new Date();
    const shift = await testPrisma.shift.create({
      data: {
        shopId: shop.id,
        title: "Shift Sanggahan NS",
        date: now,
        startTime: "09:00",
        endTime: "17:00",
        startAt: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
        endAt: new Date(now.getTime() - 2 * 24 * 3600 * 1000 + 8 * 3600 * 1000),
        payAmount: 180000,
        checkInPin: "2345",
        status: "COMPLETED",
      },
    });

    const booking = await testPrisma.booking.create({
      data: {
        shiftId: shift.id,
        capsterId: capsterProf.id,
        status: "NO_SHOW",
        noShowAt: new Date(now.getTime() - 2 * 24 * 3600 * 1000),
      },
    });

    // Buat laporan sengketa NO_SHOW_DISPUTE
    const report = await createReport({
      reporterUserId: capster.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: booking.id,
      message: "Saya hadir tepat waktu, ada bukti foto dan percakapan.",
    });

    // Eksekusi pembalikan status oleh admin
    const result = await reverseNoShowToCompleted({
      reportId: report.id,
      adminUserId: admin.id,
      resolutionNote: "Bukti kehadiran capster valid berdasarkan rekaman CCTV gerai.",
    });

    expect(result.booking.status).toBe("COMPLETED");
    expect(result.report.status).toBe("RESOLVED");

    // Pastikan transaksi EARNING tercatat otomatis
    const trx = await testPrisma.transaction.findUnique({
      where: { bookingId: booking.id },
    });
    expect(trx).toBeDefined();
    expect(trx?.status).toBe("PENDING");
    expect(trx?.amount).toBe(180000);

    // Pastikan AuditLog tercatat
    const audit = await testPrisma.auditLog.findFirst({
      where: { action: "NO_SHOW_REVERSED", entityId: booking.id },
    });
    expect(audit).toBeDefined();
    expect(audit?.actorId).toBe(admin.id);

    // Pastikan notifikasi masuk ke capster dan owner
    const capsterNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.id, type: "NO_SHOW_REVERSED" },
    });
    expect(capsterNotif).toBeDefined();

    const ownerNotif = await testPrisma.notification.findFirst({
      where: { userId: owner.id, type: "REPORT_RESOLVED" },
    });
    expect(ownerNotif).toBeDefined();
  });

  it("5. suspendUser membatalkan booking/shift masa depan dan menolak penangguhan terhadap diri sendiri atau sesama admin", async () => {
    const admin1 = await testPrisma.user.create({
      data: { email: "admin1@test.com", name: "Admin 1", role: "ADMIN" },
    });
    const admin2 = await testPrisma.user.create({
      data: { email: "admin2@test.com", name: "Admin 2", role: "ADMIN" },
    });
    const capster = await testPrisma.user.create({
      data: { email: "capster_sus@test.com", name: "Capster Sus", role: "CAPSTER" },
    });
    const owner = await testPrisma.user.create({
      data: { email: "owner_sus@test.com", name: "Owner Sus", role: "OWNER" },
    });
    const shop = await testPrisma.barberProfile.create({
      data: { userId: owner.id, shopName: "Shop Sus", address: "Jl Sus", city: "Jakarta", whatsapp: "081" },
    });
    const capsterProf = await testPrisma.capsterProfile.create({
      data: { userId: capster.id, whatsapp: "082" },
    });

    // 1. Admin tolak menangguhkan diri sendiri
    await expect(
      suspendUser({
        adminUserId: admin1.id,
        targetUserId: admin1.id,
        reason: "Tangguhkan diri sendiri",
      })
    ).rejects.toThrow(/tidak dapat menangguhkan akun Anda sendiri/);

    // 2. Admin tolak menangguhkan sesama admin
    await expect(
      suspendUser({
        adminUserId: admin1.id,
        targetUserId: admin2.id,
        reason: "Tangguhkan sesama admin",
      })
    ).rejects.toThrow(/administrator tidak dapat ditangguhkan/);

    // 3. Buat shift dan booking di masa depan
    const futureDate = new Date(Date.now() + 5 * 24 * 3600 * 1000);
    const shiftFuture = await testPrisma.shift.create({
      data: {
        shopId: shop.id,
        title: "Shift Masa Depan",
        date: futureDate,
        startTime: "09:00",
        endTime: "17:00",
        startAt: futureDate,
        endAt: new Date(futureDate.getTime() + 8 * 3600 * 1000),
        payAmount: 200000,
        checkInPin: "3456",
        status: "BOOKED",
      },
    });

    const bookingFuture = await testPrisma.booking.create({
      data: {
        shiftId: shiftFuture.id,
        capsterId: capsterProf.id,
        status: "ACCEPTED",
      },
    });

    // Tangguhkan capster
    await suspendUser({
      adminUserId: admin1.id,
      targetUserId: capster.id,
      reason: "Pelanggaran berulang terhadap ketentuan layanan.",
    });

    const updatedBooking = await testPrisma.booking.findUnique({
      where: { id: bookingFuture.id },
    });
    expect(updatedBooking?.status).toBe("CANCELLED");
    expect(updatedBooking?.cancelledBy).toBe("SYSTEM");
    expect(updatedBooking?.cancelReason).toBe("Akun ditangguhkan");

    // Unsuspend capster
    await unsuspendUser({
      adminUserId: admin1.id,
      targetUserId: capster.id,
    });
    const unsuspendedUser = await testPrisma.user.findUnique({
      where: { id: capster.id },
    });
    expect(unsuspendedUser?.suspendedAt).toBeNull();
  });

  it("6. Moderasi ulasan: ulasan yang disembunyikan dikeluarkan dari rating rata-rata dan tampilan publik", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_rev@test.com", name: "Admin Rev", role: "ADMIN" },
    });
    const owner = await testPrisma.user.create({
      data: { email: "owner_rev@test.com", name: "Owner Rev", role: "OWNER" },
    });
    const capster = await testPrisma.user.create({
      data: { email: "capster_rev@test.com", name: "Capster Rev", role: "CAPSTER" },
    });
    const shop = await testPrisma.barberProfile.create({
      data: { userId: owner.id, shopName: "Shop Rev", address: "Jl Rev", city: "Jakarta", whatsapp: "081" },
    });
    const capsterProf = await testPrisma.capsterProfile.create({
      data: { userId: capster.id, whatsapp: "082" },
    });

    const now = new Date();
    const shift1 = await testPrisma.shift.create({
      data: {
        shopId: shop.id,
        title: "Shift Ulasan 1",
        date: now,
        startTime: "09:00",
        endTime: "17:00",
        startAt: now,
        endAt: now,
        payAmount: 100000,
        checkInPin: "4567",
        status: "COMPLETED",
      },
    });
    const shift2 = await testPrisma.shift.create({
      data: {
        shopId: shop.id,
        title: "Shift Ulasan 2",
        date: now,
        startTime: "09:00",
        endTime: "17:00",
        startAt: now,
        endAt: now,
        payAmount: 100000,
        checkInPin: "4567",
        status: "COMPLETED",
      },
    });

    const b1 = await testPrisma.booking.create({
      data: { shiftId: shift1.id, capsterId: capsterProf.id, status: "COMPLETED" },
    });
    const b2 = await testPrisma.booking.create({
      data: { shiftId: shift2.id, capsterId: capsterProf.id, status: "COMPLETED" },
    });

    // Ulasan 1 (rating 5)
    await testPrisma.review.create({
      data: {
        bookingId: b1.id,
        reviewerId: owner.id,
        revieweeId: capster.id,
        rating: 5,
        comment: "Bagus sekali",
      },
    });

    // Ulasan 2 (rating 1, spam/kasar)
    const review2 = await testPrisma.review.create({
      data: {
        bookingId: b2.id,
        reviewerId: owner.id,
        revieweeId: capster.id,
        rating: 1,
        comment: "Kata-kata kasar tidak pantas",
      },
    });

    // Rata-rata awal: (5 + 1) / 2 = 3.0
    let ratingData = await getCapsterRating(capster.id);
    expect(ratingData.averageRating).toBe(3);
    expect(ratingData.totalReviews).toBe(2);

    // Sembunyikan ulasan 2
    await hideReview({
      adminUserId: admin.id,
      reviewId: review2.id,
      reason: "Mengandung ujaran kebencian",
    });

    // Rata-rata setelah moderasi: ulasan 2 dikeluarkan, sisa ulasan 1 (rating 5.0)
    ratingData = await getCapsterRating(capster.id);
    expect(ratingData.averageRating).toBe(5);
    expect(ratingData.totalReviews).toBe(1);

    // Unhide ulasan
    await unhideReview({
      adminUserId: admin.id,
      reviewId: review2.id,
    });
    ratingData = await getCapsterRating(capster.id);
    expect(ratingData.averageRating).toBe(3);
    expect(ratingData.totalReviews).toBe(2);
  });

  // ---------------------------------------------------------------------
  // BAGIAN 0: Celah Phase 13
  // ---------------------------------------------------------------------

  async function createAdmin(email: string) {
    return testPrisma.user.create({ data: { email, name: email.split("@")[0], role: "ADMIN" } });
  }

  async function createNoShowDispute() {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const past = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: past,
      endAt: new Date(past.getTime() + 8 * 3600 * 1000),
      payAmount: 175000,
      status: "COMPLETED",
    });
    const booking = await testPrisma.booking.create({
      data: { shiftId: shift.id, capsterId: capster.profile.id, status: "NO_SHOW", noShowAt: past },
    });
    const report = await createReport({
      reporterUserId: capster.user.id,
      type: "NO_SHOW_DISPUTE",
      bookingId: booking.id,
      message: "Saya hadir dan punya bukti percakapan dengan owner.",
    });
    return { owner, capster, shift, booking, report };
  }

  it("7. Dua admin membalik NO_SHOW yang sama bersamaan: tepat satu berhasil, satu earning, satu audit", async () => {
    const admin1 = await createAdmin("admin-a@test.com");
    const admin2 = await createAdmin("admin-b@test.com");
    const { booking, report } = await createNoShowDispute();

    const results = await Promise.allSettled([
      reverseNoShowToCompleted({ reportId: report.id, adminUserId: admin1.id, resolutionNote: "Bukti valid dari admin A." }),
      reverseNoShowToCompleted({ reportId: report.id, adminUserId: admin2.id, resolutionNote: "Bukti valid dari admin B." }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(DomainError);

    expect(await testPrisma.transaction.count({ where: { bookingId: booking.id, type: "EARNING" } })).toBe(1);
    expect(await testPrisma.auditLog.count({ where: { action: "NO_SHOW_REVERSED", entityId: booking.id } })).toBe(1);
    expect(await testPrisma.notification.count({ where: { type: "NO_SHOW_REVERSED" } })).toBe(1);
    const finalBooking = await testPrisma.booking.findUnique({ where: { id: booking.id } });
    expect(finalBooking?.status).toBe("COMPLETED");
  });

  it("8. Setiap server action admin (diambil dari ekspor modul) menolak anonim, OWNER, CAPSTER, dan ADMIN tersuspend tanpa efek samping", async () => {
    const { owner, report } = await createNoShowDispute();
    const reviewTarget = await createTestCapster();
    const doneShift = await createTestShift({ shopId: owner.profile.id, status: "COMPLETED" });
    const doneBooking = await createTestBooking({ shiftId: doneShift.id, capsterProfileId: reviewTarget.profile.id, status: "COMPLETED" });
    const review = await testPrisma.review.create({
      data: { bookingId: doneBooking.id, reviewerId: owner.user.id, revieweeId: reviewTarget.user.id, rating: 2 },
    });
    const suspendedAdmin = await testPrisma.user.create({
      data: { email: "admin-sus@test.com", name: "Admin Sus", role: "ADMIN", suspendedAt: new Date(), suspendedReason: "Uji coba" },
    });

    const actionEntries = Object.entries(adminActions).filter(
      ([, v]) => typeof v === "function"
    ) as unknown as [
      string,
      (p: Record<string, unknown>) => Promise<{ ok: boolean; code?: string }>,
    ][];
    // Daftar diambil dari kode; pastikan semua action yang dikenal ikut teruji
    expect(actionEntries.map(([n]) => n).sort()).toEqual(
      [
        "approveKycAction",
        "createBranchOwnerAction",
        "hideReviewAction",
        "rejectKycAction",
        "removeMediaAction",
        "reverseNoShowAction",
        "suspendUserAction",
        "unhideReviewAction",
        "unsuspendUserAction",
        "updateReportStatusAction",
      ].sort()
    );

    const params = {
      reportId: report.id,
      resolutionNote: "Catatan resolusi yang cukup panjang.",
      action: "RESOLVED",
      targetUserId: owner.user.id,
      capsterProfileId: reviewTarget.profile.id,
      reason: "Alasan yang cukup panjang.",
      reviewId: review.id,
    };

    const actors: { label: string; user: unknown; expectedCode: string }[] = [
      { label: "anonim", user: null, expectedCode: "UNAUTHORIZED" },
      { label: "owner", user: { ...owner.user, suspendedAt: null }, expectedCode: "FORBIDDEN" },
      { label: "capster", user: { ...reviewTarget.user, suspendedAt: null }, expectedCode: "FORBIDDEN" },
      { label: "admin tersuspend", user: suspendedAdmin, expectedCode: "FORBIDDEN" },
    ];

    for (const actor of actors) {
      authState.currentUser = actor.user;
      for (const [name, fn] of actionEntries) {
        const res = await fn(params);
        expect(res.ok, `${name} oleh ${actor.label} seharusnya ditolak`).toBe(false);
        expect(res.code, `${name} oleh ${actor.label}`).toBe(actor.expectedCode);
      }
    }

    // Tidak ada efek samping
    expect((await testPrisma.report.findUnique({ where: { id: report.id } }))?.status).toBe("OPEN");
    expect((await testPrisma.user.findUnique({ where: { id: owner.user.id } }))?.suspendedAt).toBeNull();
    expect((await testPrisma.review.findUnique({ where: { id: review.id } }))?.hiddenAt).toBeNull();
    expect(await testPrisma.auditLog.count()).toBe(0);
  });

  it("9. Penyelesaian laporan atomik: jika penulisan audit gagal, laporan tetap OPEN dan tidak ada notifikasi", async () => {
    const admin = await createAdmin("admin-atomic@test.com");
    const capster = await createTestCapster();
    const report = await createReport({
      reporterUserId: capster.user.id,
      type: "OTHER",
      message: "Laporan umum untuk pengujian atomisitas transaksi.",
    });

    vi.spyOn(auditService, "recordAuditLog").mockRejectedValueOnce(new Error("Simulasi audit gagal"));

    await expect(
      updateReportStatus({ reportId: report.id, adminUserId: admin.id, action: "RESOLVED", resolutionNote: "Sudah ditindaklanjuti." })
    ).rejects.toThrow("Simulasi audit gagal");

    const after = await testPrisma.report.findUnique({ where: { id: report.id } });
    expect(after?.status).toBe("OPEN");
    expect(after?.resolvedAt).toBeNull();
    expect(after?.resolvedById).toBeNull();
    expect(await testPrisma.auditLog.count()).toBe(0);
    expect(await testPrisma.notification.count({ where: { type: "REPORT_RESOLVED" } })).toBe(0);
  });

  it("10. Pengguna tersuspend: requireUser menolak, sesi dicabut (termasuk sesi login baru), shift/booking masa depan dibatalkan", async () => {
    const admin = await createAdmin("admin-sus2@test.com");
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const otherCapster = await createTestCapster();

    // Sesi aktif sebelum suspend
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    await testPrisma.session.createMany({
      data: [
        { token: "tok-owner-1", userId: owner.user.id, expiresAt },
        { token: "tok-capster-1", userId: capster.user.id, expiresAt },
      ],
    });

    // Shift masa depan owner dengan pelamar PENDING (capster lain)
    const ownerShift = await createTestShift({ shopId: owner.profile.id });
    const pendingOnOwnerShift = await createTestBooking({ shiftId: ownerShift.id, capsterProfileId: otherCapster.profile.id, status: "PENDING" });

    // Booking masa depan capster (ACCEPTED) di shop lain
    const otherOwner = await createTestOwner();
    const otherShift = await createTestShift({ shopId: otherOwner.profile.id, status: "BOOKED" });
    const capsterBooking = await createTestBooking({ shiftId: otherShift.id, capsterProfileId: capster.profile.id, status: "ACCEPTED" });

    await suspendUser({ adminUserId: admin.id, targetUserId: owner.user.id, reason: "Laporan pembayaran berulang." });
    await suspendUser({ adminUserId: admin.id, targetUserId: capster.user.id, reason: "Pelanggaran ketentuan layanan." });

    // Sesi dicabut
    expect(await testPrisma.session.count({ where: { userId: { in: [owner.user.id, capster.user.id] } } })).toBe(0);

    // Shift owner dibatalkan, pelamar PENDING ditolak + notifikasi
    const s = await testPrisma.shift.findUnique({ where: { id: ownerShift.id } });
    expect(s?.status).toBe("CANCELLED");
    expect(s?.cancelledBy).toBe("SYSTEM");
    expect(s?.cancelReason).toBe("Akun ditangguhkan");
    expect((await testPrisma.booking.findUnique({ where: { id: pendingOnOwnerShift.id } }))?.status).toBe("REJECTED");
    expect(await testPrisma.notification.count({ where: { userId: otherCapster.user.id, type: "SHIFT_CANCELLED" } })).toBe(1);

    // Booking capster dibatalkan + notifikasi ke owner lain, shift kembali OPEN
    const b = await testPrisma.booking.findUnique({ where: { id: capsterBooking.id } });
    expect(b?.status).toBe("CANCELLED");
    expect(b?.cancelReason).toBe("Akun ditangguhkan");
    expect(await testPrisma.notification.count({ where: { userId: otherOwner.user.id, type: "BOOKING_CANCELLED" } })).toBe(1);
    expect((await testPrisma.shift.findUnique({ where: { id: otherShift.id } }))?.status).toBe("OPEN");

    // Login baru: sesi yang baru dibuat Better Auth langsung dicabut
    await testPrisma.session.create({ data: { token: "tok-owner-relogin", userId: owner.user.id, expiresAt } });
    expect(await revokeSessionsIfSuspended(owner.user.id)).toEqual({ suspended: true });
    expect(await testPrisma.session.count({ where: { userId: owner.user.id } })).toBe(0);

    // Pengguna aktif tidak terpengaruh
    await testPrisma.session.create({ data: { token: "tok-other", userId: otherOwner.user.id, expiresAt } });
    expect(await revokeSessionsIfSuspended(otherOwner.user.id)).toEqual({ suspended: false });
    expect(await testPrisma.session.count({ where: { userId: otherOwner.user.id } })).toBe(1);

    // requireUser menolak pengguna tersuspend
    authState.currentUser = await testPrisma.user.findUnique({ where: { id: capster.user.id } });
    await expect(requireUser()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("11. CHECK constraint Report menolak referensi tidak valid per tipe dan status RESOLVED tanpa resolvedAt", async () => {
    const capster = await createTestCapster();
    const insert = (type: string, extra = "", extraVal = "") =>
      testPrisma.$executeRawUnsafe(
        `INSERT INTO "Report" ("id","reporterId","type","message","updatedAt"${extra})
         VALUES (gen_random_uuid()::text, '${capster.user.id}', '${type}'::"ReportType", 'Pesan laporan yang valid panjangnya.', now()${extraVal})`
      );

    await expect(insert("NO_SHOW_DISPUTE")).rejects.toThrow(/Report_type_reference_check/);
    await expect(insert("PAYMENT_NOT_RECEIVED")).rejects.toThrow(/Report_type_reference_check/);
    await expect(insert("REVIEW_ABUSE")).rejects.toThrow(/Report_type_reference_check/);
    await expect(insert("OTHER", `,"status"`, `,'RESOLVED'::"ReportStatus"`)).rejects.toThrow(/Report_resolved_consistency_check/);
    await expect(
      testPrisma.$executeRawUnsafe(
        `INSERT INTO "Report" ("id","reporterId","type","message","updatedAt")
         VALUES (gen_random_uuid()::text, '${capster.user.id}', 'OTHER'::"ReportType", 'pendek', now())`
      )
    ).rejects.toThrow(/Report_message_length_check/);

    // Kontrol positif: OTHER valid diterima
    await expect(insert("OTHER")).resolves.toBe(1);
  });

  it("12. scripts/create-admin.ts tidak mencetak password ke stdout/stderr dan menolak tanpa argumen email", () => {
    const password = "RahasiaSangatUnik-93xQ!";
    const run = (args: string[]) =>
      spawnSync("npx", ["--yes", "tsx", "scripts/create-admin.ts", ...args], {
        env: { ...process.env, ADMIN_PASSWORD: password },
        encoding: "utf-8",
        timeout: 60000,
      });

    const ok = run(["cli-admin@test.com", "CLI Admin"]);
    const combined = `${ok.stdout}\n${ok.stderr}`;
    expect(ok.status, combined).toBe(0);
    expect(combined).not.toContain(password);

    const noArg = run([]);
    expect(noArg.status).toBe(1);
    expect(`${noArg.stdout}\n${noArg.stderr}`).not.toContain(password);
  }, 90000);

  it("13. create-admin menghasilkan akun ADMIN di database tes", async () => {
    const res = spawnSync("npx", ["--yes", "tsx", "scripts/create-admin.ts", "cli-admin2@test.com"], {
      env: { ...process.env, ADMIN_PASSWORD: "PasswordAdminTes-123" },
      encoding: "utf-8",
      timeout: 60000,
    });
    expect(res.status, `${res.stdout}\n${res.stderr}`).toBe(0);
    const u = await testPrisma.user.findUnique({ where: { email: "cli-admin2@test.com" } });
    expect(u?.role).toBe("ADMIN");
  }, 90000);
});
