import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { recordAuditLog } from "./audit";
import { createNotification } from "./notifications";
import { recordEarning } from "./wallet";
import { syncShiftStatus } from "./shifts";
import { recalculateCapsterReliability } from "./reliability";
import { assertBookingTransition } from "../lifecycle";
import { auth } from "@/lib/auth/better-auth";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";
import {
  createBranchOwnerSchema,
  normalizeWhatsApp,
  type CreateBranchOwnerInput,
} from "@/lib/validations/profile";

export type PrismaTransaction = Prisma.TransactionClient;

export interface ReverseNoShowParams {
  reportId: string;
  adminUserId: string;
  resolutionNote: string;
}

/**
 * Pembalikan NO_SHOW menjadi COMPLETED oleh Admin:
 * - Urutan lock: SELECT ... FOR UPDATE pada Shift dulu, lalu Booking.
 * - Harus melewati report NO_SHOW_DISPUTE berstatus OPEN.
 * - Sanggahan diajukan maksimal 14 hari sejak noShowAt.
 * - Dalam SATU transaksi:
 *   1. Kunci Shift
 *   2. Kunci Booking
 *   3. Update Booking -> status: COMPLETED, completedAt: now()
 *   4. syncShiftStatus
 *   5. recordEarning (idempotent, amount snapshot shift.payAmount, status PENDING)
 *   6. Update Report -> status: RESOLVED, resolutionNote, resolvedById, resolvedAt
 *   7. recordAuditLog -> NO_SHOW_REVERSED
 *   8. createNotification ke capster dan owner
 */
