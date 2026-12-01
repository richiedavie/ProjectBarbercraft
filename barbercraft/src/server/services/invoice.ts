import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { calculatePlatformFee } from "@/server/payments";
import {
  generatePersistentInvoiceNumber,
  generatePersistentReceiptNumber,
} from "@/lib/invoice";

export interface InvoiceDTO {
  bookingId: string;
  invoiceNumber: string;
  issuedAt: string;
  paidAt: string | null;
  paymentStatus: "PAID" | "AWAITING_CONFIRMATION" | "PENDING" | "CANCELLED";
  viewMode: "OWNER" | "CAPSTER" | "ADMIN";
  isDirectPayroll: boolean;
  payoutMethod: string | null;
  payoutNote: string | null;
  proofMediaId: string | null;
  markedPaidAt: string | null;
  confirmedByCapsterAt: string | null;
  disputeReason: string | null;
  transactionStatus: string | null;
  employer: {
    shopName: string;
    address: string;
    city: string;
  };
  partner: {
    name: string;
    tier: string;
    kycStatus: string;
  };
  shift: {
    title: string;
    date: string;
    startAt: string;
    endAt: string;
  };
  agreedPayAmount: number;
  platformFee: number;
  tipAmount: number;
  ownerTotalAmount: number;
  capsterNetAmount: number;
  paymentMethod: string;
  gatewayReference: string | null;
}

/**
 * Mengambil data Invoice Resmi terproteksi RBAC & anti-IDOR:
 * - Hanya Owner pemilik shift terkait, Capster pemilik booking terkait, atau ADMIN.
 */
export async function getAuthorizedInvoiceData(
  bookingId: string,
  viewer: { id: string; role: Role; suspendedAt: Date | null } | null
): Promise<InvoiceDTO> {
  if (!viewer || viewer.suspendedAt) {
    throw new DomainError("UNAUTHORIZED", "Anda harus masuk untuk melihat invoice.");
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      paymentOrder: true,
      transaction: true,
      tip: true,
      capster: {
        select: {
          userId: true,
          tier: true,
          kycStatus: true,
          user: { select: { name: true } },
        },
      },
      shift: {
        include: {
          shop: {
            select: {
              userId: true,
              shopName: true,
              address: true,
              city: true,
            },
          },
        },
      },
    },
  });

  if (!booking) {
    throw new DomainError("NOT_FOUND", "Data invoice booking tidak ditemukan.");
  }

  const isOwner = booking.shift.shop.userId === viewer.id;
  const isCapster = booking.capster.userId === viewer.id;
  const isAdmin = viewer.role === "ADMIN";

  if (!isOwner && !isCapster && !isAdmin) {
    throw new DomainError("FORBIDDEN", "Anda tidak memiliki izin mengakses invoice ini.");
  }

  const viewMode: "OWNER" | "CAPSTER" | "ADMIN" = isAdmin
    ? "ADMIN"
    : isOwner
    ? "OWNER"
    : "CAPSTER";

  const agreedPayAmount =
    booking.paymentOrder?.shiftAmount ??
    booking.agreedPayAmount ??
    booking.shift.payAmount;

  const platformFee = booking.paymentOrder
    ? booking.paymentOrder.platformFee
    : calculatePlatformFee(agreedPayAmount);

  const tipAmount =
    booking.tip &&
    (booking.tip.status === "PAID" || booking.tip.status === "DISBURSED")
      ? booking.tip.amount
      : 0;

  let paymentStatus: "PAID" | "AWAITING_CONFIRMATION" | "PENDING" | "CANCELLED" = "PENDING";
  if (
    booking.status === "CANCELLED" ||
    booking.status === "REJECTED" ||
    booking.paymentOrder?.status === "REFUNDED" ||
    booking.paymentOrder?.status === "EXPIRED"
  ) {
    paymentStatus = "CANCELLED";
  } else if (
    booking.paymentOrder?.status === "PAID" ||
    booking.transaction?.status === "COMPLETED" ||
    booking.transaction?.status === "ESCROWED"
  ) {
    paymentStatus = "PAID";
  } else if (booking.transaction?.status === "AWAITING_CONFIRMATION") {
    paymentStatus = "AWAITING_CONFIRMATION";
  }

  const isDirectPayroll = !booking.paymentOrder;

  const issuedDate =
    booking.paymentOrder?.paidAt ??
    booking.transaction?.paidAt ??
    booking.transaction?.markedPaidAt ??
    booking.completedAt ??
    booking.createdAt;

  const invoiceNumber =
    booking.paymentOrder?.invoiceNumber ??
    booking.transaction?.receiptNumber ??
    (booking.paymentOrder
      ? generatePersistentInvoiceNumber(booking.id, issuedDate)
      : booking.transaction
      ? generatePersistentReceiptNumber(booking.transaction.id, issuedDate)
      : generatePersistentInvoiceNumber(booking.id, issuedDate));

  const paymentMethod = booking.paymentOrder?.channel
    ? booking.paymentOrder.channel
    : booking.transaction?.payoutMethod === "TRANSFER"
    ? "Transfer Bank / E-Wallet"
    : booking.transaction?.payoutMethod === "CASH"
    ? "Tunai di Gerai"
    : "Payroll Langsung";
  const gatewayReference = booking.paymentOrder?.externalId ?? null;

  return {
    bookingId: booking.id,
    invoiceNumber,
    issuedAt: issuedDate.toISOString(),
    paidAt:
      booking.paymentOrder?.paidAt?.toISOString() ??
      booking.transaction?.paidAt?.toISOString() ??
      null,
    paymentStatus,
    viewMode,
    isDirectPayroll,
    payoutMethod: booking.transaction?.payoutMethod ?? null,
    payoutNote: booking.transaction?.payoutNote ?? null,
    proofMediaId: booking.transaction?.proofMediaId ?? null,
    markedPaidAt: booking.transaction?.markedPaidAt?.toISOString() ?? null,
    confirmedByCapsterAt: booking.transaction?.confirmedByCapsterAt?.toISOString() ?? null,
    disputeReason: booking.transaction?.disputeReason ?? null,
    transactionStatus: booking.transaction?.status ?? null,
    employer: {
      shopName: booking.shift.shop.shopName,
      address: booking.shift.shop.address,
      city: booking.shift.shop.city,
    },
    partner: {
      name: booking.capster.user.name,
      tier: booking.capster.tier,
      kycStatus: booking.capster.kycStatus,
    },
    shift: {
      title: booking.shift.title,
      date: booking.shift.date.toISOString(),
      startAt: booking.shift.startAt.toISOString(),
      endAt: booking.shift.endAt.toISOString(),
    },
    agreedPayAmount,
    platformFee: booking.paymentOrder ? platformFee : 0,
    tipAmount,
    ownerTotalAmount:
      agreedPayAmount + (booking.paymentOrder ? platformFee : 0) + tipAmount,
    capsterNetAmount: agreedPayAmount + tipAmount,
    paymentMethod,
    gatewayReference,
  };
}
