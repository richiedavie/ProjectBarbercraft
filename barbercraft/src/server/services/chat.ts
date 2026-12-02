import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { sanitizeBookingMessage } from "@/lib/security/chat-sanitizer";
import { createNotification } from "./notifications";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export const CHAT_ALLOWED_SEND_STATUSES = new Set<BookingStatus>([
  "INVITED",
  "PENDING",
  "AWAITING_PAYMENT",
  "ACCEPTED",
]);

export const CHAT_MAX_BODY_LENGTH = 500;
export const CHAT_RATE_LIMIT_MAX = 20;
export const CHAT_RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 menit
export const CHAT_PUSH_COOLDOWN_MS = 5 * 60 * 1000; // 5 menit

export interface BookingMessageDTO {
  id: string;
  bookingId: string;
  senderId: string;
  body: string;
  isMasked: boolean;
  readAt: string | null;
  createdAt: string;
  sender: {
    id: string;
    name: string;
    role: string;
  };
}

async function authorizeBookingChatParticipant(
  client: PrismaTransaction,
  bookingId: string,
  userId: string
) {
  const booking = await client.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      status: true,
      shiftId: true,
      shift: {
        select: {
          id: true,
          title: true,
          shopId: true,
          shop: {
            select: {
              userId: true,
              shopName: true,
            },
          },
        },
      },
      capster: {
        select: {
          id: true,
          userId: true,
          user: {
            select: { name: true },
          },
        },
      },
    },
  });

  if (!booking) {
    throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
  }

  const ownerUserId = booking.shift.shop.userId;
  const capsterUserId = booking.capster.userId;

  let isAdminActor = false;
  if (userId !== ownerUserId && userId !== capsterUserId) {
    const actor = await client.user.findUnique({
      where: { id: userId },
      select: { role: true, suspendedAt: true },
    });
    if (actor && actor.role === "ADMIN" && !actor.suspendedAt) {
      isAdminActor = true;
    } else {
      throw new DomainError(
        "FORBIDDEN",
        "Anda tidak memiliki izin untuk mengakses diskusi booking ini."
      );
    }
  }

  const actingAsOwnerSide = userId === ownerUserId || isAdminActor;
  const recipientUserId = actingAsOwnerSide ? capsterUserId : ownerUserId;
  const senderDisplayName = actingAsOwnerSide
    ? booking.shift.shop.shopName
    : booking.capster.user.name;

  return {
    booking,
    recipientUserId,
    senderDisplayName,
  };
}

/**
 * Mengirim pesan kontekstual pada booking tertentu:
 * - Anti-IDOR: hanya Owner shift terkait atau Capster pemilik booking.
 * - Status aktif saja (INVITED, PENDING, AWAITING_PAYMENT, ACCEPTED).
 * - Rate limit DB: maks 20 pesan/menit per user.
 * - Auto-masking kontak/tautan sebelum status ACCEPTED.
 * - Cooldown notifikasi 5 menit per booking agar tidak spam.
 */
