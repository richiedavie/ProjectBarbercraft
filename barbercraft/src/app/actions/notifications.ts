"use server";

import { runAction } from "@/server/action-helper";
import { getCurrentUser } from "@/lib/auth";
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "@/server/services/notifications";
import type { ActionResult } from "@/server/types";
import { NotificationDataSchema } from "@/lib/validations/notification";
import { renderNotificationContent } from "@/lib/notifications";
import { formatRelativeTimeId } from "@/lib/notifications";
import type { NotificationType } from "@prisma/client";

export interface FormattedNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  readAt: string | null;
  createdAt: string;
  relativeTime: string;
}

/**
 * Mengambil daftar notifikasi terbaru milik pengguna yang sedang login (maksimal 30 item):
 * - Memvalidasi schema payload data dengan Zod
 * - Jika data rusak/tidak valid, baris tersebut dilewati (skip) agar tidak membuat crash UI
 */
export async function getNotificationsAction(): Promise<
  ActionResult<FormattedNotification[]>
> {
  return runAction(async () => {
    const user = await getCurrentUser();
    if (!user) {
      return [];
    }

    const rawNotifications = await getUserNotifications(user.id, 30);
    const formatted: FormattedNotification[] = [];

    for (const notif of rawNotifications) {
      // Validasi data payload
      const parseResult = NotificationDataSchema.safeParse(notif.data);
      if (!parseResult.success) {
        // Lewati notifikasi dengan data tidak valid
        continue;
      }

      const role = user.role === "OWNER" || user.role === "CAPSTER" ? user.role : undefined;
      const content = renderNotificationContent(notif.type, parseResult.data, role);

      formatted.push({
        id: notif.id,
        type: notif.type,
        title: content.title,
        message: content.message,
        link: content.link,
        readAt: notif.readAt ? notif.readAt.toISOString() : null,
        createdAt: notif.createdAt.toISOString(),
        relativeTime: formatRelativeTimeId(notif.createdAt),
      });
    }

    return formatted;
  });
}

/**
 * Menandai satu notifikasi telah dibaca:
 */
export async function markAsReadAction(notificationId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await getCurrentUser();
    if (!user) return;

    await markNotificationAsRead(user.id, notificationId);
  });
}

/**
 * Menandai seluruh notifikasi milik user menjadi telah dibaca:
 */
export async function markAllAsReadAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await getCurrentUser();
    if (!user) return;

    await markAllNotificationsAsRead(user.id);
  });
}
