import crypto from "crypto";
import type { PaymentChannel, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { decryptPayoutPhone } from "@/server/crypto";
import {
  assertAllowedPaymentChannel,
  assertAllowedPayoutChannel,
  getPaymentDriver,
  getSandboxWebhookToken,
  type PaymentDriver,
} from "@/server/payments";
import { createBookingTipSchema } from "@/lib/validations/negotiation";
import { createNotification } from "./notifications";
import { isEscrowEnabled, PAYMENT_EXPIRY_MS } from "./payments";

export type PrismaTransaction = Prisma.TransactionClient;

export const TIP_EXTERNAL_ID_PREFIX = "bc_tip_";

/**
 * Melunaskan BookingTip secara idempotent dalam transaksi database dan mencairkan
 * 100% nominal tip (0% komisi platform) jika capster sudah memiliki akun pencairan.
 */
export async function settlePaidBookingTipInTx(
  tx: PrismaTransaction,
  tip: {
    id: string;
    bookingId: string;
    amount: number;
    status: string;
    booking: {
      shift: { id: string; title: string };
      capster: {
        userId: string;
        payoutChannel: string | null;
        payoutPhoneEncrypted: string | null;
        payoutAccountName: string | null;
      };
    };
  },
  paidAt: Date,
  driver?: PaymentDriver
) {
  if (tip.status === "PAID" || tip.status === "DISBURSED") {
    return { settled: false as const };
  }

  await tx.bookingTip.update({
    where: { id: tip.id },
    data: {
      status: "PAID",
      paidAt,
    },
  });

  await createNotification(tx, {
    userId: tip.booking.capster.userId,
    type: "TIP_RECEIVED",
    data: {
      shiftId: tip.booking.shift.id,
      bookingId: tip.bookingId,
      shiftTitle: tip.booking.shift.title,
      amount: tip.amount,
    },
  });

  const capster = tip.booking.capster;
  if (
    driver &&
    capster.payoutChannel &&
    capster.payoutPhoneEncrypted &&
    capster.payoutAccountName
  ) {
    try {
      assertAllowedPayoutChannel(capster.payoutChannel);
      const destinationPhone = decryptPayoutPhone(capster.payoutPhoneEncrypted);
      const payoutExtId = `bc_tip_payout_${tip.id.slice(0, 10)}_${crypto.randomBytes(3).toString("hex")}`;
      const payoutRes = await driver.createPayout({
        transactionId: tip.id,
        externalId: payoutExtId,
        channel: capster.payoutChannel,
        amount: tip.amount,
        destinationPhone,
        accountHolderName: capster.payoutAccountName,
        description: `Tip Shift ${tip.booking.shift.title}`,
      });

      if (payoutRes.status === "SUCCEEDED") {
        await tx.bookingTip.update({
          where: { id: tip.id },
          data: {
            status: "DISBURSED",
            payoutExternalId: payoutRes.externalId,
            disbursedAt: paidAt,
          },
        });
      } else {
        await tx.bookingTip.update({
          where: { id: tip.id },
          data: {
            payoutExternalId: payoutRes.externalId,
          },
        });
      }
    } catch (err) {
      console.error(`[settlePaidBookingTipInTx] Gagal mencairkan tip ${tip.id}:`, err);
    }
  }

  return { settled: true as const };
}

/**
 * Membuat Tip pasca-shift untuk booking berstatus COMPLETED (0% potongan platform).
 */
export async function createBookingTip(params: {
  bookingId: string;
  ownerUserId: string;
  amount: number;
  channel?: PaymentChannel | null;
  requireEscrow?: boolean;
  driver?: PaymentDriver;
  now?: Date;
}) {
  const parsed = createBookingTipSchema.safeParse({
    bookingId: params.bookingId,
    amount: params.amount,
    channel: params.channel ?? undefined,
  });
  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Data tip tidak valid."
    );
  }

  const now = params.now ?? new Date();
  const useEscrow = isEscrowEnabled(params.requireEscrow);
  const driver = params.driver ?? getPaymentDriver();

  return await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking" WHERE id = ${parsed.data.bookingId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    const booking = await tx.booking.findUnique({
      where: { id: parsed.data.bookingId },
      include: {
        tip: true,
        capster: { select: { id: true, userId: true } },
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    if (booking.shift.shop.userId !== params.ownerUserId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak memberi tip pada booking ini.");
    }

    if (booking.status !== "COMPLETED") {
      throw new DomainError(
        "INVALID_STATUS",
        "Tip hanya dapat diberikan setelah shift berstatus Selesai (COMPLETED)."
      );
    }

    if (booking.tip) {
      throw new DomainError(
        "ALREADY_PROCESSED",
        "Anda sudah memberikan tip untuk shift ini."
      );
    }

    if (!useEscrow) {
      const tip = await tx.bookingTip.create({
        data: {
          bookingId: booking.id,
          ownerId: params.ownerUserId,
          capsterId: booking.capster.id,
          amount: parsed.data.amount,
          channel: parsed.data.channel ?? null,
          status: "PAID",
          paidAt: now,
        },
      });

      await createNotification(tx, {
        userId: booking.capster.userId,
        type: "TIP_RECEIVED",
        data: {
          shiftId: booking.shift.id,
          bookingId: booking.id,
          shiftTitle: booking.shift.title,
          amount: parsed.data.amount,
        },
      });

      return tip;
    }

    const channel = parsed.data.channel ?? "QRIS";
    assertAllowedPaymentChannel(channel);

    const externalOrderId = `${TIP_EXTERNAL_ID_PREFIX}${booking.id.slice(0, 8)}_${crypto.randomBytes(4).toString("hex")}`;
    const expiresAt = new Date(now.getTime() + PAYMENT_EXPIRY_MS);

    const gatewayRes = await driver.createPaymentOrder({
      externalId: externalOrderId,
      bookingId: booking.id,
      channel,
      amount: parsed.data.amount, // 0% komisi platform
      description: `Tip BarberCraft - ${booking.shift.title}`,
      expiresAt,
    });

    return await tx.bookingTip.create({
      data: {
        bookingId: booking.id,
        ownerId: params.ownerUserId,
        capsterId: booking.capster.id,
        amount: parsed.data.amount,
        channel,
        externalOrderId: gatewayRes.externalId,
        qrString: gatewayRes.qrString,
        checkoutUrl: gatewayRes.checkoutUrl,
        status: "PENDING",
      },
    });
  });
}

