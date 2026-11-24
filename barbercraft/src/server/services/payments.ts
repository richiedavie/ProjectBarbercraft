import crypto from "crypto";
import type { PaymentChannel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { assertBookingTransition } from "@/server/lifecycle";
import {
  decryptPayoutPhone,
  encryptPayoutPhone,
  maskPayoutPhone,
  normalizePayoutPhone08,
} from "@/server/crypto";
import {
  assertAllowedPaymentChannel,
  assertAllowedPayoutChannel,
  calculatePlatformFee,
  getPaymentDriver,
  getSandboxWebhookToken,
  type PaymentDriver,
} from "@/server/payments";
import {
  capsterPayoutAccountSchema,
  createPaymentOrderSchema,
  type CapsterPayoutAccountInput,
} from "@/lib/validations/payment";
import { createNotification } from "./notifications";
import { syncShiftStatus } from "./shifts";

export const PAYMENT_EXPIRY_MS = 2 * 60 * 60 * 1000; // 2 jam batas bayar Owner
export const PAYOUT_DISPUTE_HOLD_MS = 2 * 60 * 60 * 1000; // 2 jam masa sanggah setelah COMPLETED

export function isEscrowEnabled(explicit?: boolean): boolean {
  if (typeof explicit === "boolean") return explicit;
  if (process.env.VITEST) return false;
  return process.env.ESCROW_ENABLED === "true";
}

/**
 * Menyimpan akun pencairan DANA / GoPay milik Capster secara terenkripsi (AES-256-GCM).
 * Nomor HP mentah tidak pernah disimpan plaintext dan tidak pernah dikembalikan ke UI.
 */
export async function updateCapsterPayoutAccount(params: {
  userId: string;
  input: CapsterPayoutAccountInput;
}) {
  const parsed = capsterPayoutAccountSchema.safeParse(params.input);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message || "Data akun pencairan tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  assertAllowedPayoutChannel(parsed.data.payoutChannel);

  const normalized = normalizePayoutPhone08(parsed.data.payoutPhone);
  const encrypted = encryptPayoutPhone(normalized);
  const last4 = normalized.slice(-4);

  const updated = await prisma.capsterProfile.update({
    where: { userId: params.userId },
    data: {
      payoutChannel: parsed.data.payoutChannel,
      payoutPhoneEncrypted: encrypted,
      payoutPhoneLast4: last4,
      payoutAccountName: parsed.data.payoutAccountName.trim(),
    },
    select: {
      id: true,
      payoutChannel: true,
      payoutPhoneLast4: true,
      payoutAccountName: true,
    },
  });

  return {
    ...updated,
    maskedPhone: maskPayoutPhone(normalized, last4),
  };
}

/**
 * Membuat atau memilih ulang metode pembayaran Escrow (KHUSUS QRIS, DANA, GoPay)
 * untuk booking berstatus AWAITING_PAYMENT milik Owner.
 */
export async function createOrSelectPaymentOrder(params: {
  bookingId: string;
  ownerUserId: string;
  channel: PaymentChannel | string;
  driver?: PaymentDriver;
  now?: Date;
}) {
  const parsed = createPaymentOrderSchema.safeParse({
    bookingId: params.bookingId,
    channel: params.channel,
  });
  if (!parsed.success) {
    const msg =
      parsed.error.issues[0]?.message ||
      "Metode pembayaran hanya mendukung QRIS, DANA, atau GoPay.";
    throw new DomainError("VALIDATION_ERROR", msg);
  }

  assertAllowedPaymentChannel(parsed.data.channel);
  const driver = params.driver ?? getPaymentDriver();
  const now = params.now ?? new Date();

  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    include: {
      paymentOrder: true,
      shift: {
        include: {
          shop: { select: { id: true, userId: true, shopName: true } },
        },
      },
    },
  });

  if (!booking) {
    throw new DomainError("NOT_FOUND", "Data booking tidak ditemukan.");
  }
  if (booking.shift.shop.userId !== params.ownerUserId) {
    throw new DomainError("FORBIDDEN", "Anda tidak berhak membayar booking ini.");
  }
  if (booking.status !== "AWAITING_PAYMENT") {
    throw new DomainError(
      "INVALID_STATUS",
      "Pembayaran hanya dapat dibuat untuk booking berstatus Menunggu Pembayaran."
    );
  }

  const existingOrder = booking.paymentOrder;
  if (existingOrder && existingOrder.status === "PAID") {
    return existingOrder;
  }

  const expiresAt =
    existingOrder && existingOrder.status === "PENDING"
      ? existingOrder.expiresAt
      : new Date(now.getTime() + PAYMENT_EXPIRY_MS);

  if (expiresAt <= now) {
    throw new DomainError(
      "INVALID_STATUS",
      "Batas waktu pembayaran 2 jam telah berakhir."
    );
  }

  const shiftAmount = booking.shift.payAmount;
  const platformFee = calculatePlatformFee(shiftAmount);
  const totalAmount = shiftAmount + platformFee;
  const externalId = `bc_pay_${booking.id.slice(0, 8)}_${crypto.randomBytes(4).toString("hex")}`;

  const gatewayRes = await driver.createPaymentOrder({
    externalId,
    bookingId: booking.id,
    channel: parsed.data.channel,
    amount: totalAmount,
    description: `Escrow BarberCraft - ${booking.shift.title}`,
    expiresAt,
  });

  return await prisma.paymentOrder.upsert({
    where: { bookingId: booking.id },
    create: {
      bookingId: booking.id,
      externalId: gatewayRes.externalId,
      provider: gatewayRes.provider,
      channel: parsed.data.channel,
      shiftAmount,
      platformFee,
      totalAmount,
      status: "PENDING",
      qrString: gatewayRes.qrString,
      checkoutUrl: gatewayRes.checkoutUrl,
      expiresAt,
    },
    update: {
      externalId: gatewayRes.externalId,
      provider: gatewayRes.provider,
      channel: parsed.data.channel,
      shiftAmount,
      platformFee,
      totalAmount,
      status: "PENDING",
      qrString: gatewayRes.qrString,
      checkoutUrl: gatewayRes.checkoutUrl,
      expiresAt,
    },
  });
}

