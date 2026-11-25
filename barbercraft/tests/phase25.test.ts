import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { isUrgentShift } from "@/lib/urgent";
import { getCapsterFeedShifts } from "@/lib/queries/capster";
import { createShift } from "@/server/services/shifts";
import { broadcastUrgentShiftStandalone } from "@/server/services/urgent";
import {
  acceptApplicant,
  applyShift,
  cancelBookingByCapster,
} from "@/server/services/bookings";
import { createOrSelectPaymentOrder, handlePaymentWebhook } from "@/server/services/payments";
import { getSandboxWebhookToken } from "@/server/payments";
import { getWibDateString } from "@/lib/format";

describe("Phase 25 Automated Tests: SOS Urgent Shift & Escrow Rollover", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Deteksi isUrgentShift (<= 6 jam vs > 6 jam) dan pengurutan teratas di feed Capster", async () => {
    const now = new Date();
    const in2Hours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const in6Hours = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    const in8Hours = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const past1Hour = new Date(now.getTime() - 1 * 60 * 60 * 1000);

    expect(isUrgentShift(in2Hours, now, "OPEN")).toBe(true);
    expect(isUrgentShift(in6Hours, now, "OPEN")).toBe(true);
    expect(isUrgentShift(in8Hours, now, "OPEN")).toBe(false);
    expect(isUrgentShift(past1Hour, now, "OPEN")).toBe(false);
    expect(isUrgentShift(in2Hours, now, "BOOKED")).toBe(false);

    const owner = await createTestOwner();
    const capster = await createTestCapster();

    const normalShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      endAt: new Date(now.getTime() + 30 * 60 * 60 * 1000),
    });
    const urgentShift = await createTestShift({
      shopId: owner.profile.id,
      startAt: in2Hours,
      endAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    });

    const feed = await getCapsterFeedShifts(capster.profile.id);
    expect(feed).toHaveLength(2);
    expect(feed[0].id).toBe(urgentShift.id);
    expect(feed[0].isUrgent).toBe(true);
    expect(feed[1].id).toBe(normalShift.id);
    expect(feed[1].isUrgent).toBe(false);
  });

  it("2. Broadcast SOS terarah hanya ke capster tersedia dalam radius <= 15 km dan idempotent", async () => {
    const owner = await createTestOwner({ shopName: "Roots Kemang" });
    // Set koordinat barbershop di Kemang, Jakarta Selatan
    await testPrisma.barberProfile.update({
      where: { id: owner.profile.id },
      data: { latitude: -6.2607, longitude: 106.8133, city: "Jakarta Selatan" },
    });

    const capNear = await createTestCapster({ name: "Capster Dekat" });
    const capFar = await createTestCapster({ name: "Capster Jauh" });
    const capBlackout = await createTestCapster({ name: "Capster Libur" });
    const capBusy = await createTestCapster({ name: "Capster Sibuk" });
    const capHidden = await createTestCapster({ name: "Capster Tersembunyi" });

    const now = new Date();
    const startAt = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const endAt = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const ymdWib = getWibDateString(startAt);

    // ~2 km dari Kemang
    await testPrisma.capsterProfile.update({
      where: { id: capNear.profile.id },
      data: { latitude: -6.25, longitude: 106.82 },
    });
    // ~50 km (Bogor) -> harus dikecualikan
    await testPrisma.capsterProfile.update({
      where: { id: capFar.profile.id },
      data: { latitude: -6.5971, longitude: 106.806 },
    });
    // Dekat tapi blackout pada tanggal shift
    await testPrisma.capsterProfile.update({
      where: { id: capBlackout.profile.id },
      data: { latitude: -6.255, longitude: 106.815, blackoutDates: [ymdWib] },
    });
    // Dekat tapi punya booking ACCEPTED yang bertabrakan
    await testPrisma.capsterProfile.update({
      where: { id: capBusy.profile.id },
      data: { latitude: -6.255, longitude: 106.815 },
    });
    const otherOwner = await createTestOwner();
    const conflictShift = await createTestShift({
      shopId: otherOwner.profile.id,
      startAt,
      endAt,
    });
    await createTestBooking({
      shiftId: conflictShift.id,
      capsterId: capBusy.profile.id,
      status: "ACCEPTED",
    });
    // Dekat tapi isProfileVisible = false
    await testPrisma.capsterProfile.update({
      where: { id: capHidden.profile.id },
      data: { latitude: -6.255, longitude: 106.815, isProfileVisible: false },
    });

    // Buat shift mendesak secara langsung via testPrisma untuk menguji broadcastUrgentShiftStandalone
    const urgentShift = await testPrisma.shift.create({
      data: {
        shopId: owner.profile.id,
        title: "Shift SOS Kemang",
        date: startAt,
        startTime: "14.00",
        endTime: "18.00",
        startAt,
        endAt,
        payAmount: 300000,
        checkInPin: "4321",
        capsterCount: 1,
        status: "OPEN",
      },
    });

    const firstRun = await broadcastUrgentShiftStandalone(urgentShift.id, now);
    expect(firstRun.skipped).toBe(false);
    expect(firstRun.sentCount).toBe(1);

    const notifs = await testPrisma.notification.findMany({
      where: { type: "URGENT_SHIFT_BROADCAST" },
    });
    expect(notifs).toHaveLength(1);
    expect(notifs[0].userId).toBe(capNear.user.id);

    // Panggilan kedua harus idempotent (skipped = true, 0 notifikasi tambahan)
    const secondRun = await broadcastUrgentShiftStandalone(urgentShift.id, now);
    expect(secondRun.skipped).toBe(true);
    expect(secondRun.sentCount).toBe(0);

    // Juga uji trigger otomatis via createShift untuk shift <= 6 jam dengan fallback kota
    await testPrisma.barberProfile.update({
      where: { id: otherOwner.profile.id },
      data: { latitude: null, longitude: null, city: "Bandung" },
    });
    const capBandung = await createTestCapster({ name: "Capster Bandung" });
    await testPrisma.capsterProfile.update({
      where: { id: capBandung.profile.id },
      data: { city: "Bandung" },
    });

    // Gunakan tanggal hari ini/besok WIB yang < 6 jam dari fixedNow
    const fixedNow = new Date("2026-12-01T03:00:00.000Z"); // 10:00 WIB
    const createdAuto = await createShift({
      shopId: otherOwner.profile.id,
      data: {
        title: "Shift SOS Bandung",
        date: "2026-12-01",
        startTime: "13.00", // 13:00 WIB -> 3 jam dari 10:00 WIB
        endTime: "17.00",
        payAmount: 250000,
        capsterCount: 1,
        requiredSkills: ["Classic Cut"],
        notifyFavorites: false,
      },
      now: fixedNow,
    });
    expect(createdAuto.urgentBroadcastSentAt).not.toBeNull();
    const bandungNotifs = await testPrisma.notification.findMany({
      where: {
        userId: capBandung.user.id,
        type: "URGENT_SHIFT_BROADCAST",
      },
    });
    expect(bandungNotifs).toHaveLength(1);
  });

  it("3. Escrow Rollover: pembatalan Capster A menyimpan kredit escrow di Shift, lalu penerimaan Capster B langsung ACCEPTED tanpa bayar ulang", async () => {
    const owner = await createTestOwner();
    const capA = await createTestCapster({ name: "Capster A" });
    const capB = await createTestCapster({ name: "Capster B" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
      payAmount: 250000,
    });

    // 1. Capster A melamar & diterima dengan Escrow aktif -> AWAITING_PAYMENT
    const bookingA = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capA.profile.id,
    });
    const acceptResA = await acceptApplicant({
      bookingId: bookingA.id,
      shopId: owner.profile.id,
      requireEscrow: true,
    });
    expect(acceptResA.status).toBe("AWAITING_PAYMENT");

    // 2. Owner membuat PaymentOrder QRIS & membayar lunas via webhook
    const order = await createOrSelectPaymentOrder({
      bookingId: bookingA.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
    });

    const webhookPayload = JSON.stringify({
      eventId: "evt_rollover_1",
      eventType: "payment.succeeded",
      externalId: order.externalId,
      amount: order.totalAmount,
      status: "PAID",
    });
    await handlePaymentWebhook({
      rawBody: webhookPayload,
      headers: { "x-callback-token": getSandboxWebhookToken() },
    });

    const paidBookingA = await testPrisma.booking.findUniqueOrThrow({
      where: { id: bookingA.id },
    });
    expect(paidBookingA.status).toBe("ACCEPTED");

    // 3. Capster A membatalkan booking -> Shift kembali OPEN dengan heldPaymentOrderId & escrowCreditAmount
    await cancelBookingByCapster({
      bookingId: bookingA.id,
      capsterProfileId: capA.profile.id,
      reason: "Mendadak sakit demam tinggi",
    });

    const reopenedShift = await testPrisma.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(reopenedShift.status).toBe("OPEN");
    expect(reopenedShift.heldPaymentOrderId).toBe(order.id);
    expect(reopenedShift.escrowCreditAmount).toBe(250000);

    // 4. Capster B melamar & Owner menerima dengan requireEscrow: true -> langsung ACCEPTED!
    const bookingB = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capB.profile.id,
    });
    const acceptResB = await acceptApplicant({
      bookingId: bookingB.id,
      shopId: owner.profile.id,
      requireEscrow: true,
    });
    expect(acceptResB.status).toBe("ACCEPTED");

    const updatedBookingB = await testPrisma.booking.findUniqueOrThrow({
      where: { id: bookingB.id },
    });
    expect(updatedBookingB.status).toBe("ACCEPTED");

    // PaymentOrder & Transaction berpindah ke Capster B dan kredit shift dikosongkan
    const movedOrder = await testPrisma.paymentOrder.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(movedOrder.bookingId).toBe(bookingB.id);

    const movedTx = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: bookingB.id },
    });
    expect(movedTx.userId).toBe(capB.user.id);
    expect(movedTx.status).toBe("ESCROWED");

    const finalShift = await testPrisma.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(finalShift.status).toBe("BOOKED");
    expect(finalShift.heldPaymentOrderId).toBeNull();
    expect(finalShift.escrowCreditAmount).toBe(0);

    const allOrders = await testPrisma.paymentOrder.findMany();
    expect(allOrders).toHaveLength(1);

    const rolloverNotif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "ESCROW_ROLLOVER_APPLIED" },
    });
    expect(rolloverNotif).not.toBeNull();
  });
});

