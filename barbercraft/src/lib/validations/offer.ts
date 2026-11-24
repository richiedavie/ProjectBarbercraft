import { z } from "zod";

const PHONE_OR_WA_PATTERN =
  /(\+?62\s?8\d{6,}|08\d{7,}|wa\.me\/|api\.whatsapp\.com)/i;

export const inviteCapsterSchema = z.object({
  shiftId: z.string().uuid("ID shift tidak valid."),
  capsterProfileId: z.string().uuid("ID capster tidak valid."),
  notes: z
    .string()
    .max(300, "Catatan maksimal 300 karakter.")
    .refine(
      (val) => !PHONE_OR_WA_PATTERN.test(val),
      "Catatan tidak boleh mencantumkan nomor telepon, WhatsApp, atau tautan wa.me."
    )
    .optional(),
});

export type InviteCapsterInput = z.infer<typeof inviteCapsterSchema>;

