import { describe, it, expect } from "vitest";
import { testPrisma } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import {
  completeBooking,
  markBookingNoShow,
} from "@/server/services/bookings";
import {
  autoCompleteOverdueBookings,
} from "@/server/services/shifts";
import {
  createReview,
  getCapsterRating,
  getBarbershopRating,
} from "@/server/services/reviews";
import { DomainError } from "@/server/errors";

describe("Phase 10 Automated Tests", () => {
  // 1. Konfirmasi manual sebelum vs sesudah endAt
  it("1. Konfirmasi manual: ditolak sebelum endAt, berhasil sesudah endAt", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // Shift masa depan (belum selesai)
    const futureShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() + 2 * 3600 * 1000),
      endAt: new Date(Date.now() + 4 * 3600 * 1000),
    });
    const futureBooking = await createTestBooking({
      shiftId: futureShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Coba konfirmasi sebelum endAt -> harus gagal
    await expect(
      completeBooking({
        bookingId: futureBooking.id,
        ownerUserId: owner.user.id,
      })
    ).rejects.toThrowError(DomainError);

    // Shift masa lalu (sudah selesai)
    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 4 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });
    const pastBooking = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Konfirmasi sesudah endAt -> berhasil
    const res = await completeBooking({
      bookingId: pastBooking.id,
      ownerUserId: owner.user.id,
    });
    expect(res.id).toBe(pastBooking.id);

    const updated = await testPrisma.booking.findUnique({
      where: { id: pastBooking.id },
    });
    expect(updated?.status).toBe("COMPLETED");
    expect(updated?.completedAt).not.toBeNull();
  });

  // 2. Shift COMPLETED bertahap pada multi-kursi
  it("2. Shift multi-kursi: shift tetap BOOKED sampai semua booking ACCEPTED selesai, lalu jadi COMPLETED", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 2,
      startAt: new Date(Date.now() - 5 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const b1 = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });
    const b2 = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster2.profile.id,
      status: "ACCEPTED",
    });

    // Update status shift jadi BOOKED dulu (karena kuota 2/2 terisi)
    await testPrisma.shift.update({
      where: { id: pastShift.id },
      data: { status: "BOOKED" },
    });

    // Konfirmasi capster 1 selesai
    await completeBooking({
      bookingId: b1.id,
      ownerUserId: owner.user.id,
    });

    const shiftAfterB1 = await testPrisma.shift.findUnique({
      where: { id: pastShift.id },
    });
    // Masih ada b2 yang ACCEPTED -> status shift belum COMPLETED
    expect(shiftAfterB1?.status).not.toBe("COMPLETED");

    // Konfirmasi capster 2 selesai
    await completeBooking({
      bookingId: b2.id,
      ownerUserId: owner.user.id,
    });

    const shiftAfterB2 = await testPrisma.shift.findUnique({
      where: { id: pastShift.id },
    });
    expect(shiftAfterB2?.status).toBe("COMPLETED");
  });

  // 3. Saat shift COMPLETED, semua PENDING otomatis REJECTED
  it("3. Saat shift menjadi COMPLETED, semua booking PENDING di shift itu otomatis REJECTED dalam transaksi yang sama", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
      startAt: new Date(Date.now() - 4 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const acceptedBooking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });

    const pendingBooking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster2.profile.id,
      status: "PENDING",
    });

    // Owner selesaikan accepted booking
    await completeBooking({
      bookingId: acceptedBooking.id,
      ownerUserId: owner.user.id,
    });

    const shiftResult = await testPrisma.shift.findUnique({
      where: { id: shift.id },
    });
    expect(shiftResult?.status).toBe("COMPLETED");

    const pendingResult = await testPrisma.booking.findUnique({
      where: { id: pendingBooking.id },
    });
    expect(pendingResult?.status).toBe("REJECTED");
    expect(pendingResult?.cancelledBy).toBe("SYSTEM");
  });

  // 4. NO_SHOW: ditandai owner setelah endAt, wajib alasan, tidak auto-complete
  it("4. NO_SHOW: wajib alasan 5-200 karakter, hanya setelah endAt, dan tidak disentuh auto-complete", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 48 * 3600 * 1000),
      endAt: new Date(Date.now() - 25 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Alasan terlalu pendek (< 5 karakter) -> gagal
    await expect(
      markBookingNoShow({
        bookingId: booking.id,
        ownerUserId: owner.user.id,
        reason: "nope",
      })
    ).rejects.toThrowError(DomainError);

    // Sukses mark NO_SHOW
    await markBookingNoShow({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      reason: "Capster tidak hadir tanpa kabar sama sekali.",
    });

    const updated = await testPrisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(updated?.status).toBe("NO_SHOW");
    expect(updated?.noShowReason).toBe("Capster tidak hadir tanpa kabar sama sekali.");
    expect(updated?.noShowAt).not.toBeNull();

    // Jalankan auto-complete cron -> NO_SHOW tidak boleh disentuh/diubah ke COMPLETED
    await autoCompleteOverdueBookings(100);

    const recheck = await testPrisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(recheck?.status).toBe("NO_SHOW");
  });

  // 5. Cron auto-complete: > 24 jam setelah endAt dan idempotent
  it("5. Cron auto-complete: menyelesaikan shift > 24 jam setelah endAt dan bersifat idempotent", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // Shift selesai 25 jam yang lalu
    const overdueShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 30 * 3600 * 1000),
      endAt: new Date(Date.now() - 25 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: overdueShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Run cron pertama kali
    const run1 = await autoCompleteOverdueBookings(100);
    expect(run1.processedShifts).toBeGreaterThanOrEqual(1);

    const bCheck = await testPrisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(bCheck?.status).toBe("COMPLETED");

    const sCheck = await testPrisma.shift.findUnique({
      where: { id: overdueShift.id },
    });
    expect(sCheck?.status).toBe("COMPLETED");

    // Run cron kedua kali (idempotent) -> tidak ada yang diproses lagi
    const run2 = await autoCompleteOverdueBookings(100);
    expect(run2.processedShifts).toBe(0);
  });

  // 6. Klik ganda / balapan pada konfirmasi selesai
  it("6. Klik ganda / balapan pada completeBooking menghasilkan tepat satu perubahan tanpa error mentah", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 4 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Panggil dua kali secara bersamaan
    const results = await Promise.allSettled([
      completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id }),
      completeBooking({ bookingId: booking.id, ownerUserId: owner.user.id }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const err = (rejected[0] as PromiseRejectedResult).reason;
    expect(err).toBeInstanceOf(DomainError);
    expect(err.code).toBe("ALREADY_PROCESSED");
  });

  // 7. Aturan Review: hanya COMPLETED, hanya pihak terkait, rating 1-5, revieweeId diturunkan otomatis
  it("7. Aturan Review: hanya booking COMPLETED, hanya pihak terkait, rating 1-5", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const otherUser = await createTestCapster();

    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 4 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Coba review sebelum COMPLETED -> gagal
    await expect(
      createReview({
        bookingId: booking.id,
        reviewerUserId: owner.user.id,
        rating: 5,
      })
    ).rejects.toThrowError(DomainError);

    // Selesaikan booking
    await completeBooking({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
    });

    // User luar coba review -> ditolak FORBIDDEN
    await expect(
      createReview({
        bookingId: booking.id,
        reviewerUserId: otherUser.user.id,
        rating: 5,
      })
    ).rejects.toThrowError(DomainError);

    // Rating di luar 1-5 -> ditolak
    await expect(
      createReview({
        bookingId: booking.id,
        reviewerUserId: owner.user.id,
        rating: 6,
      })
    ).rejects.toThrowError(DomainError);

    // Owner me-review capster -> berhasil, revieweeId otomatis user capster
    const ownerReview = await createReview({
      bookingId: booking.id,
      reviewerUserId: owner.user.id,
      rating: 5,
      comment: "Capster sangat profesional dan rapi.",
    });
    expect(ownerReview.revieweeId).toBe(capster.user.id);

    // Capster me-review barbershop/owner -> berhasil, revieweeId otomatis user owner
    const capsterReview = await createReview({
      bookingId: booking.id,
      reviewerUserId: capster.user.id,
      rating: 4,
      comment: "Tempat bersih dan alat lengkap.",
    });
    expect(capsterReview.revieweeId).toBe(owner.user.id);
  });

  // 8. Review ganda ditolak (P2002 -> DomainError)
  it("8. Review ganda ditolak dan ditangani menjadi DomainError", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 4 * 3600 * 1000),
      endAt: new Date(Date.now() - 2 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    await completeBooking({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
    });

    // Review pertama berhasil
    await createReview({
      bookingId: booking.id,
      reviewerUserId: owner.user.id,
      rating: 5,
    });

    // Review kedua oleh user yang sama untuk booking yang sama -> DomainError ALREADY_PROCESSED
    await expect(
      createReview({
        bookingId: booking.id,
        reviewerUserId: owner.user.id,
        rating: 5,
      })
    ).rejects.toThrowError(DomainError);
  });

  // 9. Batas waktu review 14 hari
  it("9. Review yang disubmit lebih dari 14 hari setelah shift COMPLETED ditolak", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const pastShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 20 * 24 * 3600 * 1000),
      endAt: new Date(Date.now() - 19 * 24 * 3600 * 1000),
    });

    const booking = await createTestBooking({
      shiftId: pastShift.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });

    // Set completedAt 15 hari yang lalu
    await testPrisma.booking.update({
      where: { id: booking.id },
      data: {
        completedAt: new Date(Date.now() - 15 * 24 * 3600 * 1000),
      },
    });

    await expect(
      createReview({
        bookingId: booking.id,
        reviewerUserId: owner.user.id,
        rating: 5,
      })
    ).rejects.toThrowError(DomainError);
  });

  // 10. Perhitungan rata-rata review terpisah antara capster dan barbershop
  it("10. Perhitungan rating rata-rata terpisah secara akurat antara Capster dan Barbershop", async () => {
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
      status: "COMPLETED",
    });

    await testPrisma.booking.update({
      where: { id: booking.id },
      data: { completedAt: new Date() },
    });

    // Owner beri bintang 5 ke capster
    await createReview({
      bookingId: booking.id,
      reviewerUserId: owner.user.id,
      rating: 5,
    });

    // Capster beri bintang 3 ke barbershop
    await createReview({
      bookingId: booking.id,
      reviewerUserId: capster.user.id,
      rating: 3,
    });

    const capsterStats = await getCapsterRating(capster.user.id);
    expect(capsterStats.averageRating).toBe(5);
    expect(capsterStats.totalReviews).toBe(1);

    const barbershopStats = await getBarbershopRating(owner.profile.id);
    expect(barbershopStats.averageRating).toBe(3);
    expect(barbershopStats.totalReviews).toBe(1);
  });
});

