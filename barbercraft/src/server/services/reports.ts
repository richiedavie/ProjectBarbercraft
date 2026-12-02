import { prisma } from "@/lib/prisma";
import type { Prisma, ReportType, ReportStatus } from "@prisma/client";
import { DomainError } from "../errors";
import { recordAuditLog } from "./audit";
import { createNotification } from "./notifications";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export interface CreateReportParams {
  reporterUserId: string;
  type: ReportType;
  message: string;
  bookingId?: string;
  transactionId?: string;
  reviewId?: string;
}

/**
 * Membuat Laporan / Sengketa baru:
 * - Kunci baris pelapor (SELECT id FROM "User" WHERE id = $1 FOR UPDATE) untuk mencegah race condition batas 5 laporan OPEN
 * - Hitung jumlah laporan OPEN milik reporterUserId (maksimal 5)
 * - Validasi panjang message (10 - 500 karakter)
 * - Validasi referensi sesuai ReportType:
 *   - PAYMENT_NOT_RECEIVED: transactionId wajib, transaksi type EARNING status PENDING, milik reporter (capster), dan booking.completedAt > 3 hari lalu
 *   - NO_SHOW_DISPUTE: bookingId wajib, booking status NO_SHOW, milik capster reporter, dan booking.noShowAt <= 14 hari lalu
 *   - REVIEW_ABUSE: reviewId wajib, revieweeId harus reporterUserId (hanya pihak yang diulas yang boleh lapor)
 *   - OTHER: tidak wajib referensi tertentu
 * - Idempotensi / Partial Unique Index: Tangkap P2002 jika sudah ada laporan OPEN untuk referensi tersebut.
 */
