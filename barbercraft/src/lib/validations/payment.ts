import { z } from "zod";

export const ALLOWED_PAYMENT_CHANNELS = ["QRIS", "DANA", "GOPAY"] as const;
export const ALLOWED_PAYOUT_CHANNELS = ["DANA", "GOPAY"] as const;

export const paymentChannelSchema = z.enum(ALLOWED_PAYMENT_CHANNELS, {
  errorMap: () => ({
    message: "Metode pembayaran hanya mendukung QRIS, DANA, atau GoPay.",
  }),
});

export const payoutChannelSchema = z.enum(ALLOWED_PAYOUT_CHANNELS, {
  errorMap: () => ({
    message: "Kanal pencairan hanya mendukung DANA atau GoPay.",
  }),
});

export const createPaymentOrderSchema = z.object({
  bookingId: z.string().min(1, "ID booking wajib diisi."),
  channel: paymentChannelSchema,
});

export const capsterPayoutAccountSchema = z.object({
  payoutChannel: payoutChannelSchema,
  payoutAccountName: z
    .string()
    .trim()
    .min(2, "Nama pemilik akun minimal 2 karakter.")
    .max(80, "Nama pemilik akun maksimal 80 karakter."),
  payoutPhone: z
    .string()
    .trim()
    .refine((val) => {
      const digits = val.replace(/\D/g, "");
      return (
        (digits.startsWith("08") && digits.length >= 10 && digits.length <= 14) ||
        (digits.startsWith("628") && digits.length >= 11 && digits.length <= 15)
      );
    }, "Nomor HP DANA/GoPay tidak valid (contoh: 081234567890)."),
});

export type CreatePaymentOrderInput = z.infer<typeof createPaymentOrderSchema>;
export type CapsterPayoutAccountInput = z.infer<typeof capsterPayoutAccountSchema>;

