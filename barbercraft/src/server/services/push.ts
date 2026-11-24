import * as webpushNs from "web-push";
import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { renderNotificationContent } from "@/lib/notifications";
import type { NotificationData } from "@/lib/validations/notification";
import {
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
  type PushSubscriptionInput,
} from "@/lib/validations/push";

const webpush =
  (webpushNs as unknown as { default?: typeof webpushNs }).default ?? webpushNs;

export const pushTransport = {
  setVapidDetails(subject: string, publicKey: string, privateKey: string) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
  },
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string
  ) {
    return webpush.sendNotification(subscription, payload);
  },
};

export type PrismaTransaction = Prisma.TransactionClient;

const PHONE_SANITIZE_REGEX = /(?:\+?62|08)\d{7,13}/g;

function sanitizePushText(text: string): string {
  return text.replace(PHONE_SANITIZE_REGEX, "[nomor disembunyikan]");
}

export function getVapidConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@barbercraft.id";

  if (!publicKey || !privateKey) {
    return null;
  }

  return { publicKey, privateKey, subject };
}

export function getVapidPublicKey(): string | null {
  return getVapidConfig()?.publicKey ?? null;
}

/**
 * Menyimpan atau memperbarui PushSubscription terikat userId.
 * Jika endpoint yang sama sebelumnya milik akun lain di perangkat yang sama,
 * otomatis di-rebind ke userId yang sedang login.
 */
export async function savePushSubscription(params: {
  userId: string;
  input: PushSubscriptionInput;
}) {
  const parsed = pushSubscriptionSchema.safeParse(params.input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Data langganan push tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  const { endpoint, keys, userAgent } = parsed.data;
  const now = new Date();

  return await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: {
      userId: params.userId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: userAgent || null,
      lastUsedAt: now,
    },
    update: {
      userId: params.userId,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent: userAgent || null,
      lastUsedAt: now,
    },
  });
}

/**
 * Menghapus PushSubscription berdasarkan endpoint, dibatasi ketat milik userId (anti-IDOR).
 */
export async function removePushSubscription(params: {
  userId: string;
  endpoint: string;
}) {
  const parsed = pushUnsubscribeSchema.safeParse({ endpoint: params.endpoint });
  if (!parsed.success) {
    throw new DomainError("VALIDATION_ERROR", "Endpoint push tidak valid.");
  }

  const res = await prisma.pushSubscription.deleteMany({
    where: {
      userId: params.userId,
      endpoint: parsed.data.endpoint,
    },
  });

  return { deletedCount: res.count };
}

/**
 * Menghapus seluruh PushSubscription milik seorang pengguna (dipakai saat logout / suspend).
 */
export async function removeAllUserPushSubscriptions(
  userId: string,
  client: PrismaTransaction = prisma
) {
  const res = await client.pushSubscription.deleteMany({
    where: { userId },
  });
  return { deletedCount: res.count };
}

export interface SendWebPushParams {
  userId: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/**
 * Mengirim Native Web Push (VAPID) ke seluruh perangkat aktif milik userId.
 * - Akun tersuspend dilewati dan seluruh langganannya dibersihkan.
 * - Token yang mengembalikan HTTP 404 atau 410 (Gone/Expired) otomatis dihapus dari DB.
 * - Tidak pernah membocorkan nomor telepon/WA di payload.
 */
export async function sendWebPushToUser(params: SendWebPushParams) {
  const vapid = getVapidConfig();
  if (!vapid) {
    return { sent: 0, removed: 0, skipped: true };
  }

  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: {
      id: true,
      suspendedAt: true,
      pushSubscriptions: {
        select: {
          id: true,
          endpoint: true,
          p256dh: true,
          auth: true,
        },
      },
    },
  });

  if (!user) {
    return { sent: 0, removed: 0, skipped: true };
  }

  if (user.suspendedAt !== null) {
    if (user.pushSubscriptions.length > 0) {
      await removeAllUserPushSubscriptions(user.id);
    }
    return { sent: 0, removed: user.pushSubscriptions.length, skipped: true };
  }

  if (user.pushSubscriptions.length === 0) {
    return { sent: 0, removed: 0, skipped: false };
  }

  pushTransport.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const payload = JSON.stringify({
    title: sanitizePushText(params.title),
    body: sanitizePushText(params.body),
    url: params.url.startsWith("/") ? params.url : "/",
    tag: params.tag || "barbercraft-notif",
    icon: "/icons/icon-192.png",
  });

  let sent = 0;
  let removed = 0;

  for (const sub of user.pushSubscriptions) {
    try {
      await pushTransport.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payload
      );

      sent++;
      await prisma.pushSubscription
        .update({
          where: { id: sub.id },
          data: { lastUsedAt: new Date() },
        })
        .catch(() => {
          // Abaikan jika subscription baru saja dihapus secara paralel
        });
    } catch (err: unknown) {
      const statusCode =
        err && typeof err === "object" && "statusCode" in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : null;

      if (statusCode === 404 || statusCode === 410) {
        await prisma.pushSubscription
          .delete({ where: { id: sub.id } })
          .catch(() => {});
        removed++;
      } else {
        console.error(`[WebPush] Gagal mengirim push ke subscription ${sub.id}:`, statusCode ?? "unknown");
      }
    }
  }

  return { sent, removed, skipped: false };
}

/**
 * Dispatcher helper untuk menghubungkan NotificationType (Phase 11 & 16) ke Web Push.
 */
export async function dispatchPushForNotification(params: {
  userId: string;
  type: NotificationType;
  data: NotificationData;
  userRole?: "OWNER" | "CAPSTER";
}) {
  try {
    let role = params.userRole;
    if (!role) {
      const u = await prisma.user.findUnique({
        where: { id: params.userId },
        select: { role: true },
      });
      if (u?.role === "OWNER" || u?.role === "CAPSTER") {
        role = u.role;
      }
    }

    const rendered = renderNotificationContent(params.type, params.data, role);
    return await sendWebPushToUser({
      userId: params.userId,
      title: rendered.title,
      body: rendered.message,
      url: rendered.link,
      tag: `${params.type}:${params.data.bookingId ?? params.data.shiftId ?? "general"}`,
    });
  } catch (err) {
    console.error("[WebPush] Error saat dispatch notifikasi:", err);
    return { sent: 0, removed: 0, skipped: true };
  }
}

