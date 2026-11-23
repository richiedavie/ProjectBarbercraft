import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  applyShift,
  acceptApplicant,
  rejectApplicant,
  cancelBookingByCapster,
  cancelBookingByOwner,
} from "@/server/services/bookings";
import {
  cancelShift,
  deleteShift,
  expireUnfilledShifts,
} from "@/server/services/shifts";
import {
  assertBookingTransition,
  assertShiftTransition,
} from "@/server/lifecycle";
import { DomainError } from "@/server/errors";
import { GET as cronHandler } from "@/app/api/cron/expire-shifts/route";

describe("Phase 9 Automated Tests", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await clearTestDatabase();
    await testPrisma.$disconnect();
  });

  // ==========================================
  // Mesin Status
  // ==========================================
  it("1. Transisi legal berhasil, semua transisi ilegal melempar DomainError", () => {
    // Booking transitions
    expect(() => assertBookingTransition("PENDING", "ACCEPTED")).not.toThrow();
    expect(() => assertBookingTransition("PENDING", "REJECTED")).not.toThrow();
    expect(() => assertBookingTransition("PENDING", "CANCELLED")).not.toThrow();
    expect(() => assertBookingTransition("ACCEPTED", "COMPLETED")).not.toThrow();
    expect(() => assertBookingTransition("ACCEPTED", "CANCELLED")).not.toThrow();
    expect(() => assertBookingTransition("CANCELLED", "PENDING")).not.toThrow();

    // Illegal booking transitions
    expect(() => assertBookingTransition("REJECTED", "ACCEPTED")).toThrow(DomainError);
    expect(() => assertBookingTransition("REJECTED", "PENDING")).toThrow(DomainError);
    expect(() => assertBookingTransition("COMPLETED", "CANCELLED")).toThrow(DomainError);
    expect(() => assertBookingTransition("COMPLETED", "PENDING")).toThrow(DomainError);
    expect(() => assertBookingTransition("PENDING", "COMPLETED")).toThrow(DomainError);

    // Shift transitions
    expect(() => assertShiftTransition("OPEN", "BOOKED")).not.toThrow();
    expect(() => assertShiftTransition("BOOKED", "OPEN")).not.toThrow();
    expect(() => assertShiftTransition("OPEN", "CANCELLED")).not.toThrow();
    expect(() => assertShiftTransition("BOOKED", "CANCELLED")).not.toThrow();
    expect(() => assertShiftTransition("OPEN", "COMPLETED")).not.toThrow();
    expect(() => assertShiftTransition("BOOKED", "COMPLETED")).not.toThrow();

    // Illegal shift transitions
    expect(() => assertShiftTransition("CANCELLED", "OPEN")).toThrow(DomainError);
    expect(() => assertShiftTransition("COMPLETED", "OPEN")).toThrow(DomainError);
  });

  // ==========================================
  // Kuota dan Konsistensi Shift
  // ==========================================
  it("2. Shift 1 kursi: terima 1 pelamar, shift jadi BOOKED; pelamar kedua tidak bisa diterima (pesan kuota penuh)", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 1 });
    const b1 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id });
    const b2 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id });

    // Terima pelamar 1
    await acceptApplicant({ bookingId: b1.id, shopId: shop.id });

    const updatedShift = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    expect(updatedShift?.status).toBe("BOOKED");

    // Coba terima pelamar 2
    await expect(
      acceptApplicant({ bookingId: b2.id, shopId: shop.id })
    ).rejects.toThrow(/penuh/i);
  });

  it("3. Batalkan booking ACCEPTED, shift kembali OPEN", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 1 });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterProfileId: capster.id,
      status: "ACCEPTED",
    });

    // Sinkronkan status shift awal ke BOOKED
    await testPrisma.shift.update({ where: { id: shift.id }, data: { status: "BOOKED" } });

    // Capster membatalkan booking accepted dengan alasan
    await cancelBookingByCapster({
      bookingId: booking.id,
      capsterProfileId: capster.id,
      reason: "Ada keperluan mendadak keluarga",
    });

    const updatedShift = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    expect(updatedShift?.status).toBe("OPEN");
  });

  it("4. Shift 2 kursi: terima dua pelamar, shift BOOKED; batalkan satu, shift kembali OPEN", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 2 });
    const b1 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id });
    const b2 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id });

    await acceptApplicant({ bookingId: b1.id, shopId: shop.id });
    let s = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    expect(s?.status).toBe("OPEN");

    await acceptApplicant({ bookingId: b2.id, shopId: shop.id });
    s = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    expect(s?.status).toBe("BOOKED");

    // Owner membatalkan b1
    await cancelBookingByOwner({
      bookingId: b1.id,
      ownerUserId: ownerUser.id,
      reason: "Jadwal barbershop disesuaikan",
    });

    s = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    expect(s?.status).toBe("OPEN");
  });

  it("5. Balapan: dua accept untuk dua pelamar berbeda pada kuota terakhir, dijalankan bersamaan dengan Promise.all memakai dua koneksi Prisma terpisah. Hasil akhir harus tepat satu ACCEPTED.", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 1 });
    const b1 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id });
    const b2 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id });

    // Gunakan dua koneksi terpisah
    const client1 = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
    const client2 = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });

    try {
      const results = await Promise.allSettled([
        client1.$transaction((tx) => acceptApplicant({ bookingId: b1.id, shopId: shop.id }, tx)),
        client2.$transaction((tx) => acceptApplicant({ bookingId: b2.id, shopId: shop.id }, tx)),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);

      const acceptedCount = await testPrisma.booking.count({
        where: { shiftId: shift.id, status: "ACCEPTED" },
      });
      expect(acceptedCount).toBe(1);
    } finally {
      await client1.$disconnect();
      await client2.$disconnect();
    }
  });

  it("6. Klik ganda: dua accept untuk booking yang sama bersamaan, hasil akhir tetap satu perubahan tanpa error mentah", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 1 });
    const b = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster.id });

    const client1 = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
    const client2 = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });

    try {
      const results = await Promise.allSettled([
        client1.$transaction((tx) => acceptApplicant({ bookingId: b.id, shopId: shop.id }, tx)),
        client2.$transaction((tx) => acceptApplicant({ bookingId: b.id, shopId: shop.id }, tx)),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      // Tepat 1 sukses, 1 melempar DomainError (ALREADY_PROCESSED), tidak ada unhandled database error
      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);
      if (rejected[0].status === "rejected") {
        expect(rejected[0].reason).toBeInstanceOf(DomainError);
      }
    } finally {
      await client1.$disconnect();
      await client2.$disconnect();
    }
  });

  // ==========================================
  // Lamar dan Lamar Ulang
  // ==========================================
  it("7. Capster tidak bisa melamar shift yang sama dua kali", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 2 });
    await applyShift({ shiftId: shift.id, capsterProfileId: capster.id });

    await expect(
      applyShift({ shiftId: shift.id, capsterProfileId: capster.id })
    ).rejects.toThrow(/sudah mengajukan lamaran/i);
  });

  it("8. Capster membatalkan lamaran PENDING lalu melamar lagi: berhasil, baris yang sama kembali PENDING dan kolom pembatalan kosong", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id });
    const booking = await applyShift({ shiftId: shift.id, capsterProfileId: capster.id });

    // Capster membatalkan
    await cancelBookingByCapster({
      bookingId: booking.id,
      capsterProfileId: capster.id,
    });

    const cancelled = await testPrisma.booking.findUnique({ where: { id: booking.id } });
    expect(cancelled?.status).toBe("CANCELLED");
    expect(cancelled?.cancelledBy).toBe("CAPSTER");

    // Lamar lagi
    const reapplied = await applyShift({ shiftId: shift.id, capsterProfileId: capster.id });
    expect(reapplied.id).toBe(booking.id);
    expect(reapplied.status).toBe("PENDING");
    expect(reapplied.cancelledBy).toBeNull();
    expect(reapplied.cancelReason).toBeNull();
    expect(reapplied.cancelledAt).toBeNull();
  });

  it("9. Capster yang ditolak owner atau dibatalkan owner tidak bisa melamar lagi", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 2 });
    const b1 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id });
    const b2 = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id, status: "ACCEPTED" });

    // Tolak b1
    await rejectApplicant({
      bookingId: b1.id,
      shopId: shop.id,
      reason: "Pengalaman belum memenuhi standar gerai.",
    });

    // Batalkan b2 oleh owner
    await cancelBookingByOwner({
      bookingId: b2.id,
      ownerUserId: ownerUser.id,
      reason: "Tidak memenuhi syarat kehadiran",
    });

    // Coba lamar lagi
    await expect(
      applyShift({ shiftId: shift.id, capsterProfileId: capster1.id })
    ).rejects.toThrow(/tidak dapat melamar kembali/i);

    await expect(
      applyShift({ shiftId: shift.id, capsterProfileId: capster2.id })
    ).rejects.toThrow(/tidak dapat melamar kembali/i);
  });

  it("10. Tidak bisa melamar shift yang sudah lewat, CANCELLED, atau BOOKED", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const pastDate = new Date(Date.now() - 3600 * 1000 * 5);
    const pastShift = await createTestShift({ shopId: shop.id, startAt: pastDate, endAt: new Date(Date.now() - 3600 * 1000) });
    const cancelledShift = await createTestShift({ shopId: shop.id, status: "CANCELLED" });
    const bookedShift = await createTestShift({ shopId: shop.id, status: "BOOKED" });

    await expect(applyShift({ shiftId: pastShift.id, capsterProfileId: capster.id })).rejects.toThrow(/melewati/i);
    await expect(applyShift({ shiftId: cancelledShift.id, capsterProfileId: capster.id })).rejects.toThrow(/tidak membuka/i);
    await expect(applyShift({ shiftId: bookedShift.id, capsterProfileId: capster.id })).rejects.toThrow(/tidak membuka/i);
  });

  // ==========================================
  // Pembatalan
  // ==========================================
  it("11. Pembatalan booking ACCEPTED tanpa alasan ditolak, baik oleh capster maupun owner", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterProfileId: capster.id,
      status: "ACCEPTED",
    });

    // Capster tanpa alasan (< 5 char)
    await expect(
      cancelBookingByCapster({
        bookingId: booking.id,
        capsterProfileId: capster.id,
        reason: "",
      })
    ).rejects.toThrow(/alasan/i);

    // Owner tanpa alasan (< 5 char)
    await expect(
      cancelBookingByOwner({
        bookingId: booking.id,
        ownerUserId: ownerUser.id,
        reason: "abc",
      })
    ).rejects.toThrow(/alasan/i);
  });

  it("12. Pembatalan setelah startAt lewat ditolak", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const pastDate = new Date(Date.now() - 3600 * 1000 * 2);
    const shift = await createTestShift({ shopId: shop.id, startAt: pastDate });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterProfileId: capster.id,
      status: "ACCEPTED",
    });

    await expect(
      cancelBookingByCapster({
        bookingId: booking.id,
        capsterProfileId: capster.id,
        reason: "Alasan pembatalan mendadak",
      })
    ).rejects.toThrow(/waktu shift sudah dimulai atau telah lewat/i);

    await expect(
      cancelBookingByOwner({
        bookingId: booking.id,
        ownerUserId: ownerUser.id,
        reason: "Alasan pembatalan mendadak",
      })
    ).rejects.toThrow(/waktu shift sudah dimulai atau telah lewat/i);

    await expect(
      cancelShift({
        shiftId: shift.id,
        ownerUserId: ownerUser.id,
        reason: "Shift dibatalkan owner",
      })
    ).rejects.toThrow(/sudah dimulai atau telah lewat/i);
  });

  it("13. Owner membatalkan shift dengan pelamar PENDING dan ACCEPTED: PENDING jadi REJECTED, ACCEPTED jadi CANCELLED, shift CANCELLED, semuanya dalam satu transaksi (jika satu langkah gagal, tidak ada yang berubah)", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 2 });
    const bPending = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id, status: "PENDING" });
    const bAccepted = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id, status: "ACCEPTED" });

    await cancelShift({
      shiftId: shift.id,
      ownerUserId: ownerUser.id,
      reason: "Barbershop renovasi darurat",
    });

    const s = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    const bp = await testPrisma.booking.findUnique({ where: { id: bPending.id } });
    const ba = await testPrisma.booking.findUnique({ where: { id: bAccepted.id } });

    expect(s?.status).toBe("CANCELLED");
    expect(s?.cancelledBy).toBe("OWNER");
    expect(s?.cancelReason).toBe("Barbershop renovasi darurat");

    expect(bp?.status).toBe("REJECTED");
    expect(bp?.cancelledBy).toBe("OWNER");

    expect(ba?.status).toBe("CANCELLED");
    expect(ba?.cancelledBy).toBe("OWNER");
  });

  it("13b. Rollback: kegagalan di tengah transaksi cancelShift membatalkan seluruh perubahan", async () => {
    const { user: ownerUser, profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id, capsterCount: 2 });
    const bPending = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster1.id, status: "PENDING" });
    const bAccepted = await createTestBooking({ shiftId: shift.id, capsterProfileId: capster2.id, status: "ACCEPTED" });

    // Jalankan cancelShift di dalam transaksi kustom yang memaksa error setelah booking update
    await expect(
      testPrisma.$transaction(async (tx) => {
        // Panggil service cancelShift dengan passing tx
        await cancelShift(
          {
            shiftId: shift.id,
            ownerUserId: ownerUser.id,
            reason: "Simulasi gagal di tengah jalan",
          },
          tx
        );
        // Lempar error paksa tepat sebelum commit transaksi
        throw new Error("FORCE_TRANSACTION_ROLLBACK");
      })
    ).rejects.toThrow("FORCE_TRANSACTION_ROLLBACK");

    // Verifikasi bahwa TIDAK ADA baris yang berubah (semua kembali ke status semula)
    const s = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    const bp = await testPrisma.booking.findUnique({ where: { id: bPending.id } });
    const ba = await testPrisma.booking.findUnique({ where: { id: bAccepted.id } });

    expect(s?.status).toBe("OPEN");
    expect(s?.cancelledBy).toBeNull();
    expect(s?.cancelReason).toBeNull();

    expect(bp?.status).toBe("PENDING");
    expect(bp?.cancelledBy).toBeNull();

    expect(ba?.status).toBe("ACCEPTED");
    expect(ba?.cancelledBy).toBeNull();
  });

  it("14. Shift yang punya booking tidak bisa dihapus; shift tanpa booking bisa", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shiftWithBooking = await createTestShift({ shopId: shop.id });
    await createTestBooking({ shiftId: shiftWithBooking.id, capsterProfileId: capster.id });

    const emptyShift = await createTestShift({ shopId: shop.id });

    // Shift dengan booking harus ditolak
    await expect(
      deleteShift({ shiftId: shiftWithBooking.id, shopId: shop.id })
    ).rejects.toThrow(/riwayat booking/i);

    // Shift tanpa booking harus berhasil dihapus
    const res = await deleteShift({ shiftId: emptyShift.id, shopId: shop.id });
    expect(res.id).toBe(emptyShift.id);

    const check = await testPrisma.shift.findUnique({ where: { id: emptyShift.id } });
    expect(check).toBeNull();
  });

  // ==========================================
  // Otorisasi
  // ==========================================
  it("15. Owner lain tidak bisa menerima, menolak, atau membatalkan booking dan shift milik owner berbeda", async () => {
    const { profile: shopA } = await createTestOwner();
    const { user: ownerUserB, profile: shopB } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const shiftA = await createTestShift({ shopId: shopA.id });
    const bookingA = await createTestBooking({ shiftId: shiftA.id, capsterProfileId: capster.id });

    // Shop B mencoba accept & reject booking milik Shop A
    await expect(acceptApplicant({ bookingId: bookingA.id, shopId: shopB.id })).rejects.toThrow(DomainError);
    await expect(
      rejectApplicant({
        bookingId: bookingA.id,
        shopId: shopB.id,
        reason: "Alasan penolakan dari owner lain",
      })
    ).rejects.toThrow(DomainError);

    // Owner B mencoba membatalkan shift milik Shop A
    await expect(
      cancelShift({ shiftId: shiftA.id, ownerUserId: ownerUserB.id, reason: "Batal tanpa hak" })
    ).rejects.toThrow(DomainError);
  });

  it("16. Capster lain tidak bisa membatalkan booking milik capster berbeda", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capsterA } = await createTestCapster();
    const { profile: capsterB } = await createTestCapster();

    const shift = await createTestShift({ shopId: shop.id });
    const bookingA = await createTestBooking({ shiftId: shift.id, capsterProfileId: capsterA.id });

    await expect(
      cancelBookingByCapster({
        bookingId: bookingA.id,
        capsterProfileId: capsterB.id,
      })
    ).rejects.toThrow(DomainError);
  });

  // ==========================================
  // Cron Kedaluwarsa
  // ==========================================
  it("17. Shift OPEN, endAt lewat, tanpa ACCEPTED: jadi CANCELLED (cancelledBy SYSTEM), booking PENDING-nya REJECTED", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster } = await createTestCapster();

    const pastEnd = new Date(Date.now() - 3600 * 1000);
    const pastStart = new Date(Date.now() - 3600 * 1000 * 5);
    const shift = await createTestShift({
      shopId: shop.id,
      startAt: pastStart,
      endAt: pastEnd,
      status: "OPEN",
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterProfileId: capster.id,
      status: "PENDING",
    });

    const result = await expireUnfilledShifts();
    expect(result.expiredShiftIds).toContain(shift.id);

    const updatedShift = await testPrisma.shift.findUnique({ where: { id: shift.id } });
    const updatedBooking = await testPrisma.booking.findUnique({ where: { id: booking.id } });

    expect(updatedShift?.status).toBe("CANCELLED");
    expect(updatedShift?.cancelledBy).toBe("SYSTEM");
    expect(updatedBooking?.status).toBe("REJECTED");
    expect(updatedBooking?.cancelledBy).toBe("SYSTEM");
  });

  it("18. Shift BOOKED dengan endAt lewat tidak disentuh. Shift OPEN dengan sebagian ACCEPTED tidak disentuh.", async () => {
    const { profile: shop } = await createTestOwner();
    const { profile: capster1 } = await createTestCapster();
    const { profile: capster2 } = await createTestCapster();

    const pastEnd = new Date(Date.now() - 3600 * 1000);
    const pastStart = new Date(Date.now() - 3600 * 1000 * 5);

    // 1. Shift BOOKED
    const bookedShift = await createTestShift({
      shopId: shop.id,
      startAt: pastStart,
      endAt: pastEnd,
      status: "BOOKED",
      capsterCount: 1,
    });
    await createTestBooking({ shiftId: bookedShift.id, capsterProfileId: capster1.id, status: "ACCEPTED" });

    // 2. Shift OPEN dengan sebagian ACCEPTED
    const partialShift = await createTestShift({
      shopId: shop.id,
      startAt: pastStart,
      endAt: pastEnd,
      status: "OPEN",
      capsterCount: 2,
    });
    await createTestBooking({ shiftId: partialShift.id, capsterProfileId: capster2.id, status: "ACCEPTED" });

    const result = await expireUnfilledShifts();
    expect(result.expiredShiftIds).not.toContain(bookedShift.id);
    expect(result.expiredShiftIds).not.toContain(partialShift.id);

    const s1 = await testPrisma.shift.findUnique({ where: { id: bookedShift.id } });
    const s2 = await testPrisma.shift.findUnique({ where: { id: partialShift.id } });

    expect(s1?.status).toBe("BOOKED");
    expect(s2?.status).toBe("OPEN");
  });

  it("19. Menjalankan fungsi dua kali berturut-turut tidak menimbulkan efek ganda", async () => {
    const { profile: shop } = await createTestOwner();
    const pastEnd = new Date(Date.now() - 3600 * 1000);
    const pastStart = new Date(Date.now() - 3600 * 1000 * 5);
    const shift = await createTestShift({
      shopId: shop.id,
      startAt: pastStart,
      endAt: pastEnd,
      status: "OPEN",
    });

    const res1 = await expireUnfilledShifts();
    expect(res1.expiredShiftIds).toContain(shift.id);

    const res2 = await expireUnfilledShifts();
    expect(res2.expiredShiftIds).not.toContain(shift.id);
    expect(res2.expiredCount).toBe(0);
  });

  it("20. Route cron: tanpa token 401, token salah 401, token benar 200", async () => {
    // 1. Tanpa token
    const reqNoToken = new Request("http://localhost:3000/api/cron/expire-shifts");
    const resNoToken = await cronHandler(reqNoToken);
    expect(resNoToken.status).toBe(401);

    // 2. Token salah
    const reqWrongToken = new Request("http://localhost:3000/api/cron/expire-shifts", {
      headers: { Authorization: "Bearer wrong-secret" },
    });
    const resWrongToken = await cronHandler(reqWrongToken);
    expect(resWrongToken.status).toBe(401);

    // 3. Token benar
    const reqValid = new Request("http://localhost:3000/api/cron/expire-shifts", {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    const resValid = await cronHandler(reqValid);
    expect(resValid.status).toBe(200);
    const body = await resValid.json();
    expect(body.ok).toBe(true);
  });
});

