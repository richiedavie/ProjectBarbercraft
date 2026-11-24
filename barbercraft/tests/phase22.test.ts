import { describe, it, expect, beforeEach } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { acceptApplicant, applyShift } from "@/server/services/bookings";
import { expireUnfilledShifts } from "@/server/services/shifts";
import {
  createOrSelectPaymentOrder,
  processEligiblePayouts,
  updateCapsterPayoutAccount,
} from "@/server/services/payments";
import { getCapsterPublicProfile } from "@/server/services/profiles";
import { decryptPayoutPhone } from "@/server/crypto";
import { getSandboxWebhookToken } from "@/server/payments";
import { POST as paymentWebhookPost } from "@/app/api/webhooks/payment/route";
import { GET as processPayoutsCronGet } from "@/app/api/cron/process-payouts/route";
import { DomainError } from "@/server/errors";

describe("Phase 22 Automated Tests: Escrow Payments & Auto-Payout (QRIS, DANA, GoPay)", () => {
  beforeEach(async () => {
    await clearTestDatabase();
  });

  it("1. Membatasi ketat metode pembayaran masuk hanya QRIS/DANA/GoPay dan pencairan keluar hanya DANA/GoPay + enkripsi nomor HP", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 250000 });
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

    // Tolak metode di luar QRIS / DANA / GoPay
    await expect(
      createOrSelectPaymentOrder({
        bookingId: booking.id,
        ownerUserId: owner.user.id,
        channel: "BCA_VA",
      })
    ).rejects.toThrow(DomainError);

    await expect(
      createOrSelectPaymentOrder({
        bookingId: booking.id,
        ownerUserId: owner.user.id,
        channel: "CREDIT_CARD",
      })
    ).rejects.toThrow(DomainError);

    // Sukses dengan QRIS, lalu bisa ganti ke DANA & GOPAY
    const qrisOrder = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
    });
    expect(qrisOrder.channel).toBe("QRIS");
    expect(qrisOrder.qrString).toBeTruthy();
    expect(qrisOrder.shiftAmount).toBe(250000);
    expect(qrisOrder.platformFee).toBe(12500);
    expect(qrisOrder.totalAmount).toBe(262500);

    const gopayOrder = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "GOPAY",
    });
    expect(gopayOrder.channel).toBe("GOPAY");
    expect(gopayOrder.checkoutUrl).toBeTruthy();

    // Tolak kanal pencairan di luar DANA / GoPay
    await expect(
      updateCapsterPayoutAccount({
        userId: capster.user.id,
        input: {
          payoutChannel: "OVO" as unknown as "DANA",
          payoutAccountName: "Capster Uji",
          payoutPhone: "081234567890",
        },
      })
    ).rejects.toThrow(DomainError);

    // Simpan akun pencairan DANA -> terenkripsi di DB, tersamar di respons
    const savedPayout = await updateCapsterPayoutAccount({
      userId: capster.user.id,
      input: {
        payoutChannel: "DANA",
        payoutAccountName: "Capster Uji",
        payoutPhone: "081234567890",
      },
    });
    expect(savedPayout.payoutChannel).toBe("DANA");
    expect(savedPayout.payoutPhoneLast4).toBe("7890");
    expect(savedPayout.maskedPhone).toBe("0812****7890");

    const dbCapster = await testPrisma.capsterProfile.findUniqueOrThrow({
      where: { id: capster.profile.id },
    });
    expect(dbCapster.payoutPhoneEncrypted).toBeTruthy();
    expect(dbCapster.payoutPhoneEncrypted).not.toContain("081234567890");
    expect(decryptPayoutPhone(dbCapster.payoutPhoneEncrypted!)).toBe("081234567890");
  });

  it("2. Webhook pembayaran: tolak signature tidak valid (401), idempotent terhadap event duplikat, ubah ke ACCEPTED (buka WA), dan catat Transaction ESCROWED", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
      payAmount: 300000,
    });
    const booking = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster.profile.id,
      status: "PENDING",
    });

    const acceptedRes = await acceptApplicant({
      bookingId: booking.id,
      shopId: owner.profile.id,
      requireEscrow: true,
    });
    expect(acceptedRes.status).toBe("AWAITING_PAYMENT");

    // Saat AWAITING_PAYMENT, nomor WhatsApp WAJIB masih terkunci (Phase 13b guard)
    const beforePayView = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(beforePayView.whatsapp).toBeNull();

    const order = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "DANA",
    });

    const payloadBody = JSON.stringify({
      eventId: "evt_unique_paid_001",
      eventType: "payment.paid",
      externalId: order.externalId,
      status: "PAID",
    });

    // 1. Signature / token tidak valid -> 401
    const badReq = new Request("http://localhost:3000/api/webhooks/payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "wrong-invalid-token",
      },
      body: payloadBody,
    });
    const badRes = await paymentWebhookPost(badReq);
    expect(badRes.status).toBe(401);

    // 2. Signature valid -> 200, PaymentOrder PAID, Booking ACCEPTED, Transaction ESCROWED
    const goodReq = new Request("http://localhost:3000/api/webhooks/payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": getSandboxWebhookToken(),
      },
      body: payloadBody,
    });
    const goodRes = await paymentWebhookPost(goodReq);
    expect(goodRes.status).toBe(200);
    const goodJson = await goodRes.json();
    expect(goodJson.duplicate).toBe(false);

    const updatedOrder = await testPrisma.paymentOrder.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(updatedOrder.status).toBe("PAID");
    expect(updatedOrder.paidAt).not.toBeNull();

    const updatedBooking = await testPrisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(updatedBooking.status).toBe("ACCEPTED");

    // Setelah webhook PAID -> Booking ACCEPTED -> WhatsApp terbuka!
    const afterPayView = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(afterPayView.whatsapp).toBe(capster.profile.whatsapp);

    const escrowTx = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(escrowTx.status).toBe("ESCROWED");
    expect(escrowTx.amount).toBe(300000);

    // 3. Replay / duplicate webhook dengan eventId sama -> idempotent
    const replayReq = new Request("http://localhost:3000/api/webhooks/payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": getSandboxWebhookToken(),
      },
      body: payloadBody,
    });
    const replayRes = await paymentWebhookPost(replayReq);
    expect(replayRes.status).toBe(200);
    const replayJson = await replayRes.json();
    expect(replayJson.duplicate).toBe(true);

    // Tetap tepat 1 transaksi dan 1 WebhookEventLog
    expect(await testPrisma.transaction.count({ where: { bookingId: booking.id } })).toBe(1);
    expect(await testPrisma.webhookEventLog.count({ where: { eventId: "evt_unique_paid_001" } })).toBe(1);
  });

  it("3. Pembatalan otomatis tagihan AWAITING_PAYMENT yang kedaluwarsa (> 2 jam) membuka kembali kuota kursi shift", async () => {
    const owner = await createTestOwner();
    const capster1 = await createTestCapster();
    const capster2 = await createTestCapster();

    const shift = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
      startAt: new Date(Date.now() + 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 32 * 3600 * 1000),
    });

    const b1 = await createTestBooking({
      shiftId: shift.id,
      capsterId: capster1.profile.id,
      status: "PENDING",
    });

    await acceptApplicant({
      bookingId: b1.id,
      shopId: owner.profile.id,
      requireEscrow: true,
    });

    const order = await createOrSelectPaymentOrder({
      bookingId: b1.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
    });

    // Mundurkan expiresAt agar sudah kedaluwarsa
    await testPrisma.paymentOrder.update({
      where: { id: order.id },
      data: { expiresAt: new Date(Date.now() - 5 * 60 * 1000) },
    });

    const expireRes = await expireUnfilledShifts();
    expect(expireRes.expiredPaymentCount).toBe(1);
    expect(expireRes.expiredBookingIds).toContain(b1.id);

    const refreshedOrder = await testPrisma.paymentOrder.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(refreshedOrder.status).toBe("EXPIRED");

    const refreshedB1 = await testPrisma.booking.findUniqueOrThrow({
      where: { id: b1.id },
    });
    expect(refreshedB1.status).toBe("CANCELLED");
    expect(refreshedB1.cancelledBy).toBe("SYSTEM");

    // Shift tetap OPEN dan capster2 kini bisa melamar & diterima kembali!
    const refreshedShift = await testPrisma.shift.findUniqueOrThrow({
      where: { id: shift.id },
    });
    expect(refreshedShift.status).toBe("OPEN");

    const b2 = await applyShift({
      shiftId: shift.id,
      capsterProfileId: capster2.profile.id,
    });
    expect(b2.status).toBe("PENDING");
  });

  it("4. Auto-payout cron mencairkan dana ESCROWED setelah masa sanggah 2 jam, menahan payout saat ada sengketa OPEN, dan memproteksi CRON_SECRET", async () => {
    const owner = await createTestOwner();
    const capsterClean = await createTestCapster({ name: "Capster Lancar" });
    const capsterDisputed = await createTestCapster({ name: "Capster Sengketa" });

    await updateCapsterPayoutAccount({
      userId: capsterClean.user.id,
      input: {
        payoutChannel: "GOPAY",
        payoutAccountName: "Capster Lancar",
        payoutPhone: "081299887766",
      },
    });
    await updateCapsterPayoutAccount({
      userId: capsterDisputed.user.id,
      input: {
        payoutChannel: "DANA",
        payoutAccountName: "Capster Sengketa",
        payoutPhone: "081355443322",
      },
    });

    const shift1 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 12 * 3600 * 1000),
      endAt: new Date(Date.now() - 4 * 3600 * 1000),
      payAmount: 250000,
    });
    const shift2 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 12 * 3600 * 1000),
      endAt: new Date(Date.now() - 4 * 3600 * 1000),
      payAmount: 280000,
    });

    // Booking 1: selesai 3 jam lalu, TANPA sengketa -> harus cair otomatis
    const bClean = await testPrisma.booking.create({
      data: {
        shiftId: shift1.id,
        capsterId: capsterClean.profile.id,
        status: "COMPLETED",
        completedAt: new Date(Date.now() - 3 * 3600 * 1000),
      },
    });
    const txClean = await testPrisma.transaction.create({
      data: {
        userId: capsterClean.user.id,
        bookingId: bClean.id,
        type: "EARNING",
        amount: 250000,
        status: "ESCROWED",
      },
    });

    // Booking 2: selesai 3 jam lalu, ADA sengketa OPEN -> wajib ditahan (FREEZE)
    const bDisputed = await testPrisma.booking.create({
      data: {
        shiftId: shift2.id,
        capsterId: capsterDisputed.profile.id,
        status: "COMPLETED",
        completedAt: new Date(Date.now() - 3 * 3600 * 1000),
      },
    });
    const txDisputed = await testPrisma.transaction.create({
      data: {
        userId: capsterDisputed.user.id,
        bookingId: bDisputed.id,
        type: "EARNING",
        amount: 280000,
        status: "ESCROWED",
      },
    });

    await testPrisma.report.create({
      data: {
        reporterId: owner.user.id,
        type: "OTHER",
        status: "OPEN",
        bookingId: bDisputed.id,
        transactionId: txDisputed.id,
        message: "Terdapat keluhan kerusakan peralatan saat shift berlangsung.",
      },
    });

    // Jalankan auto-payout
    const res = await processEligiblePayouts({ limit: 50 });
    expect(res.disbursedCount).toBe(1);
    expect(res.frozenCount).toBe(1);

    // 1. txClean cair (COMPLETED + PayoutRecord SUCCEEDED + notifikasi PAYOUT_SUCCEEDED)
    const refreshedCleanTx = await testPrisma.transaction.findUniqueOrThrow({
      where: { id: txClean.id },
      include: { payoutRecord: true },
    });
    expect(refreshedCleanTx.status).toBe("COMPLETED");
    expect(refreshedCleanTx.paidAt).not.toBeNull();
    expect(refreshedCleanTx.payoutRecord?.status).toBe("SUCCEEDED");
    expect(refreshedCleanTx.payoutRecord?.channel).toBe("GOPAY");

    const payoutNotif = await testPrisma.notification.findFirst({
      where: { userId: capsterClean.user.id, type: "PAYOUT_SUCCEEDED" },
    });
    expect(payoutNotif).not.toBeNull();

    // 2. txDisputed tetap ESCROWED tanpa PayoutRecord (FREEZE!)
    const refreshedDisputedTx = await testPrisma.transaction.findUniqueOrThrow({
      where: { id: txDisputed.id },
      include: { payoutRecord: true },
    });
    expect(refreshedDisputedTx.status).toBe("ESCROWED");
    expect(refreshedDisputedTx.payoutRecord).toBeNull();

    // 3. Verifikasi otorisasi route cron /api/cron/process-payouts
    const unauthRes = await processPayoutsCronGet(
      new Request("http://localhost:3000/api/cron/process-payouts")
    );
    expect(unauthRes.status).toBe(401);

    const authRes = await processPayoutsCronGet(
      new Request("http://localhost:3000/api/cron/process-payouts", {
        headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      })
    );
    expect(authRes.status).toBe(200);
    const cronJson = await authRes.json();
    expect(cronJson.ok).toBe(true);
  });
});