export async function createReport(
  params: CreateReportParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { reporterUserId, type } = params;
    // Laporan OTHER tidak boleh menempel ke entitas apa pun (referensi hanya untuk tipe yang divalidasi)
    const bookingId = type === "NO_SHOW_DISPUTE" ? params.bookingId : undefined;
    const transactionId = type === "PAYMENT_NOT_RECEIVED" ? params.transactionId : undefined;
    const reviewId = type === "REVIEW_ABUSE" ? params.reviewId : undefined;
    const message = params.message?.trim() || "";

    if (message.length < 10 || message.length > 500) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Pesan laporan harus terdiri dari 10 hingga 500 karakter."
      );
    }

    // 1. Kunci baris user pelapor untuk mencegah balapan kuota 5 laporan
    const lockedUser = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${reporterUserId} FOR UPDATE
    `;
    if (!lockedUser || lockedUser.length === 0) {
      throw new DomainError("NOT_FOUND", "Pengguna pelapor tidak ditemukan.");
    }

    // 2. Hitung jumlah laporan OPEN
    const openReportsCount = await client.report.count({
      where: {
        reporterId: reporterUserId,
        status: "OPEN",
      },
    });

    if (openReportsCount >= 5) {
      throw new DomainError(
        "INVALID_STATUS",
        "Anda telah mencapai batas maksimal 5 laporan terbuka. Harap tunggu hingga laporan Anda sebelumnya ditindaklanjuti."
      );
    }

    // 3. Validasi berdasarkan tipe laporan
    if (type === "PAYMENT_NOT_RECEIVED") {
      if (!transactionId) {
        throw new DomainError("VALIDATION_ERROR", "Transaksi wajib disertakan untuk laporan pembayaran belum diterima.");
      }
      const trx = await client.transaction.findUnique({
        where: { id: transactionId },
        include: {
          booking: {
            select: {
              completedAt: true,
              shift: { select: { title: true } },
            },
          },
        },
      });

      if (!trx || trx.userId !== reporterUserId || trx.type !== "EARNING") {
        throw new DomainError("NOT_FOUND", "Data transaksi pendapatan tidak ditemukan.");
      }

      if (trx.status !== "PENDING") {
        throw new DomainError("INVALID_STATUS", "Hanya pendapatan berstatus menunggu pembayaran yang dapat dilaporkan.");
      }

      const completedAt = trx.booking?.completedAt;
      if (!completedAt) {
        throw new DomainError("INVALID_STATUS", "Shift belum diselesaikan.");
      }

      const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
      if (Date.now() - completedAt.getTime() < threeDaysMs) {
        throw new DomainError(
          "INVALID_STATUS",
          "Laporan pembayaran belum diterima hanya dapat diajukan setelah 3 hari sejak shift diselesaikan."
        );
      }
    } else if (type === "NO_SHOW_DISPUTE") {
      if (!bookingId) {
        throw new DomainError("VALIDATION_ERROR", "Booking wajib disertakan untuk sanggahan ketidakhadiran.");
      }
      const booking = await client.booking.findUnique({
        where: { id: bookingId },
        include: {
          capster: { select: { userId: true } },
        },
      });

      if (!booking || booking.capster.userId !== reporterUserId) {
        throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
      }

      if (booking.status !== "NO_SHOW") {
        throw new DomainError("INVALID_STATUS", "Hanya booking dengan status Tidak Hadir yang dapat disanggah.");
      }

      if (!booking.noShowAt) {
        throw new DomainError("INVALID_STATUS", "Waktu pencatatan ketidakhadiran tidak valid.");
      }

      const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
      if (Date.now() - booking.noShowAt.getTime() > fourteenDaysMs) {
        throw new DomainError(
          "INVALID_STATUS",
          "Batas waktu sanggahan ketidakhadiran (14 hari sejak ditandai tidak hadir) telah berakhir."
        );
      }
    } else if (type === "REVIEW_ABUSE") {
      if (!reviewId) {
        throw new DomainError("VALIDATION_ERROR", "Ulasan wajib disertakan untuk laporan penyalahgunaan ulasan.");
      }
      const review = await client.review.findUnique({
        where: { id: reviewId },
      });

      if (!review) {
        throw new DomainError("NOT_FOUND", "Ulasan tidak ditemukan.");
      }

      if (review.revieweeId !== reporterUserId) {
        throw new DomainError("FORBIDDEN", "Anda hanya dapat melaporkan ulasan yang ditujukan kepada Anda.");
      }
    }

    try {
      const report = await client.report.create({
        data: {
          reporterId: reporterUserId,
          type,
          message,
          bookingId: bookingId || null,
          transactionId: transactionId || null,
          reviewId: reviewId || null,
          status: "OPEN",
        },
      });

      return report;
    } catch (err: unknown) {
      if (
        err &&
        typeof err === "object" &&
        "code" in err &&
        err.code === "P2002"
      ) {
        throw new DomainError(
          "INVALID_STATUS",
          "Laporan terbuka untuk item ini sudah pernah Anda kirimkan. Harap tunggu respons admin."
        );
      }
      throw err;
    }
  };

  if (tx) {
    return await execute(tx);
  } else {
    const report = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [params.reporterUserId],
      roles: ["ADMIN"],
      bookingId: report.bookingId ?? undefined,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      roles: ["ADMIN"],
      bookingId: report.bookingId ?? undefined,
    });
    return report;
  }
}

export interface ResolveReportParams {
  reportId: string;
  adminUserId: string;
  action: "RESOLVED" | "REJECTED";
  resolutionNote: string;
}

/**
 * Menolak atau menyelesaikan laporan umum:
 */
export async function updateReportStatus(
  params: ResolveReportParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { reportId, adminUserId, action, resolutionNote } = params;
    const note = resolutionNote?.trim() || "";

    if (note.length < 5 || note.length > 500) {
      throw new DomainError("VALIDATION_ERROR", "Catatan resolusi harus terdiri dari 5 hingga 500 karakter.");
    }

    const report = await client.report.findUnique({
      where: { id: reportId },
      include: {
        booking: {
          include: {
            shift: { select: { id: true, title: true } },
          },
        },
        transaction: {
          include: {
            booking: {
              include: {
                shift: { select: { id: true, title: true } },
              },
            },
          },
        },
        review: {
          include: {
            booking: {
              include: {
                shift: { select: { id: true, title: true } },
              },
            },
          },
        },
      },
    });

    if (!report) {
      throw new DomainError("NOT_FOUND", "Laporan tidak ditemukan.");
    }

    if (report.status !== "OPEN") {
      throw new DomainError("INVALID_STATUS", "Hanya laporan berstatus OPEN yang dapat ditindaklanjuti.");
    }

    const nextStatus: ReportStatus = action === "RESOLVED" ? "RESOLVED" : "REJECTED";
    const auditAction = action === "RESOLVED" ? "REPORT_RESOLVED" : "REPORT_REJECTED";

    const updated = await client.report.update({
      where: { id: reportId },
      data: {
        status: nextStatus,
        resolvedById: adminUserId,
        resolvedAt: new Date(),
        resolutionNote: note,
      },
    });

    // Catat AuditLog
    await recordAuditLog(
      {
        actorId: adminUserId,
        action: auditAction,
        entityType: "REPORT",
        entityId: report.id,
        metadata: {
          reportType: report.type,
          previousStatus: "OPEN",
          newStatus: nextStatus,
          resolutionNote: note,
        },
      },
      client
    );

    // Kirim notifikasi ke pelapor
    const shift = report.booking?.shift || report.transaction?.booking?.shift || report.review?.booking?.shift;
    if (shift) {
      await createNotification(client, {
        userId: report.reporterId,
        type: "REPORT_RESOLVED",
        data: {
          shiftTitle: shift.title,
          shiftId: shift.id,
          reportId: report.id,
          resolutionNote: note,
        },
      });
    }

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const updated = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [updated.reporterId],
      roles: ["ADMIN"],
      bookingId: updated.bookingId ?? undefined,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds: [updated.reporterId],
      roles: ["ADMIN"],
      bookingId: updated.bookingId ?? undefined,
    });
    return updated;
  }
}
