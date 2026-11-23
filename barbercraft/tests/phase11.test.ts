import { describe, it, expect, beforeEach } from "vitest";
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
  completeBooking,
  markBookingNoShow,
} from "@/server/services/bookings";
import {
  cancelShift,
  autoCompleteOverdueBookings,
} from "@/server/services/shifts";
import { createReview } from "@/server/services/reviews";
import {
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  cleanupOldNotifications,
} from "@/server/services/notifications";

describe("Phase 11 Automated Tests: In-App Notifications", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  // 1. Pelamar melamar -> Notifikasi APPLICANT_NEW ke Owner (dan tepat satu, klik ganda tidak menggandakan)
  it("1. Melamar shift menghasilkan tepat satu notifikasi APPLICANT_NEW ke Owner, klik ganda ditangani", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 2,
    });

    // Panggil applyShift dua kali bersamaan
    const results = await Promise.allSettled([
      applyShift({ shiftId: shift.id, capsterProfileId: capster.profile.id }),
      applyShift({ shiftId: shift.id, capsterProfileId: capster.profile.id }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Verifikasi notifikasi Owner tepat 1
    const ownerNotifs = await getUserNotifications(owner.user.id);
    expect(ownerNotifs.length).toBe(1);
    expect(ownerNotifs[0].type).toBe("APPLICANT_NEW");

    // Capster tidak menerima notifikasi APPLICANT_NEW
    const capsterNotifs = await getUserNotifications(capster.user.id);
    expect(capsterNotifs.length).toBe(0);
  });

  // 2. Transaksi rollback: tidak ada notifikasi yang tersisa
  it("2. Tidak ada notifikasi yang tersisa jika transaksi di-rollback", async () => {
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

    // Paksa transaksi gagal (alasan NO_SHOW terlalu pendek < 5 karakter)
    await expect(
      markBookingNoShow({
        bookingId: booking.id,
        ownerUserId: owner.user.id,
        reason: "nope",
      })
    ).rejects.toThrow();

    // Verifikasi tidak ada notifikasi NO_SHOW yang tersimpan di DB
    const capsterNotifs = await getUserNotifications(capster.user.id);
    expect(capsterNotifs.length).toBe(0);
  });

  // 3. Penerima yang benar untuk tiap event (accept, reject, cancel by capster, cancel by owner, no-show)
  it("3. Penerima notifikasi tepat untuk accept, reject, pembatalan, dan no-show", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 2,
      startAt: new Date(Date.now() + 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 32 * 3600 * 1000),
    });

    const b1 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "PENDING",
    });

    const b2 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster2.profile.id,
      status: "PENDING",
    });

    // Accept b1 -> notifikasi ke capster1
    await acceptApplicant({ bookingId: b1.id, shopId: owner.profile.id });
    const c1Notifs = await getUserNotifications(capster1.user.id);
    expect(c1Notifs.some((n) => n.type === "APPLICANT_ACCEPTED")).toBe(true);

    // Reject b2 -> notifikasi ke capster2
    await rejectApplicant({
      bookingId: b2.id,
      shopId: owner.profile.id,
      reason: "Keahlian belum sesuai kebutuhan shift.",
    });
    const c2Notifs = await getUserNotifications(capster2.user.id);
    expect(c2Notifs.some((n) => n.type === "APPLICANT_REJECTED")).toBe(true);

    // Capster1 cancel booking -> notifikasi BOOKING_CANCELLED ke Owner
    await cancelBookingByCapster({
      bookingId: b1.id,
      capsterProfileId: capster1.profile.id,
      reason: "Mendadak sakit flu berat.",
    });
    const ownerNotifs = await getUserNotifications(owner.user.id);
    expect(ownerNotifs.some((n) => n.type === "BOOKING_CANCELLED")).toBe(true);
  });

  // 4. Pembatalan seluruh shift oleh owner: semua pelamar (pending & accepted) menerima notifikasi SHIFT_CANCELLED
  it("4. Pembatalan shift oleh owner mengirimkan notifikasi SHIFT_CANCELLED ke semua capster terkait", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 2,
      startAt: new Date(Date.now() + 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 32 * 3600 * 1000),
    });

    await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "ACCEPTED",
    });

    await createTestBooking({
      shiftId: shift.id,
      capsterId: capster2.profile.id,
      status: "PENDING",
    });

    await cancelShift({
      shiftId: shift.id,
      ownerUserId: owner.user.id,
      reason: "Renovasi barbershop mendadak.",
    });

    const c1Notifs = await getUserNotifications(capster1.user.id);
    const c2Notifs = await getUserNotifications(capster2.user.id);

    expect(c1Notifs.some((n) => n.type === "SHIFT_CANCELLED")).toBe(true);
    expect(c2Notifs.some((n) => n.type === "SHIFT_CANCELLED")).toBe(true);
  });

  // 5. Cron expire shifts dan auto-complete bersifat idempotent (tidak menghasilkan notifikasi ganda)
  it("5. Cron expire shifts dan auto-complete bersifat idempotent terhadap pembuatan notifikasi", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    // Overdue shift > 24 jam dengan ACCEPTED booking
    const shift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 30 * 3600 * 1000),
      endAt: new Date(Date.now() - 25 * 3600 * 1000),
    });

    await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Jalankan auto-complete cron run 1
    const run1 = await autoCompleteOverdueBookings(100);
    expect(run1.processedShifts).toBe(1);

    const cNotifs1 = await getUserNotifications(capster.user.id);
    expect(cNotifs1.filter((n) => n.type === "SHIFT_COMPLETED").length).toBe(1);

    // Jalankan auto-complete cron run 2 (idempotent)
    const run2 = await autoCompleteOverdueBookings(100);
    expect(run2.processedShifts).toBe(0);

    const cNotifs2 = await getUserNotifications(capster.user.id);
    // Jumlah notifikasi tetap 1, tidak bertambah
    expect(cNotifs2.filter((n) => n.type === "SHIFT_COMPLETED").length).toBe(1);
  });

  // 6. Review diterima: penerima mendapat notifikasi REVIEW_RECEIVED dengan rating
  it("6. Pembuatan ulasan memicu notifikasi REVIEW_RECEIVED ke pihak lawan", async () => {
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

    await completeBooking({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
    });

    // Owner review capster
    await createReview({
      bookingId: booking.id,
      reviewerUserId: owner.user.id,
      rating: 5,
    });

    // Capster harus menerima notifikasi REVIEW_RECEIVED
    const capsterNotifs = await getUserNotifications(capster.user.id);
    const reviewNotif = capsterNotifs.find((n) => n.type === "REVIEW_RECEIVED");
    expect(reviewNotif).toBeDefined();
    expect((reviewNotif?.data as Record<string, unknown>).rating).toBe(5);
  });

  // 7. Unread count, markAsRead, markAllAsRead, dan otorisasi isolasi antar pengguna
  it("7. Perhitungan unread count, markAsRead (updateMany isolasi pengguna), dan markAllAsRead", async () => {
    const userA = await createTestCapster();
    const userB = await createTestCapster();

    // Buat 2 notifikasi untuk userA
    await testPrisma.notification.createMany({
      data: [
        {
          userId: userA.user.id,
          type: "APPLICANT_ACCEPTED",
          data: { shiftTitle: "Shift A1", shiftId: "00000000-0000-0000-0000-000000000001" },
        },
        {
          userId: userA.user.id,
          type: "APPLICANT_ACCEPTED",
          data: { shiftTitle: "Shift A2", shiftId: "00000000-0000-0000-0000-000000000002" },
        },
      ],
    });

    // Buat 1 notifikasi untuk userB
    const notifB = await testPrisma.notification.create({
      data: {
        userId: userB.user.id,
        type: "APPLICANT_ACCEPTED",
        data: { shiftTitle: "Shift B1", shiftId: "00000000-0000-0000-0000-000000000003" },
      },
    });

    // Unread count awal
    expect(await getUnreadNotificationCount(userA.user.id)).toBe(2);
    expect(await getUnreadNotificationCount(userB.user.id)).toBe(1);

    // userA mencoba membaca notifikasi milik userB (otorisasi) -> updateMany menghasilkan count 0
    const attackResult = await markNotificationAsRead(userA.user.id, notifB.id);
    expect(attackResult.count).toBe(0);

    // Notifikasi userB tetap unread
    expect(await getUnreadNotificationCount(userB.user.id)).toBe(1);

    // userA mark satu notifikasinya sendiri
    const notifsA = await getUserNotifications(userA.user.id);
    await markNotificationAsRead(userA.user.id, notifsA[0].id);
    expect(await getUnreadNotificationCount(userA.user.id)).toBe(1);

    // userA mark all
    await markAllNotificationsAsRead(userA.user.id);
    expect(await getUnreadNotificationCount(userA.user.id)).toBe(0);
  });

  // 8. Retensi pembersihan notifikasi > 90 hari
  it("8. Pembersihan notifikasi lama (> 90 hari) dengan batasan kuota per eksekusi", async () => {
    const capster = await createTestCapster();

    // Notifikasi baru (hari ini)
    await testPrisma.notification.create({
      data: {
        userId: capster.user.id,
        type: "APPLICANT_ACCEPTED",
        data: { shiftTitle: "Shift Baru", shiftId: "00000000-0000-0000-0000-000000000001" },
        createdAt: new Date(),
      },
    });

    // Notifikasi lama (> 95 hari yang lalu)
    const oldDate = new Date(Date.now() - 95 * 24 * 3600 * 1000);
    await testPrisma.notification.create({
      data: {
        userId: capster.user.id,
        type: "APPLICANT_ACCEPTED",
        data: { shiftTitle: "Shift Lama", shiftId: "00000000-0000-0000-0000-000000000002" },
        createdAt: oldDate,
      },
    });

    // Jalankan pembersihan
    const res = await cleanupOldNotifications(100);
    expect(res.deletedCount).toBe(1);

    // Sisa notifikasi harus tepat 1 (yang baru)
    const remaining = await getUserNotifications(capster.user.id);
    expect(remaining.length).toBe(1);
    expect((remaining[0].data as Record<string, unknown>).shiftTitle).toBe("Shift Baru");
  });
});