export async function reverseNoShowToCompleted(
  params: ReverseNoShowParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    capsterUserId: string;
    ownerUserId: string;
    bookingId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { reportId, adminUserId, resolutionNote } = params;
    const note = resolutionNote?.trim() || "";

    if (note.length < 5 || note.length > 500) {
      throw new DomainError("VALIDATION_ERROR", "Catatan resolusi harus terdiri dari 5 hingga 500 karakter.");
    }

    const report = await client.report.findUnique({
      where: { id: reportId },
    });

    if (!report || report.type !== "NO_SHOW_DISPUTE" || !report.bookingId) {
      throw new DomainError("NOT_FOUND", "Laporan sanggahan ketidakhadiran tidak ditemukan.");
    }

    if (report.status !== "OPEN") {
      throw new DomainError("INVALID_STATUS", "Hanya laporan berstatus OPEN yang dapat diselesaikan.");
    }

    // Ambil info shiftId dari booking terlebih dahulu untuk penentuan kunci baris
    const rawBooking = await client.booking.findUnique({
      where: { id: report.bookingId },
      select: { shiftId: true, noShowAt: true, status: true },
    });

    if (!rawBooking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    if (rawBooking.status !== "NO_SHOW") {
      throw new DomainError("INVALID_STATUS", "Status booking saat ini bukan NO_SHOW.");
    }

    if (!rawBooking.noShowAt) {
      throw new DomainError("INVALID_STATUS", "Waktu pencatatan ketidakhadiran tidak valid.");
    }

    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    if (Date.now() - rawBooking.noShowAt.getTime() > fourteenDaysMs) {
      throw new DomainError("INVALID_STATUS", "Sanggahan telah melewati batas 14 hari sejak ketidakhadiran dicatat.");
    }

    // 1. KUNCI SHIFT TERLEBIH DAHULU (Strict lock order: Shift -> Booking)
    const lockedShift = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${rawBooking.shiftId} FOR UPDATE
    `;
    if (!lockedShift || lockedShift.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    // 2. KUNCI BOOKING KEDUA
    const lockedBooking = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking" WHERE id = ${report.bookingId} FOR UPDATE
    `;
    if (!lockedBooking || lockedBooking.length === 0) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    // 3. KUNCI REPORT KETIGA dan periksa ulang status setelah semua kunci didapat.
    // Mencegah dua admin memproses laporan yang sama secara bersamaan.
    const lockedReport = await client.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status::text AS status FROM "Report" WHERE id = ${report.id} FOR UPDATE
    `;
    if (!lockedReport.length || lockedReport[0].status !== "OPEN") {
      throw new DomainError("ALREADY_PROCESSED", "Laporan ini sudah diproses oleh admin lain.");
    }

    const booking = await client.booking.findUnique({
      where: { id: report.bookingId },
      include: {
        capster: {
          select: {
            id: true,
            userId: true,
          },
        },
        shift: {
          include: {
            shop: {
              select: {
                userId: true,
                shopName: true,
              },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    assertBookingTransition(booking.status, "COMPLETED");

    const now = new Date();
    const shouldSetAdminOverride = booking.checkedInAt === null;

    // 3. Update status Booking ke COMPLETED (set ADMIN_OVERRIDE jika belum memiliki checkedInAt)
    const updatedBooking = await client.booking.update({
      where: { id: booking.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        ...(shouldSetAdminOverride
          ? {
              checkedInAt: now,
              checkInMethod: "ADMIN_OVERRIDE",
            }
          : {}),
      },
    });

    // 4. Sinkronkan status shift & hitung ulang skor keandalan capster
    await syncShiftStatus(client, booking.shiftId);
    await recalculateCapsterReliability(booking.capsterId, client);

    // 5. Catat earning untuk capster (idempotent)
    await recordEarning(client, {
      bookingId: booking.id,
      shiftId: booking.shiftId,
      capsterUserId: booking.capster.userId,
      payAmount: booking.agreedPayAmount ?? booking.shift.payAmount,
    });

    // 6. Update Report ke RESOLVED
    const updatedReport = await client.report.update({
      where: { id: report.id },
      data: {
        status: "RESOLVED",
        resolvedById: adminUserId,
        resolvedAt: now,
        resolutionNote: note,
      },
    });

    // 7. Catat AuditLog
    await recordAuditLog(
      {
        actorId: adminUserId,
        action: "NO_SHOW_REVERSED",
        entityType: "BOOKING",
        entityId: booking.id,
        metadata: {
          reportId: report.id,
          shiftId: booking.shiftId,
          capsterUserId: booking.capster.userId,
          ownerUserId: booking.shift.shop.userId,
          resolutionNote: note,
        },
      },
      client
    );

    // 8. Kirim notifikasi ke Capster dan Owner
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "NO_SHOW_REVERSED",
      data: {
        shiftTitle: booking.shift.title,
        shiftId: booking.shift.id,
        bookingId: booking.id,
        reportId: report.id,
      },
    });

    await createNotification(client, {
      userId: booking.shift.shop.userId,
      type: "REPORT_RESOLVED",
      data: {
        shiftTitle: booking.shift.title,
        shiftId: booking.shift.id,
        bookingId: booking.id,
        reportId: report.id,
        resolutionNote: `Ketidakhadiran pada shift ${booking.shift.title} telah diubah menjadi Selesai oleh admin berdasarkan sanggahan capster. Catatan: ${note}`,
      },
    });

    realtimeContext = {
      capsterUserId: booking.capster.userId,
      ownerUserId: booking.shift.shop.userId,
      bookingId: booking.id,
      shiftId: booking.shift.id,
    };

    return { booking: updatedBooking, report: updatedReport };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      capsterUserId: string;
      ownerUserId: string;
      bookingId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.capsterUserId, ctx.ownerUserId];
      emitRealtimeEvent({
        topic: "REPORT_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "PAYOUT_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export interface SuspendUserParams {
  adminUserId: string;
  targetUserId: string;
  reason: string;
}

/**
 * Menangguhkan akun pengguna (Owner atau Capster):
 * - Admin tidak boleh menangguhkan dirinya sendiri atau sesama admin.
 * - Alasan penangguhan 5 - 200 karakter.
 * - Dalam SATU transaksi:
 *   1. Kunci baris user target (SELECT ... FOR UPDATE)
 *   2. Update user: suspendedAt = now(), suspendedReason = reason
 *   3. Jika Capster: batalkan semua booking masa depan (startAt > now) berstatus PENDING atau ACCEPTED
 *      (cancelledBy: SYSTEM, cancelReason: "Akun ditangguhkan") dengan notifikasi.
 *   4. Jika Owner: batalkan semua shift masa depan (startAt > now) berstatus OPEN atau BOOKED
 *      (cancelledBy: SYSTEM, cancelReason: "Akun ditangguhkan") dengan menolak/membatalkan booking pelamar dan notifikasi.
 *   5. Catat AuditLog USER_SUSPENDED
 */
export async function suspendUser(
  params: SuspendUserParams,
  tx?: PrismaTransaction
) {
  const affectedUserIds = new Set<string>();

  const execute = async (client: PrismaTransaction) => {
    const { adminUserId, targetUserId, reason } = params;
    const trimmedReason = reason?.trim() || "";

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      throw new DomainError("VALIDATION_ERROR", "Alasan penangguhan harus antara 5 hingga 200 karakter.");
    }

    if (adminUserId === targetUserId) {
      throw new DomainError("FORBIDDEN", "Anda tidak dapat menangguhkan akun Anda sendiri.");
    }

    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${targetUserId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Pengguna tidak ditemukan.");
    }

    const targetUser = await client.user.findUnique({
      where: { id: targetUserId },
      include: {
        capsterProfile: true,
        barberProfile: true,
      },
    });

    if (!targetUser) {
      throw new DomainError("NOT_FOUND", "Pengguna tidak ditemukan.");
    }

    if (targetUser.role === "ADMIN") {
      throw new DomainError("FORBIDDEN", "Akun administrator tidak dapat ditangguhkan.");
    }

    if (targetUser.suspendedAt) {
      throw new DomainError("INVALID_STATUS", "Akun pengguna ini sudah dalam status ditangguhkan.");
    }

    const now = new Date();

    // 1. Update status suspend user
    const updatedUser = await client.user.update({
      where: { id: targetUserId },
      data: {
        suspendedAt: now,
        suspendedReason: trimmedReason,
      },
    });

    // 1b. Cabut semua sesi aktif & langganan Web Push agar pengguna langsung keluar
    await client.session.deleteMany({ where: { userId: targetUserId } });
    await client.pushSubscription.deleteMany({ where: { userId: targetUserId } });

    // 2. Batalkan masa depan jika Capster
    if (targetUser.role === "CAPSTER" && targetUser.capsterProfile) {
      const futureBookings = await client.booking.findMany({
        where: {
          capsterId: targetUser.capsterProfile.id,
          status: { in: ["PENDING", "ACCEPTED"] },
          shift: {
            startAt: { gt: now },
          },
        },
        include: {
          shift: {
            include: {
              shop: { select: { userId: true } },
            },
          },
        },
      });

      for (const b of futureBookings) {
        await client.booking.update({
          where: { id: b.id },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancelledBy: "SYSTEM",
            cancelReason: "Akun ditangguhkan",
          },
        });

        // Sinkronkan shift jika sebelumnya ACCEPTED
        if (b.status === "ACCEPTED") {
          await syncShiftStatus(client, b.shiftId);
        }

        // Notifikasi ke owner
        affectedUserIds.add(b.shift.shop.userId);
        await createNotification(client, {
          userId: b.shift.shop.userId,
          type: "BOOKING_CANCELLED",
          data: {
            shiftTitle: b.shift.title,
            shiftId: b.shift.id,
            actorName: "Sistem",
            reason: "Akun capster ditangguhkan",
          },
        });
      }
    }

    // 3. Batalkan masa depan jika Owner
    if (targetUser.role === "OWNER" && targetUser.barberProfile) {
      const futureShifts = await client.shift.findMany({
        where: {
          shopId: targetUser.barberProfile.id,
          status: { in: ["OPEN", "BOOKED"] },
          startAt: { gt: now },
        },
        include: {
          bookings: {
            where: { status: { in: ["PENDING", "ACCEPTED"] } },
            include: {
              capster: { select: { userId: true } },
            },
          },
        },
      });

      for (const s of futureShifts) {
        await client.shift.update({
          where: { id: s.id },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancelledBy: "SYSTEM",
            cancelReason: "Akun ditangguhkan",
          },
        });

        for (const b of s.bookings) {
          await client.booking.update({
            where: { id: b.id },
            data: {
              status: b.status === "PENDING" ? "REJECTED" : "CANCELLED",
              cancelledAt: b.status === "ACCEPTED" ? now : null,
              cancelledBy: b.status === "ACCEPTED" ? "SYSTEM" : null,
              cancelReason: b.status === "ACCEPTED" ? "Akun pemilik ditangguhkan" : null,
            },
          });

          // Notifikasi ke capster
          affectedUserIds.add(b.capster.userId);
          await createNotification(client, {
            userId: b.capster.userId,
            type: "SHIFT_CANCELLED",
            data: {
              shiftTitle: s.title,
              shiftId: s.id,
              reason: "Akun pemilik ditangguhkan",
            },
          });
        }
      }
    }

    // 4. Catat AuditLog
    await recordAuditLog(
      {
        actorId: adminUserId,
        action: "USER_SUSPENDED",
        entityType: "USER",
        entityId: targetUserId,
        metadata: {
          targetUserEmail: targetUser.email,
          targetUserRole: targetUser.role,
          reason: trimmedReason,
        },
      },
      client
    );

    return updatedUser;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const affected = Array.from(affectedUserIds);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [params.targetUserId, ...affected],
      roles: ["ADMIN"],
    });
    if (affected.length > 0) {
      emitRealtimeEvent({
        topic: "SHIFT_UPDATED",
        roles: ["CAPSTER", "OWNER", "ADMIN"],
      });
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds: affected,
        roles: ["ADMIN"],
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds: affected,
        roles: ["ADMIN"],
      });
    }
    return result;
  }
}

export interface UnsuspendUserParams {
  adminUserId: string;
  targetUserId: string;
}

/**
 * Mengaktifkan kembali akun pengguna yang ditangguhkan:
 */
export async function unsuspendUser(
  params: UnsuspendUserParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { adminUserId, targetUserId } = params;

    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${targetUserId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Pengguna tidak ditemukan.");
    }

    const targetUser = await client.user.findUnique({
      where: { id: targetUserId },
    });

    if (!targetUser) {
      throw new DomainError("NOT_FOUND", "Pengguna tidak ditemukan.");
    }

    if (!targetUser.suspendedAt) {
      throw new DomainError("INVALID_STATUS", "Akun pengguna tidak sedang ditangguhkan.");
    }

    const updatedUser = await client.user.update({
      where: { id: targetUserId },
      data: {
        suspendedAt: null,
        suspendedReason: null,
      },
    });

    await recordAuditLog(
      {
        actorId: adminUserId,
        action: "USER_UNSUSPENDED",
        entityType: "USER",
        entityId: targetUserId,
        metadata: {
          targetUserEmail: targetUser.email,
        },
      },
      client
    );

    return updatedUser;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [params.targetUserId],
      roles: ["ADMIN"],
    });
    return result;
  }
}

export interface HideReviewParams {
  adminUserId: string;
  reviewId: string;
  reason: string;
}

/**
 * Menyembunyikan ulasan (Moderasi ulasan tidak pantas):
 * Ulasan dikeluarkan dari rata-rata rating dan tampilan publik, tapi tidak pernah dihapus.
 */
export async function hideReview(
  params: HideReviewParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { adminUserId, reviewId, reason } = params;
    const trimmedReason = reason?.trim() || "";

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      throw new DomainError("VALIDATION_ERROR", "Alasan penyembunyian ulasan harus antara 5 hingga 200 karakter.");
    }

    const review = await client.review.findUnique({
      where: { id: reviewId },
      include: {
        booking: {
          include: {
            shift: { select: { id: true, title: true } },
          },
        },
      },
    });

    if (!review) {
      throw new DomainError("NOT_FOUND", "Ulasan tidak ditemukan.");
    }

    if (review.hiddenAt) {
      throw new DomainError("INVALID_STATUS", "Ulasan ini sudah disembunyikan sebelumnya.");
    }

    const now = new Date();

    const updated = await client.review.update({
      where: { id: reviewId },
      data: {
        hiddenAt: now,
        hiddenById: adminUserId,
        hiddenReason: trimmedReason,
      },
    });

    await recordAuditLog(
      {
        actorId: adminUserId,
        action: "REVIEW_HIDDEN",
        entityType: "REVIEW",
        entityId: reviewId,
        metadata: {
          reviewerId: review.reviewerId,
          revieweeId: review.revieweeId,
          rating: review.rating,
          hiddenReason: trimmedReason,
        },
      },
      client
    );

    // Kirim notifikasi ke pembuat ulasan
    await createNotification(client, {
      userId: review.reviewerId,
      type: "REVIEW_HIDDEN",
      data: {
        shiftTitle: review.booking.shift.title,
        shiftId: review.booking.shift.id,
        reason: trimmedReason,
      },
    });

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [result.reviewerId, result.revieweeId],
      roles: ["ADMIN"],
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds: [result.reviewerId, result.revieweeId],
      roles: ["ADMIN"],
    });
    return result;
  }
}

export interface UnhideReviewParams {
  adminUserId: string;
  reviewId: string;
}

/**
 * Memunculkan kembali ulasan yang sebelumnya disembunyikan:
 */
export async function unhideReview(
  params: UnhideReviewParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { adminUserId, reviewId } = params;

    const review = await client.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      throw new DomainError("NOT_FOUND", "Ulasan tidak ditemukan.");
    }

    if (!review.hiddenAt) {
      throw new DomainError("INVALID_STATUS", "Ulasan ini tidak sedang disembunyikan.");
    }

    const updated = await client.review.update({
      where: { id: reviewId },
      data: {
        hiddenAt: null,
        hiddenById: null,
        hiddenReason: null,
      },
    });

    await recordAuditLog(
      {
        actorId: adminUserId,
        action: "REVIEW_UNHIDDEN",
        entityType: "REVIEW",
        entityId: reviewId,
        metadata: {
          reviewerId: review.reviewerId,
          revieweeId: review.revieweeId,
        },
      },
      client
    );

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds: [result.reviewerId, result.revieweeId],
      roles: ["ADMIN"],
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds: [result.reviewerId, result.revieweeId],
      roles: ["ADMIN"],
    });
    return result;
  }
}

export interface CreateBranchOwnerByAdminParams extends CreateBranchOwnerInput {
  adminUserId: string;
}

/**
 * Admin Action Service: Membuat akun Pengelola / Cabang Raapid Barbershop (role OWNER + BarberProfile)
 * tanpa menyentuh session Better Auth milik Admin yang sedang login.
 */
export async function createBranchOwnerByAdmin(params: CreateBranchOwnerByAdminParams) {
  const parsed = createBranchOwnerSchema.safeParse({
    managerName: params.managerName,
    shopName: params.shopName,
    email: params.email,
    password: params.password,
    whatsapp: params.whatsapp,
    city: params.city,
    address: params.address,
    chairCount: params.chairCount,
  });

  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Data pengelola cabang belum valid."
    );
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  const normalizedWA = normalizeWhatsApp(data.whatsapp);

  const adminUser = await prisma.user.findUnique({
    where: { id: params.adminUserId },
    select: { id: true, role: true, suspendedAt: true },
  });
  if (!adminUser || adminUser.role !== "ADMIN" || adminUser.suspendedAt) {
    throw new DomainError("FORBIDDEN", "Hanya Admin aktif yang berhak membuat akun pengelola cabang.");
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw new DomainError("ALREADY_PROCESSED", "Email ini sudah terdaftar di sistem.");
  }

  let authUser: { id: string; email: string; name: string };
  try {
    const res = await auth.api.signUpEmail({
      body: {
        email,
        name: data.managerName,
        password: data.password,
      },
    });
    authUser = res.user;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("exist")) {
      throw new DomainError("ALREADY_PROCESSED", "Email ini sudah terdaftar di sistem.");
    }
    throw new DomainError("UNKNOWN", "Gagal membuat akun kredensial pengelola cabang.");
  }

  try {
    const branch = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: authUser.id },
        data: {
          role: "OWNER",
          name: data.managerName,
          phone: normalizedWA,
        },
      });

      const createdBranch = await tx.barberProfile.create({
        data: {
          userId: authUser.id,
          shopName: data.shopName,
          address: data.address,
          city: data.city,
          whatsapp: normalizedWA,
          chairCount: data.chairCount,
        },
      });

      await recordAuditLog(
        {
          actorId: params.adminUserId,
          action: "BRANCH_OWNER_CREATED",
          entityType: "USER",
          entityId: authUser.id,
          metadata: {
            branchId: createdBranch.id,
            shopName: data.shopName,
            city: data.city,
            chairCount: data.chairCount,
          },
        },
        tx
      );

      return createdBranch;
    });

    return {
      userId: authUser.id,
      email,
      branchId: branch.id,
      shopName: branch.shopName,
    };
  } catch (profileError) {
    try {
      await prisma.user.delete({ where: { id: authUser.id } });
    } catch (cleanupErr) {
      console.error("Gagal membersihkan orphan branch owner account:", cleanupErr);
    }
    throw profileError instanceof DomainError
      ? profileError
      : new DomainError("UNKNOWN", "Gagal menyelesaikan profil cabang Raapid Barbershop.");
  }
}
