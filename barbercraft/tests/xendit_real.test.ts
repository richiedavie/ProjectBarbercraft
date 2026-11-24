import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { testPrisma, clearTestDatabase } from "./setup";
import {
  createTestOwner,
  createTestCapster,
  createTestShift,
  createTestBooking,
} from "./helpers";
import { acceptApplicant } from "@/server/services/bookings";
import {
  createOrSelectPaymentOrder,
  generateQrCodeDataUrl,
  processEligiblePayouts,
  syncPaymentOrderWithGateway,
  updateCapsterPayoutAccount,
} from "@/server/services/payments";
import { XenditPaymentDriver } from "@/server/payments/xendit";
import { getCapsterPublicProfile } from "@/server/services/profiles";
import { POST as paymentWebhookPost } from "@/app/api/webhooks/payment/route";

const TEST_XENDIT_SECRET = "xnd_development_test_secret_key_xyz987";
const TEST_WEBHOOK_TOKEN = "xnd_webhook_verify_token_abc123";

function expectedBasicAuth(secret: string): string {
  return `Basic ${Buffer.from(`${secret}:`).toString("base64")}`;
}

describe("Xendit Real REST API Contract & Integration Tests", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    await clearTestDatabase();
    vi.restoreAllMocks();
    process.env.PAYMENT_DRIVER = "xendit";
    process.env.XENDIT_SECRET_KEY = TEST_XENDIT_SECRET;
    process.env.XENDIT_WEBHOOK_TOKEN = TEST_WEBHOOK_TOKEN;
    process.env.BETTER_AUTH_URL = "https://barbercraft.example.id";
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("1. Validasi konfigurasi ketat XenditPaymentDriver serta header Authorization Basic & Idempotency-Key + keamanan error", async () => {
    delete process.env.XENDIT_WEBHOOK_TOKEN;
    expect(() => new XenditPaymentDriver()).toThrow(/XENDIT_SECRET_KEY.*XENDIT_WEBHOOK_TOKEN/);

    process.env.XENDIT_WEBHOOK_TOKEN = TEST_WEBHOOK_TOKEN;
    delete process.env.XENDIT_SECRET_KEY;
    expect(() => new XenditPaymentDriver()).toThrow(/XENDIT_SECRET_KEY.*XENDIT_WEBHOOK_TOKEN/);

    process.env.XENDIT_SECRET_KEY = TEST_XENDIT_SECRET;
    const driver = new XenditPaymentDriver();

    const capturedCalls: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      capturedCalls.push({ url, headers, body });

      return new Response(
        JSON.stringify({ message: `Error upstream with ${TEST_XENDIT_SECRET}` }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await expect(
      driver.createPaymentOrder({
        externalId: "bc_pay_test_err",
        bookingId: "bk-1",
        channel: "QRIS",
        amount: 262500,
        description: "Test Error",
        expiresAt: new Date(Date.now() + 7200_000),
      })
    ).rejects.toThrow();

    try {
      await driver.createPaymentOrder({
        externalId: "bc_pay_test_err",
        bookingId: "bk-1",
        channel: "QRIS",
        amount: 262500,
        description: "Test Error",
        expiresAt: new Date(Date.now() + 7200_000),
      });
    } catch (err) {
      expect(err instanceof Error ? err.message : "").not.toContain(TEST_XENDIT_SECRET);
    }

    expect(capturedCalls[0].url).toBe("https://api.xendit.co/qr_codes");
    expect(capturedCalls[0].headers["Authorization"]).toBe(expectedBasicAuth(TEST_XENDIT_SECRET));
    expect(capturedCalls[0].headers["Content-Type"]).toBe("application/json");
    expect(capturedCalls[0].headers["Idempotency-Key"]).toBe("qris-bc_pay_test_err");
  });

  it("2. Pembuatan QRIS dinamis (POST /qr_codes + QRDataURL lokal) serta checkout DANA & GoPay (POST /v2/invoices dengan payment_methods terkunci)", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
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

    const requests: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const realQrisFromXendit = "00020101021226660014ID.XENDIT.QRIS.REAL.9988776655";

    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      requests.push({ url, headers, body });

      if (url === "https://api.xendit.co/qr_codes") {
        return new Response(
          JSON.stringify({ id: "qr_xnd_123", qr_string: realQrisFromXendit, status: "ACTIVE" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url === "https://api.xendit.co/v2/invoices") {
        const methods = body.payment_methods as string[];
        return new Response(
          JSON.stringify({
            id: "inv_xnd_123",
            invoice_url: `https://checkout.xendit.co/web/${methods[0].toLowerCase()}-real-123`,
            status: "PENDING",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const driver = new XenditPaymentDriver();

    // A. QRIS
    const qrisOrder = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
      driver,
    });
    expect(qrisOrder.provider).toBe("xendit");
    expect(qrisOrder.qrString).toBe(realQrisFromXendit);
    expect(requests[0].url).toBe("https://api.xendit.co/qr_codes");
    expect(requests[0].body.external_id).toBe(qrisOrder.externalId);
    expect(requests[0].body.type).toBe("DYNAMIC");
    expect(requests[0].body.currency).toBe("IDR");
    expect(requests[0].body.callback_url).toBe("https://barbercraft.example.id/api/webhooks/payment");

    // Pastikan QR DataURL dirender secara lokal tanpa panggilan eksternal tambahan
    const qrDataUrl = await generateQrCodeDataUrl(qrisOrder.qrString!);
    expect(qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);

    // B. DANA
    const danaOrder = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "DANA",
      driver,
    });
    expect(danaOrder.checkoutUrl).toBe("https://checkout.xendit.co/web/dana-real-123");
    expect(requests[1].url).toBe("https://api.xendit.co/v2/invoices");
    expect(requests[1].headers["Idempotency-Key"]).toBe(`invoice-${danaOrder.externalId}`);
    expect(requests[1].body.payment_methods).toEqual(["DANA"]);
    expect(requests[1].body.invoice_duration).toBe(7200);
    expect(requests[1].body.success_redirect_url).toBe(
      `https://barbercraft.example.id/owner/pembayaran/${booking.id}?status=success`
    );

    // C. GOPAY
    const gopayOrder = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "GOPAY",
      driver,
    });
    expect(gopayOrder.checkoutUrl).toBe("https://checkout.xendit.co/web/gopay-real-123");
    expect(requests[2].body.payment_methods).toEqual(["GOPAY"]);
  });

  it("3. Pencairan dana otomatis (POST /v2/payouts) mengirim ID_DANA / ID_GOPAY, Idempotency-Key payout-{transactionId}, dan bebas kebocoran PII ke log", async () => {
    const logSpy = vi.spyOn(console, "log");
    const errSpy = vi.spyOn(console, "error");

    const owner = await createTestOwner();
    const capDana = await createTestCapster({ name: "Capster DANA" });
    const capGopay = await createTestCapster({ name: "Capster GoPay" });

    const secretDanaPhone = "081234560991";
    const secretGopayPhone = "085788990222";

    await updateCapsterPayoutAccount({
      userId: capDana.user.id,
      input: {
        payoutChannel: "DANA",
        payoutAccountName: "Capster DANA",
        payoutPhone: secretDanaPhone,
      },
    });
    await updateCapsterPayoutAccount({
      userId: capGopay.user.id,
      input: {
        payoutChannel: "GOPAY",
        payoutAccountName: "Capster GoPay",
        payoutPhone: secretGopayPhone,
      },
    });

    const shift1 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 10 * 3600 * 1000),
      endAt: new Date(Date.now() - 3 * 3600 * 1000),
      payAmount: 250000,
    });
    const shift2 = await createTestShift({
      shopId: owner.profile.id,
      startAt: new Date(Date.now() - 10 * 3600 * 1000),
      endAt: new Date(Date.now() - 3 * 3600 * 1000),
      payAmount: 300000,
    });

    const b1 = await createTestBooking({
      shiftId: shift1.id,
      capsterId: capDana.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: b1.id },
      data: { completedAt: new Date(Date.now() - 3 * 3600 * 1000) },
    });
    const tx1 = await testPrisma.transaction.create({
      data: {
        userId: capDana.user.id,
        bookingId: b1.id,
        type: "EARNING",
        amount: 250000,
        status: "ESCROWED",
      },
    });

    const b2 = await createTestBooking({
      shiftId: shift2.id,
      capsterId: capGopay.profile.id,
      status: "COMPLETED",
    });
    await testPrisma.booking.update({
      where: { id: b2.id },
      data: { completedAt: new Date(Date.now() - 3 * 3600 * 1000) },
    });
    const tx2 = await testPrisma.transaction.create({
      data: {
        userId: capGopay.user.id,
        bookingId: b2.id,
        type: "EARNING",
        amount: 300000,
        status: "ESCROWED",
      },
    });

    const payoutCalls: Array<{
      url: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    }> = [];

    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      payoutCalls.push({ url: String(input), headers, body });

      return new Response(
        JSON.stringify({ id: "po_xnd_001", status: "ACCEPTED" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const driver = new XenditPaymentDriver();
    const res = await processEligiblePayouts({ limit: 20, driver });
    expect(res.processingCount).toBe(2);
    expect(payoutCalls).toHaveLength(2);

    const danaCall = payoutCalls.find(
      (c) => (c.body.channel_code as string) === "ID_DANA"
    )!;
    expect(danaCall).toBeDefined();
    expect(danaCall.url).toBe("https://api.xendit.co/v2/payouts");
    expect(danaCall.headers["Authorization"]).toBe(expectedBasicAuth(TEST_XENDIT_SECRET));
    expect(danaCall.headers["Idempotency-Key"]).toBe(`payout-${tx1.id}`);
    expect(danaCall.body.channel_properties).toEqual({
      account_number: secretDanaPhone,
      account_holder_name: "Capster DANA",
    });

    const gopayCall = payoutCalls.find(
      (c) => (c.body.channel_code as string) === "ID_GOPAY"
    )!;
    expect(gopayCall).toBeDefined();
    expect(gopayCall.headers["Idempotency-Key"]).toBe(`payout-${tx2.id}`);
    expect(gopayCall.body.channel_properties).toEqual({
      account_number: secretGopayPhone,
      account_holder_name: "Capster GoPay",
    });

    // Pastikan nomor HP terdekripsi tidak pernah masuk ke log
    const allLogs = [...logSpy.mock.calls, ...errSpy.mock.calls]
      .map((args) => JSON.stringify(args))
      .join(" ");
    expect(allLogs).not.toContain(secretDanaPhone);
    expect(allLogs).not.toContain(secretGopayPhone);
  });

  it("4. Handler webhook /api/webhooks/payment memverifikasi x-callback-token dan menangani qr.payment, Invoice PAID, EXPIRED, payout.succeeded, payout.failed secara idempotent", async () => {
    const admin = await testPrisma.user.create({
      data: { email: "admin_xnd@test.com", name: "Admin Xendit", role: "ADMIN" },
    });
    const owner = await createTestOwner();
    const capster = await createTestCapster();

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/qr_codes")) {
        return new Response(JSON.stringify({ qr_string: "000201QRREAL" }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ invoice_url: "https://checkout.xendit.co/web/inv-real" }),
        { status: 200 }
      );
    }) as typeof fetch;

    const driver = new XenditPaymentDriver();

    // --- A. QRIS qr.payment (COMPLETED) + Validasi nominal + Idempotensi ---
    const s1 = await createTestShift({ shopId: owner.profile.id, payAmount: 200000 });
    const b1 = await createTestBooking({
      shiftId: s1.id,
      capsterId: capster.profile.id,
      status: "PENDING",
    });
    await acceptApplicant({ bookingId: b1.id, shopId: owner.profile.id, requireEscrow: true });
    const orderQris = await createOrSelectPaymentOrder({
      bookingId: b1.id,
      ownerUserId: owner.user.id,
      channel: "QRIS",
      driver,
    });

    // Token salah -> 401
    const unauthRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": "wrong-token" },
        body: JSON.stringify({ event: "qr.payment", id: "evt_unauth" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    // Nominal mismatch -> 400 & tidak melunaskan
    const mismatchRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: JSON.stringify({
          event: "qr.payment",
          id: "evt_qr_mismatch",
          data: {
            reference_id: orderQris.externalId,
            status: "COMPLETED",
            amount: 50000,
          },
        }),
      })
    );
    expect(mismatchRes.status).toBe(400);

    // Valid qr.payment webhook -> 200, Booking ACCEPTED, WA terbuka, Transaction ESCROWED
    const qrPayload = JSON.stringify({
      event: "qr.payment",
      id: "evt_qr_paid_001",
      data: {
        reference_id: orderQris.externalId,
        status: "COMPLETED",
        amount: orderQris.totalAmount,
        created: new Date().toISOString(),
      },
    });
    const qrRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: qrPayload,
      })
    );
    expect(qrRes.status).toBe(200);
    expect((await qrRes.json()).duplicate).toBe(false);

    const b1After = await testPrisma.booking.findUniqueOrThrow({ where: { id: b1.id } });
    expect(b1After.status).toBe("ACCEPTED");
    const waCheck = await getCapsterPublicProfile(capster.profile.id, {
      userId: owner.user.id,
      role: "OWNER",
      barberProfileId: owner.profile.id,
    });
    expect(waCheck.whatsapp).toBe(capster.profile.whatsapp);

    // Kirim ulang qr.payment -> duplicate: true
    const qrReplayRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: qrPayload,
      })
    );
    expect(qrReplayRes.status).toBe(200);
    expect((await qrReplayRes.json()).duplicate).toBe(true);

    // --- B. Invoice EXPIRED -> membatalkan booking & membuka slot shift ---
    const s2 = await createTestShift({
      shopId: owner.profile.id,
      capsterCount: 1,
      payAmount: 250000,
      startAt: new Date(Date.now() + 48 * 3600 * 1000),
      endAt: new Date(Date.now() + 56 * 3600 * 1000),
    });
    const b2 = await createTestBooking({
      shiftId: s2.id,
      capsterId: capster.profile.id,
      status: "PENDING",
    });
    await acceptApplicant({ bookingId: b2.id, shopId: owner.profile.id, requireEscrow: true });
    const orderDana = await createOrSelectPaymentOrder({
      bookingId: b2.id,
      ownerUserId: owner.user.id,
      channel: "DANA",
      driver,
    });

    const expiredRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: JSON.stringify({
          id: "evt_inv_exp_001",
          external_id: orderDana.externalId,
          status: "EXPIRED",
        }),
      })
    );
    expect(expiredRes.status).toBe(200);
    expect(
      (await testPrisma.paymentOrder.findUniqueOrThrow({ where: { id: orderDana.id } })).status
    ).toBe("EXPIRED");
    expect(
      (await testPrisma.booking.findUniqueOrThrow({ where: { id: b2.id } })).status
    ).toBe("CANCELLED");
    expect(
      (await testPrisma.shift.findUniqueOrThrow({ where: { id: s2.id } })).status
    ).toBe("OPEN");

    // --- C. Payout Webhooks: payout.succeeded & payout.failed ---
    const txSuccess = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: b1.id },
    });
    await testPrisma.payoutRecord.create({
      data: {
        transactionId: txSuccess.id,
        externalId: "bc_po_succ_001",
        channel: "DANA",
        amount: txSuccess.amount,
        status: "PROCESSING",
      },
    });

    const payoutSuccRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: JSON.stringify({
          event: "payout.succeeded",
          id: "evt_po_succ_001",
          data: {
            reference_id: "bc_po_succ_001",
            status: "SUCCEEDED",
            amount: txSuccess.amount,
          },
        }),
      })
    );
    expect(payoutSuccRes.status).toBe(200);
    expect(
      (await testPrisma.payoutRecord.findUniqueOrThrow({ where: { externalId: "bc_po_succ_001" } }))
        .status
    ).toBe("SUCCEEDED");
    expect(
      (await testPrisma.transaction.findUniqueOrThrow({ where: { id: txSuccess.id } })).status
    ).toBe("COMPLETED");

    // payout.failed -> ubah PayoutRecord FAILED, kembalikan Transaction untuk ditinjau Admin, kirim notifikasi ke Admin & Capster (tanpa PII)
    const s3 = await createTestShift({ shopId: owner.profile.id, payAmount: 220000 });
    const b3 = await createTestBooking({
      shiftId: s3.id,
      capsterId: capster.profile.id,
      status: "COMPLETED",
    });
    const txFail = await testPrisma.transaction.create({
      data: {
        userId: capster.user.id,
        bookingId: b3.id,
        type: "EARNING",
        amount: 220000,
        status: "ESCROWED",
      },
    });
    await testPrisma.payoutRecord.create({
      data: {
        transactionId: txFail.id,
        externalId: "bc_po_fail_001",
        channel: "GOPAY",
        amount: 220000,
        status: "PROCESSING",
      },
    });

    const payoutFailRes = await paymentWebhookPost(
      new Request("http://localhost:3000/api/webhooks/payment", {
        method: "POST",
        headers: { "x-callback-token": TEST_WEBHOOK_TOKEN },
        body: JSON.stringify({
          event: "payout.failed",
          id: "evt_po_fail_001",
          data: {
            reference_id: "bc_po_fail_001",
            status: "FAILED",
            failure_reason: "INVALID_ACCOUNT 081234567890",
          },
        }),
      })
    );
    expect(payoutFailRes.status).toBe(200);

    const failedRecord = await testPrisma.payoutRecord.findUniqueOrThrow({
      where: { externalId: "bc_po_fail_001" },
    });
    expect(failedRecord.status).toBe("FAILED");
    expect(failedRecord.failureReason).not.toContain("081234567890");
    expect(
      (await testPrisma.transaction.findUniqueOrThrow({ where: { id: txFail.id } })).status
    ).toBe("PENDING");

    // Admin dan Capster menerima notifikasi PAYOUT_FAILED
    expect(
      await testPrisma.notification.count({
        where: { userId: admin.id, type: "PAYOUT_FAILED" },
      })
    ).toBe(1);
    expect(
      await testPrisma.notification.count({
        where: { userId: capster.user.id, type: "PAYOUT_FAILED" },
      })
    ).toBe(1);
  });

  it("5. Active Reconciliation syncPaymentOrderWithGateway melunaskan booking otomatis saat Xendit GET /v2/invoices mengembalikan PAID sebelum webhook tiba", async () => {
    const owner = await createTestOwner();
    const capster = await createTestCapster();
    const shift = await createTestShift({ shopId: owner.profile.id, payAmount: 240000 });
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

    let createdExternalId = "";
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://api.xendit.co/v2/invoices" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { external_id: string };
        createdExternalId = body.external_id;
        return new Response(
          JSON.stringify({ invoice_url: "https://checkout.xendit.co/web/gopay-sync" }),
          { status: 200 }
        );
      }
      if (url.startsWith("https://api.xendit.co/v2/invoices?external_id=")) {
        return new Response(
          JSON.stringify([
            {
              external_id: createdExternalId,
              status: "PAID",
              paid_amount: 252000,
              paid_at: new Date().toISOString(),
            },
          ]),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const driver = new XenditPaymentDriver();
    const order = await createOrSelectPaymentOrder({
      bookingId: booking.id,
      ownerUserId: owner.user.id,
      channel: "GOPAY",
      driver,
    });
    expect(order.status).toBe("PENDING");

    // Panggil syncPaymentOrderWithGateway sebelum webhook masuk
    const syncRes = await syncPaymentOrderWithGateway(booking.id, {
      ownerUserId: owner.user.id,
      driver,
    });
    expect(syncRes.status).toBe("PAID");
    expect(syncRes.synced).toBe(true);

    const updatedOrder = await testPrisma.paymentOrder.findUniqueOrThrow({
      where: { id: order.id },
    });
    expect(updatedOrder.status).toBe("PAID");

    const updatedBooking = await testPrisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(updatedBooking.status).toBe("ACCEPTED");

    const escrowTx = await testPrisma.transaction.findUniqueOrThrow({
      where: { bookingId: booking.id },
    });
    expect(escrowTx.status).toBe("ESCROWED");
    expect(escrowTx.amount).toBe(240000);

    // Panggilan ulang harus idempotent
    const syncAgain = await syncPaymentOrderWithGateway(booking.id, {
      ownerUserId: owner.user.id,
      driver,
    });
    expect(syncAgain.status).toBe("PAID");
    expect(syncAgain.synced).toBe(false);
  });
});

