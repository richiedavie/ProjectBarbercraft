import { prisma } from "@/lib/prisma";
import type { Prisma, NotificationType } from "@prisma/client";
import { NotificationDataSchema, type NotificationData } from "@/lib/validations/notification";
import { dispatchPushForNotification } from "./push";

export type PrismaTransaction = Prisma.TransactionClient;

export interface CreateNotificationParams {
  userId: string;
  type: NotificationType;
  data: NotificationData;
  createdAt?: Date;
}

/**
 * Membuat satu notifikasi di dalam transaksi:
 * - Memvalidasi schema payload data dengan Zod
 * - Tidak boleh memuat nomor telepon/WhatsApp
 * - Memicu dispatcher Web Push non-blocking (di luar mode unit test)
 */
export async function createNotification(
  tx: PrismaTransaction,
  params: CreateNotificationParams
) {
  const validatedData = NotificationDataSchema.parse(params.data);

  const created = await tx.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      data: validatedData,
      ...(params.createdAt ? { createdAt: params.createdAt } : {}),
    },
  });

  if (!process.env.VITEST) {
    queueMicrotask(() => {
      void dispatchPushForNotification({
        userId: params.userId,
        type: params.type,
        data: validatedData,
      });
    });
  }

  return created;
}

/**
 * Membuat banyak notifikasi secara batch di dalam transaksi (misal: saat shift dibatalkan / expired).
 */
export async function createManyNotifications(
  tx: PrismaTransaction,
  items: CreateNotificationParams[]
) {
  if (items.length === 0) return;

  const validItems = items.map((item) => ({
    userId: item.userId,
    type: item.type,
    data: NotificationDataSchema.parse(item.data),
  }));

  const result = await tx.notification.createMany({
    data: validItems,
  });

  if (!process.env.VITEST) {
    queueMicrotask(() => {
      for (const item of validItems) {
        void dispatchPushForNotification({
          userId: item.userId,
          type: item.type,
          data: item.data,
        });
      }
    });
  }

  return result;
}

/**
 * Menghitung jumlah notifikasi yang belum dibaca (readAt === null) untuk user tertentu.
 */
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  return await prisma.notification.count({
    where: {
      userId,
      readAt: null,
    },
  });
}

/**
 * Mengambil daftar notifikasi terbaru milik pengguna (maksimal limit, default 30).
 */
export async function getUserNotifications(userId: string, limit: number = 30) {
  const notifications = await prisma.notification.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
  });

  return notifications;
}

/**
 * Menandai satu notifikasi telah dibaca:
 * - Menggunakan updateMany dengan where { id, userId } agar tidak membocorkan keberadaan notifikasi orang lain
 */
export async function markNotificationAsRead(userId: string, notificationId: string) {
  return await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
      readAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });
}

/**
 * Menandai semua notifikasi belum dibaca milik pengguna menjadi sudah dibaca.
 */
export async function markAllNotificationsAsRead(userId: string) {
  return await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });
}

/**
 * Pembersihan otomatis notifikasi lama (> 90 hari):
 * - Membatasi jumlah penghapusan per eksekusi (limit)
 */
export async function cleanupOldNotifications(limit: number = 500) {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  // Ambil ID yang memenuhi kriteria untuk dihapus terbatas
  const oldNotifications = await prisma.notification.findMany({
    where: {
      createdAt: { lt: ninetyDaysAgo },
    },
    select: { id: true },
    take: limit,
  });

  if (oldNotifications.length === 0) {
    return { deletedCount: 0 };
  }

  const ids = oldNotifications.map((n) => n.id);
  const result = await prisma.notification.deleteMany({
    where: {
      id: { in: ids },
    },
  });

  return { deletedCount: result.count };
}