/**
 * Menangani webhook pembayaran terverifikasi secara idempotent (WebhookEventLog):
 * - Signature / token tidak valid -> tolak UNAUTHORIZED (HTTP 401).
 * - Event duplikat (eventId sudah ada) -> return duplicate: true tanpa efek ganda.
 * - Status PAID -> PaymentOrder PAID, Booking AWAITING_PAYMENT -> ACCEPTED (membuka WA),
 *   Transaction EARNING berstatus ESCROWED, syncShiftStatus, dan notifikasi kedua pihak.
 */
export async function handlePaymentWebhook(params: {
  rawBody: string;
  headers: Headers | Record<string, string | null | undefined>;
  driver?: PaymentDriver;
  now?: Date;
}) {
  const driver = params.driver ?? getPaymentDriver();
  const isValid = driver.verifyWebhookSignature({
    rawBody: params.rawBody,
    headers: params.headers,
  });

  if (!isValid) {
    throw new DomainError("UNAUTHORIZED", "Signature webhook pembayaran tidak valid.");
  }

  const event = driver.parseWebhookEvent(params.rawBody);
  const now = params.now ?? new Date();

  return await prisma.$transaction(async (tx) => {
    // 1. Idempotensi webhook berbasis unique eventId
    const existingLog = await tx.webhookEventLog.findUnique({
      where: { eventId: event.eventId },
    });
    if (existingLog) {
      return { ok: true, duplicate: true, eventId: event.eventId, status: event.status };
    }

    try {
      await tx.webhookEventLog.create({
        data: {
          provider: event.provider,
          eventId: event.eventId,
          eventType: event.eventType,
          processedAt: now,
        },
      });
    } catch (err: unknown) {
      if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
        return { ok: true, duplicate: true, eventId: event.eventId, status: event.status };
      }
      throw err;
    }

    // 2. Cari PaymentOrder terkait
    const order = await tx.paymentOrder.findUnique({
      where: { externalId: event.externalId },
      include: {
        booking: {
          include: {
            capster: { select: { id: true, userId: true } },
            shift: {
              include: {
                shop: { select: { id: true, userId: true, shopName: true } },
              },
            },
          },
        },
      },
    });

    if (!order) {
      return { ok: true, duplicate: false, ignored: true, eventId: event.eventId };
    }

    // Kunci baris Shift & Booking (urutan lock baku: Shift -> Booking)
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${order.booking.shiftId} FOR UPDATE
    `;
    await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking" WHERE id = ${order.bookingId} FOR UPDATE
    `;

    if (event.status === "PAID") {
      if (order.status === "PAID") {
        return { ok: true, duplicate: true, eventId: event.eventId, status: "PAID" };
      }

      const paidAt = event.paidAt ?? now;

      await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: "PAID",
          paidAt,
        },
      });

      if (order.booking.status === "AWAITING_PAYMENT") {
        assertBookingTransition(order.booking.status, "ACCEPTED");
        await tx.booking.update({
          where: { id: order.bookingId },
          data: { status: "ACCEPTED" },
        });
      }

      // Catat Transaction berstatus ESCROWED (idempotent lewat unique bookingId)
      const existingTx = await tx.transaction.findUnique({
        where: { bookingId: order.bookingId },
      });
      if (!existingTx) {
        await tx.transaction.create({
          data: {
            userId: order.booking.capster.userId,
            bookingId: order.bookingId,
            type: "EARNING",
            amount: order.shiftAmount,
            status: "ESCROWED",
            paidAt: null,
          },
        });
      }

      await syncShiftStatus(tx, order.booking.shiftId);

      // Notifikasi kedua pihak (tanpa nomor WA di payload)
      await createNotification(tx, {
        userId: order.booking.capster.userId,
        type: "APPLICANT_ACCEPTED",
        data: {
          shiftId: order.booking.shiftId,
          bookingId: order.bookingId,
          shiftTitle: order.booking.shift.title,
        },
      });

      await createNotification(tx, {
        userId: order.booking.shift.shop.userId,
        type: "PAYMENT_CONFIRMED",
        data: {
          shiftId: order.booking.shiftId,
          bookingId: order.bookingId,
          shiftTitle: order.booking.shift.title,
          amount: order.totalAmount,
        },
      });

      return { ok: true, duplicate: false, eventId: event.eventId, status: "PAID" };
    }

    if (event.status === "EXPIRED" && order.status === "PENDING") {
      await tx.paymentOrder.update({
        where: { id: order.id },
        data: { status: "EXPIRED" },
      });

      if (order.booking.status === "AWAITING_PAYMENT") {
        await tx.booking.update({
          where: { id: order.bookingId },
          data: {
            status: "CANCELLED",
            cancelledBy: "SYSTEM",
            cancelledAt: now,
            cancelReason: "Batas waktu pembayaran escrow kedaluwarsa.",
          },
        });
        await syncShiftStatus(tx, order.booking.shiftId);
      }

      await createNotification(tx, {
        userId: order.booking.shift.shop.userId,
        type: "PAYMENT_EXPIRED",
        data: {
          shiftId: order.booking.shiftId,
          bookingId: order.bookingId,
          shiftTitle: order.booking.shift.title,
        },
      });

      return { ok: true, duplicate: false, eventId: event.eventId, status: "EXPIRED" };
    }

    return { ok: true, duplicate: false, ignored: true, eventId: event.eventId };
  });
}

