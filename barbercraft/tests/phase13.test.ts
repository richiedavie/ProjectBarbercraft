import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import { createReport, updateReportStatus } from "@/server/services/reports";
import {
  reverseNoShowToCompleted,
  suspendUser,
  unsuspendUser,
  hideReview,
  unhideReview,
} from "@/server/services/admin";
import { recordAuditLog } from "@/server/services/audit";
import { getCapsterRating, getBarbershopRating } from "@/server/services/reviews";
import { DomainError } from "@/server/errors";

describe("Phase 13 Automated Tests: Admin, Reports, Review Moderation & Audit Log", () => {
  beforeEach(async () => {
    await clearTestDatabase();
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
});
