import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { applyShift } from "@/server/services/bookings";
import { decideCounterOffer } from "@/server/services/negotiation";
import {
  createOrSelectPaymentOrder,
  handlePaymentWebhook,
  updateCapsterPayoutAccount,
} from "@/server/services/payments";
import { createBookingTip } from "@/server/services/tips";
import { getSandboxWebhookToken } from "@/server/payments";
import { DomainError } from "@/server/errors";

describe("Phase 28 Automated Tests: Counter-Offer (Negosiasi Tarif) & Sistem Tip", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Validasi batas Counter-Offer (50%..200%, kelipatan 1000, batas kredit Escrow Rollover) & sanitasi nomor WA", async () => {
    const owner = await createTestOwner();
    const cap1 = await createTestCapster({ name: "Capster 1" });
    const cap2 = await createTestCapster({ name: "Capster 2" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 200000,
    });

    // < 50% (90.000) -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 90000,
      })
    ).rejects.toThrow(DomainError);

    // > 200% (450.000) -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 450000,
      })
    ).rejects.toThrow(DomainError);

    // Bukan kelipatan 1.000 -> ditolak
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 250500,
      })
    ).rejects.toThrow(DomainError);

    // Kredit Escrow Rollover aktif (200.000) -> tolak pengajuan > 200.000
    await testPrisma.shift.update({
      where: { id: shift.id },
      data: {
        heldPaymentOrderId: "held_order_dummy",
        escrowCreditAmount: 200000,
      },
    });
    await expect(
      applyShift({
        shiftId: shift.id,
        capsterProfileId: cap1.profile.id,
        proposedPayAmount: 250000,
      })
    ).rejects.toThrow(DomainError);

    // Kosongkan heldPaymentOrderId dan ajukan 250.000 dengan alasan berisi nomor WA -> tersensor
    await testPrisma.shift.update({
      where: { id: shift.id },
      data: { heldPaymentOrderId: null, escrowCreditAmount: 0 },
    });
    const booking = await applyShift({
      shiftId: shift.id,
      capsterProfileId: cap2.profile.id,
      proposedPayAmount: 250000,
      counterOfferReason: "Jarak jauh, hubungi 0812-3456-7890 ya",
    });

    expect(booking.counterOfferStatus).toBe("PENDING");
    expect(booking.proposedPayAmount).toBe(250000);
    expect(booking.counterOfferReason).not.toContain("0812");

    const notif = await testPrisma.notification.findFirst({
      where: { userId: owner.user.id, type: "COUNTER_OFFER_SUBMITTED" },
    });
    expect(notif).not.toBeNull();
  });

  it("2. Keputusan Owner pada Counter-Offer: ACCEPT set agreedPayAmount tanpa ubah Shift.payAmount & dipakai di PaymentOrder; REJECT kembalikan ke standar", async () => {
    const owner = await createTestOwner();
    const capA = await createTestCapster({ name: "Capster A" });
    const capB = await createTestCapster({ name: "Capster B" });
    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 200000,
      capsterCount: 2,
    });

    const bA = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capA.profile.id,
      proposedPayAmount: 260000,
      counterOfferReason: "Bawa alat lengkap",
    });
    const bB = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capB.profile.id,
      proposedPayAmount: 240000,
    });

    // Owner setujui bA dengan escrow aktif -> AWAITING_PAYMENT, agreedPayAmount = 260.000, Shift.payAmount tetap 200.000
    const resAccept = await decideCounterOffer({
      bookingId: bA.id,
      shopId: owner.profile.id,
      decision: "ACCEPT",
      requireEscrow: true,
    });
    expect(resAccept.status).toBe("AWAITING_PAYMENT");
    expect(resAccept.agreedPayAmount).toBe(260000);

    const dbShift = await testPrisma.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(dbShift.payAmount).toBe(200000);

    const order = await createOrSelectPaymentOrder({
      bookingId: bA.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
    });
    expect(order.shiftAmount).toBe(260000);
    expect(order.platformFee).toBe(13000); // 5% dari 260.000
    expect(order.totalAmount).toBe(273000);

    // Owner tolak negosiasi bB -> counterOfferStatus = REJECTED, agreedPayAmount = null, status tetap PENDING
    const resReject = await decideCounterOffer({
      bookingId: bB.id,
      shopId: owner.profile.id,
      decision: "REJECT",
    });
    expect(resReject.counterOfferStatus).toBe("REJECTED");
    expect(resReject.agreedPayAmount).toBeNull();
    expect(resReject.status).toBe("PENDING");
  });

  it("3. Sistem Tip 0% komisi: hanya untuk COMPLETED, cegah duplikasi, dan webhook PAID mencairkan ke akun pencairan capster", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster({ name: "Capster Tip" });
    await updateCapsterPayoutAccount({
      userId: capster.user.id,
      input: {
        payoutChannel: "DANA",
        payoutAccountName: "Capster Tip",
        payoutPhone: "081234567890",
      },
    });

    const shift = await createTestShift({
      shopId: owner.profile.id,
      payAmount: 250000,
    });
    const bookingPending = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "ACCEPTED",
    });

    // Tolak tip jika belum COMPLETED
    await expect(
      createBookingTip({
        bookingId: bookingPending.id,
        ownerUserId: owner.user.id,
        amount: 20000,
        channel: "QRIS",
        requireEscrow: true,
      })
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });

    // Ubah ke COMPLETED -> buat Tip 50.000 via Escrow
    await testPrisma.booking.update({
      where: { id: bookingPending.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    const tip = await createBookingTip({
      bookingId: bookingPending.id,
      ownerUserId: owner.user.id,
      amount: 50000,
      channel: "QRIS",
      requireEscrow: true,
    });
    expect(tip.status).toBe("PENDING");
    expect(tip.amount).toBe(50000);
    expect(tip.externalOrderId).toBeTruthy();

    // Tolak tip ganda pada booking yang sama
    await expect(
      createBookingTip({
        bookingId: bookingPending.id,
        ownerUserId: owner.user.id,
        amount: 10000,
        channel: "QRIS",
        requireEscrow: true,
      })
    ).rejects.toMatchObject({ code: "ALREADY_PROCESSED" });

    // Simulasikan webhook PAID untuk Tip -> status menjadi DISBURSED (karena akun DANA sudah ada) & notifikasi TIP_RECEIVED terkirim
    await handlePaymentWebhook({
      rawBody: JSON.stringify({
        eventId: "evt_tip_1",
        eventType: "payment.paid",
        externalId: tip.externalOrderId,
        amount: 50000,
        status: "PAID",
      }),
      headers: { "x-callback-token": getSandboxWebhookToken() },
    });

    const settledTip = await testPrisma.bookingTip.findUniqueOrThrow({
      where: { id: tip.id },
    });
    expect(settledTip.status).toBe("DISBURSED");
    expect(settledTip.paidAt).not.toBeNull();
    expect(settledTip.disbursedAt).not.toBeNull();

    const tipNotif = await testPrisma.notification.findFirst({
      where: { userId: capster.user.id, type: "TIP_RECEIVED" },
    });
    expect(tipNotif).not.toBeNull();
  });
});