/**
 * Simulasi pembayaran Tip lunas pada mode Sandbox.
 */
export async function simulateSandboxTipPaid(params: {
  bookingId: string;
  ownerUserId: string;
}) {
  const driver = getPaymentDriver();
  if (driver.providerName !== "sandbox") {
    throw new DomainError(
      "FORBIDDEN",
      "Simulasi pembayaran tip hanya tersedia pada mode sandbox."
    );
  }

  const tip = await prisma.bookingTip.findUnique({
    where: { bookingId: params.bookingId },
    include: {
      booking: {
        include: {
          shift: { select: { id: true, title: true } },
          capster: {
            select: {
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

  if (!tip || tip.ownerId !== params.ownerUserId) {
    throw new DomainError("NOT_FOUND", "Data tip tidak ditemukan.");
  }
  if (tip.status !== "PENDING" || !tip.externalOrderId) {
    throw new DomainError("INVALID_STATUS", "Tip sudah diproses atau tidak menunggu pembayaran.");
  }

  const token = getSandboxWebhookToken();
  if (!token) {
    throw new DomainError("UNAUTHORIZED", "Token webhook sandbox tidak tersedia.");
  }

  const paidAt = new Date();
  return await prisma.$transaction(async (tx) => {
    const fresh = await tx.bookingTip.findUniqueOrThrow({
      where: { id: tip.id },
      include: {
        booking: {
          include: {
            shift: { select: { id: true, title: true } },
            capster: {
              select: {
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
    return await settlePaidBookingTipInTx(tx, fresh, paidAt, driver);
  });
}