/**
 * Membatalkan tagihan pembayaran AWAITING_PAYMENT yang melewati batas waktu 2 jam (dipanggil cron expire-shifts).
 * Membuka kembali kuota kursi shift secara otomatis dan idempotent.
 */
export async function expireOverduePaymentOrders(now: Date = new Date()) {
  const twoHoursAgo = new Date(now.getTime() - PAYMENT_EXPIRY_MS);

  const overdueBookings = await prisma.booking.findMany({
    where: {
      status: "AWAITING_PAYMENT",
      OR: [
        {
          paymentOrder: {
            is: {
              status: "PENDING",
              expiresAt: { lte: now },
            },
          },
        },
        {
          paymentOrder: { is: null },
          updatedAt: { lte: twoHoursAgo },
        },
      ],
    },
    select: {
      id: true,
      shiftId: true,
    },
  });

  const expiredBookingIds: string[] = [];

  for (const item of overdueBookings) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Shift" WHERE id = ${item.shiftId} FOR UPDATE
        `;
        await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Booking" WHERE id = ${item.id} FOR UPDATE
        `;

        const current = await tx.booking.findUnique({
          where: { id: item.id },
          include: {
            paymentOrder: true,
            shift: {
              include: {
                shop: { select: { userId: true } },
              },
            },
          },
        });

        if (!current || current.status !== "AWAITING_PAYMENT") return;

        if (current.paymentOrder && current.paymentOrder.status === "PENDING") {
          await tx.paymentOrder.update({
            where: { id: current.paymentOrder.id },
            data: { status: "EXPIRED" },
          });
        }

        await tx.booking.update({
          where: { id: current.id },
          data: {
            status: "CANCELLED",
            cancelledBy: "SYSTEM",
            cancelledAt: now,
            cancelReason: "Batas waktu pembayaran escrow 2 jam telah kedaluwarsa.",
          },
        });

        await syncShiftStatus(tx, current.shiftId);

        await createNotification(tx, {
          userId: current.shift.shop.userId,
          type: "PAYMENT_EXPIRED",
          data: {
            shiftId: current.shiftId,
            bookingId: current.id,
            shiftTitle: current.shift.title,
          },
        });

        expiredBookingIds.push(current.id);
      });
    } catch (err) {
      console.error(`[expireOverduePaymentOrders] Gagal memproses booking ${item.id}:`, err);
    }
  }

  return { expiredPaymentCount: expiredBookingIds.length, expiredBookingIds };
}

