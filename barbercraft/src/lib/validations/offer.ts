import { z } from "zod";
import { isValidYmdCalendarDate } from "@/lib/availability";

export const PHONE_OR_WA_PATTERN =
  /(\+?62\s?8\d{6,}|08\d{7,}|wa\.me\/|api\.whatsapp\.com)/i;

const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3])[:.][0-5]\d$/, "Format jam harus JJ.MM atau JJ:MM (contoh: 10.00)");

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

export const toggleFavoriteCapsterSchema = z.object({
  capsterProfileId: z.string().uuid("ID capster tidak valid."),
  note: z.string().max(200, "Catatan maksimal 200 karakter.").optional(),
});

export type ToggleFavoriteCapsterInput = z.infer<typeof toggleFavoriteCapsterSchema>;

export const rebookFavoriteCapsterSchema = z.object({
  capsterProfileId: z.string().uuid("ID capster tidak valid."),
  title: z.string().trim().min(3, "Judul shift minimal 3 karakter.").max(120),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
    .refine(isValidYmdCalendarDate, "Tanggal shift tidak valid."),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  payAmount: z
    .number()
    .int("Tarif per shift harus berupa bilangan bulat.")
    .min(50000, "Tarif per shift minimal Rp 50.000")
    .max(100000000, "Tarif per shift maksimal Rp 100.000.000"),
  requiredSkills: z.array(z.string()).default([]),
  minExperienceYears: z.number().nullable().optional(),
  notes: z
    .string()
    .max(300, "Catatan maksimal 300 karakter.")
    .refine(
      (val) => !PHONE_OR_WA_PATTERN.test(val),
      "Catatan tidak boleh mencantumkan nomor telepon, WhatsApp, atau tautan wa.me."
    )
    .optional(),
});

export type RebookFavoriteCapsterInput = z.infer<typeof rebookFavoriteCapsterSchema>;