export async function sendBookingMessage(params: {
  bookingId: string;
  senderId: string;
  rawBody: string;
  now?: Date;
}): Promise<BookingMessageDTO> {
  const trimmed = params.rawBody?.trim() ?? "";
  if (trimmed.length < 1 || trimmed.length > CHAT_MAX_BODY_LENGTH) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Pesan harus memiliki panjang antara 1 hingga ${CHAT_MAX_BODY_LENGTH} karakter.`
    );
  }

  const now = params.now ?? new Date();

  const txOutcome = await prisma.$transaction(async (tx) => {
    const { booking, recipientUserId, senderDisplayName } =
      await authorizeBookingChatParticipant(tx, params.bookingId, params.senderId);

    if (!CHAT_ALLOWED_SEND_STATUSES.has(booking.status)) {
      throw new DomainError(
        "INVALID_STATUS",
        "Diskusi bersifat hanya-baca karena status booking telah berakhir."
      );
    }

    const rateWindowStart = new Date(now.getTime() - CHAT_RATE_LIMIT_WINDOW_MS);
    const recentCount = await tx.bookingMessage.count({
      where: {
        senderId: params.senderId,
        createdAt: { gte: rateWindowStart },
      },
    });

    if (recentCount >= CHAT_RATE_LIMIT_MAX) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Terlalu banyak pesan dikirim dalam 1 menit. Tunggu sebentar sebelum mengirim lagi."
      );
    }

    const { body, isMasked } = sanitizeBookingMessage(trimmed, booking.status);

    const created = await tx.bookingMessage.create({
      data: {
        bookingId: booking.id,
        senderId: params.senderId,
        body,
        isMasked,
        createdAt: now,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    // Tandai pesan dari pihak lawan sebagai sudah dibaca
    await tx.bookingMessage.updateMany({
      where: {
        bookingId: booking.id,
        senderId: { not: params.senderId },
        readAt: null,
      },
      data: { readAt: now },
    });

    // Cooldown notifikasi 5 menit per (recipientUserId, bookingId)
    const cooldownStart = new Date(now.getTime() - CHAT_PUSH_COOLDOWN_MS);
    const recentNotif = await tx.notification.findFirst({
      where: {
        userId: recipientUserId,
        type: "NEW_BOOKING_MESSAGE",
        createdAt: { gte: cooldownStart },
        data: {
          path: ["bookingId"],
          equals: booking.id,
        },
      },
      select: { id: true },
    });

    if (!recentNotif) {
      await createNotification(tx, {
        userId: recipientUserId,
        type: "NEW_BOOKING_MESSAGE",
        data: {
          bookingId: booking.id,
          shiftId: booking.shiftId,
          shiftTitle: booking.shift.title,
          actorName: senderDisplayName,
        },
        createdAt: now,
      });
    }

    return {
      dto: {
        id: created.id,
        bookingId: created.bookingId,
        senderId: created.senderId,
        body: created.body,
        isMasked: created.isMasked,
        readAt: created.readAt ? created.readAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
        sender: created.sender,
      },
      recipientUserId,
      shiftId: booking.shiftId,
    };
  });

  emitRealtimeEvent({
    topic: "CHAT_UPDATED",
    userIds: [txOutcome.recipientUserId, params.senderId],
    roles: ["ADMIN"],
    bookingId: params.bookingId,
    shiftId: txOutcome.shiftId,
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds: [txOutcome.recipientUserId],
    bookingId: params.bookingId,
    shiftId: txOutcome.shiftId,
  });

  return txOutcome.dto;
}

/**
 * Mengambil seluruh riwayat pesan pada booking & menandai pesan lawan sebagai sudah dibaca.
 */
export async function getBookingMessages(params: {
  bookingId: string;
  userId: string;
  now?: Date;
}): Promise<{
  bookingId: string;
  bookingStatus: BookingStatus;
  canSend: boolean;
  isMaskedMode: boolean;
  currentUserId: string;
  messages: BookingMessageDTO[];
}> {
  const now = params.now ?? new Date();

  return await prisma.$transaction(async (tx) => {
    const { booking } = await authorizeBookingChatParticipant(
      tx,
      params.bookingId,
      params.userId
    );

    await tx.bookingMessage.updateMany({
      where: {
        bookingId: booking.id,
        senderId: { not: params.userId },
        readAt: null,
      },
      data: { readAt: now },
    });

    const rows = await tx.bookingMessage.findMany({
      where: { bookingId: booking.id },
      orderBy: { createdAt: "asc" },
      take: 200,
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    return {
      bookingId: booking.id,
      bookingStatus: booking.status,
      canSend: CHAT_ALLOWED_SEND_STATUSES.has(booking.status),
      isMaskedMode: booking.status !== "ACCEPTED",
      currentUserId: params.userId,
      messages: rows.map((m) => ({
        id: m.id,
        bookingId: m.bookingId,
        senderId: m.senderId,
        body: m.body,
        isMasked: m.isMasked,
        readAt: m.readAt ? m.readAt.toISOString() : null,
        createdAt: m.createdAt.toISOString(),
        sender: m.sender,
      })),
    };
  });
}

/**
 * Mengambil jumlah pesan belum dibaca per bookingId untuk user tertentu dalam satu query groupBy.
 */
export async function getUnreadMessageCountsByBookingIds(
  userId: string,
  bookingIds: string[]
): Promise<Record<string, number>> {
  if (!userId || bookingIds.length === 0) return {};

  const grouped = await prisma.bookingMessage.groupBy({
    by: ["bookingId"],
    where: {
      bookingId: { in: bookingIds },
      senderId: { not: userId },
      readAt: null,
    },
    _count: { id: true },
  });

  const map: Record<string, number> = {};
  for (const row of grouped) {
    map[row.bookingId] = row._count.id;
  }
  return map;
}