/**
 * Cron Auto-Disbursement (/api/cron/process-payouts):
 * - Mencairkan dana bersih Transaction berstatus ESCROWED untuk booking COMPLETED
 *   yang telah melewati masa sanggah 2 jam (completedAt <= now - 2 jam).
 * - Jika terdapat laporan sengketa aktif (Report.status === "OPEN") pada booking atau transaksi -> FREEZE (ditahan).
 * - Mencairkan hanya ke kanal DANA atau GoPay terenkripsi milik Capster.
 */
export async function processEligiblePayouts(params?: {
  limit?: number;
  driver?: PaymentDriver;
  now?: Date;
}) {
  const limit = params?.limit ?? 100;
  const driver = params?.driver ?? getPaymentDriver();
  const now = params?.now ?? new Date();
  const holdCutoff = new Date(now.getTime() - PAYOUT_DISPUTE_HOLD_MS);

  const candidates = await prisma.transaction.findMany({
    where: {
      type: "EARNING",
      status: "ESCROWED",
      payoutRecord: { is: null },
      booking: {
        is: {
          status: "COMPLETED",
          completedAt: { lte: holdCutoff },
        },
      },
    },
    select: {
      id: true,
    },
    take: limit,
  });

  let disbursedCount = 0;
  let frozenCount = 0;
  let failedCount = 0;
  let missingAccountCount = 0;

  for (const cand of candidates) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Transaction" WHERE id = ${cand.id} FOR UPDATE
        `;
        if (!locked || locked.length === 0) return "SKIP" as const;

        const trx = await tx.transaction.findUnique({
          where: { id: cand.id },
          include: {
            payoutRecord: true,
            booking: {
              include: {
                shift: { select: { id: true, title: true } },
                capster: {
                  select: {
                    id: true,
                    userId: true,
                    payoutChannel: true,
                    payoutPhoneEncrypted: true,
                    payoutAccountName: true,
                  },
                },
              },
            },
          },
        });

        if (
          !trx ||
          trx.status !== "ESCROWED" ||
          trx.payoutRecord ||
          !trx.booking ||
          trx.booking.status !== "COMPLETED" ||
          !trx.booking.completedAt ||
          trx.booking.completedAt > holdCutoff
        ) {
          return "SKIP" as const;
        }

        // Cek apakah ada sengketa aktif (OPEN) di Report pada booking atau transaksi terkait -> FREEZE!
        const activeDisputeCount = await tx.report.count({
          where: {
            status: "OPEN",
            OR: [{ bookingId: trx.booking.id }, { transactionId: trx.id }],
          },
        });

        if (activeDisputeCount > 0) {
          return "FROZEN" as const;
        }

        const capster = trx.booking.capster;
        if (
          !capster.payoutChannel ||
          !capster.payoutPhoneEncrypted ||
          !capster.payoutAccountName
        ) {
          return "MISSING_ACCOUNT" as const;
        }

        assertAllowedPayoutChannel(capster.payoutChannel);

        // Dekripsi nomor HP pencairan hanya di memori server
        const destinationPhone = decryptPayoutPhone(capster.payoutPhoneEncrypted);
        const externalId = `bc_payout_${trx.id.slice(0, 10)}_${crypto.randomBytes(3).toString("hex")}`;

        const payoutRes = await driver.createPayout({
          externalId,
          channel: capster.payoutChannel,
          amount: trx.amount,
          destinationPhone,
          accountHolderName: capster.payoutAccountName,
          description: `Pencairan Shift ${trx.booking.shift.title}`,
        });

        await tx.payoutRecord.create({
          data: {
            transactionId: trx.id,
            externalId: payoutRes.externalId,
            channel: capster.payoutChannel,
            amount: trx.amount,
            status: payoutRes.status,
            processedAt: payoutRes.status === "SUCCEEDED" ? now : null,
            failureReason: payoutRes.failureReason ?? null,
          },
        });

        if (payoutRes.status === "SUCCEEDED") {
          await tx.transaction.update({
            where: { id: trx.id },
            data: {
              status: "COMPLETED",
              paidAt: now,
            },
          });

          await createNotification(tx, {
            userId: trx.userId,
            type: "PAYOUT_SUCCEEDED",
            data: {
              shiftId: trx.booking.shift.id,
              bookingId: trx.booking.id,
              shiftTitle: trx.booking.shift.title,
              amount: trx.amount,
            },
          });

          return "DISBURSED" as const;
        }

        return payoutRes.status === "FAILED" ? ("FAILED" as const) : ("SKIP" as const);
      });

      if (outcome === "DISBURSED") disbursedCount++;
      else if (outcome === "FROZEN") frozenCount++;
      else if (outcome === "FAILED") failedCount++;
      else if (outcome === "MISSING_ACCOUNT") missingAccountCount++;
    } catch (err) {
      console.error(`[processEligiblePayouts] Gagal memproses transaksi ${cand.id}:`, err);
    }
  }

  return {
    disbursedCount,
    frozenCount,
    failedCount,
    missingAccountCount,
  };
}

/**
 * Helper khusus mode Sandbox agar Owner dapat menguji simulasi webhook PAID langsung dari UI lokal.
 */
export async function simulateSandboxPaymentPaid(params: {
  bookingId: string;
  ownerUserId: string;
}) {
  const driver = getPaymentDriver();
  if (driver.providerName !== "sandbox") {
    throw new DomainError(
      "FORBIDDEN",
      "Simulasi pembayaran hanya tersedia pada mode sandbox."
    );
  }

  const order = await prisma.paymentOrder.findUnique({
    where: { bookingId: params.bookingId },
    include: {
      booking: {
        include: {
          shift: {
            include: { shop: { select: { userId: true } } },
          },
        },
      },
    },
  });

  if (!order || order.booking.shift.shop.userId !== params.ownerUserId) {
    throw new DomainError("NOT_FOUND", "Tagihan pembayaran tidak ditemukan.");
  }
  if (order.status !== "PENDING") {
    throw new DomainError("INVALID_STATUS", "Tagihan pembayaran sudah tidak menunggu bayar.");
  }

  const rawBody = JSON.stringify({
    eventId: `sandbox_evt_${order.externalId}_${Date.now()}`,
    eventType: "payment.paid",
    externalId: order.externalId,
    status: "PAID",
    paidAt: new Date().toISOString(),
  });

  return await handlePaymentWebhook({
    rawBody,
    headers: { "x-callback-token": getSandboxWebhookToken() },
    driver,
  });
}

