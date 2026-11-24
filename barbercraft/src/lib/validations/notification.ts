import { z } from "zod";

/**
 * Schema Zod untuk validasi payload data Notification
 * HANYA boleh berisi:
 * - shiftTitle: judul shift
 * - actorName: nama aktor yang memicu aksi
 * - rating: rating bintang (khusus REVIEW_RECEIVED)
 * - shiftId: ID shift
 * - bookingId: ID booking
 *
 * TIDAK BOLEH memuat nomor WhatsApp atau nomor telepon.
 */
export const NotificationDataSchema = z.object({
  shiftTitle: z.string().min(1).optional(),
  actorName: z.string().optional(),
  rating: z.number().int().min(1).max(5).optional(),
  amount: z.number().int().positive().optional(),
  shiftId: z.string().uuid().or(z.string().min(1)).optional(),
  bookingId: z.string().uuid().or(z.string().min(1)).optional(),
  reportId: z.string().uuid().or(z.string().min(1)).optional(),
  mediaId: z.string().uuid().optional(),
  mediaKind: z.enum(["AVATAR", "PORTFOLIO", "CERTIFICATE", "SHOP_PHOTO"]).optional(),
  mediaLabel: z.string().optional(),
  resolutionNote: z.string().optional(),
  reason: z.string().optional(),
  startTimeWib: z.string().optional(),
  shopName: z.string().optional(),
});

export type NotificationData = z.infer<typeof NotificationDataSchema>;
