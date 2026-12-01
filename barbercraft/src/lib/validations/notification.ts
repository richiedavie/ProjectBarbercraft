import { z } from "zod";

const PHONE_LEAK_REGEX = /(?:\+?62|08)\d{7,13}/;

/**
 * Schema Zod untuk validasi payload data Notification.
 * TIDAK BOLEH memuat nomor WhatsApp, nomor telepon, atau koordinat GPS.
 */
export const NotificationDataSchema = z
  .object({
    shiftTitle: z.string().min(1).optional(),
    actorName: z.string().optional(),
    rating: z.number().int().min(1).max(5).optional(),
    amount: z.number().int().positive().optional(),
    shiftId: z.string().uuid().or(z.string().min(1)).optional(),
    bookingId: z.string().uuid().or(z.string().min(1)).optional(),
    reportId: z.string().uuid().or(z.string().min(1)).optional(),
    mediaId: z.string().uuid().optional(),
    mediaKind: z
      .enum(["AVATAR", "PORTFOLIO", "CERTIFICATE", "SHOP_PHOTO", "KYC_ID", "PAYMENT_PROOF"])
      .optional(),
    mediaLabel: z.string().optional(),
    transactionId: z.string().min(1).optional(),
    payoutMethod: z.enum(["TRANSFER", "CASH"]).optional(),
    resolutionNote: z.string().optional(),
    reason: z.string().optional(),
    startTimeWib: z.string().optional(),
    shopName: z.string().optional(),
    checkInMethod: z.enum(["GEO", "PIN", "ADMIN_OVERRIDE"]).optional(),
    checkedInTimeWib: z.string().optional(),
    shiftCount: z.number().int().positive().optional(),
    startDateWib: z.string().optional(),
    decision: z.enum(["ACCEPTED", "REJECTED"]).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const textFields = [
      val.shiftTitle,
      val.actorName,
      val.mediaLabel,
      val.resolutionNote,
      val.reason,
      val.shopName,
      val.startDateWib,
    ];
    for (const text of textFields) {
      if (text && PHONE_LEAK_REGEX.test(text.replace(/[\s-]/g, ""))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Data notifikasi dilarang memuat nomor telepon atau WhatsApp.",
        });
        break;
      }
    }
  });

export type NotificationData = z.infer<typeof NotificationDataSchema>;
