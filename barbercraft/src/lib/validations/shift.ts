import { z } from "zod";
import { isValidYmdCalendarDate } from "@/lib/availability";

const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3])[:.][0-5]\d$/, "Format jam harus JJ.MM atau JJ:MM (contoh: 10.00)");

export const createShiftSchema = z.object({
  title: z.string().min(3, "Judul shift minimal 3 karakter"),
  date: z.string().min(1, "Tanggal harus diisi"),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  payAmount: z
    .number()
    .int("Tarif per shift harus berupa bilangan bulat")
    .min(50000, "Tarif per shift minimal Rp 50.000")
    .max(100000000, "Tarif per shift maksimal Rp 100.000.000"),
  capsterCount: z.number().int().min(1, "Jumlah capster minimal 1").max(10, "Maksimal 10 capster"),
  minExperienceYears: z.number().nullable().optional(),
  requiredSkills: z.array(z.string()).default([]),
  notes: z.string().max(500, "Catatan maksimal 500 karakter").optional(),
  notifyFavorites: z.boolean().optional(),
});

export type CreateShiftInput = z.infer<typeof createShiftSchema>;

export const createBulkShiftsSchema = z.object({
  title: z.string().trim().min(3, "Judul shift minimal 3 karakter"),
  dates: z
    .array(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
        .refine(isValidYmdCalendarDate, "Terdapat tanggal kalender yang tidak valid.")
    )
    .min(2, "Pilih minimal 2 tanggal untuk mode banyak tanggal.")
    .max(14, "Maksimal 14 tanggal dalam satu pembuatan batch.")
    .refine((dates) => new Set(dates).size === dates.length, {
      message: "Daftar tanggal tidak boleh memiliki tanggal yang duplikat.",
    }),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  payAmount: z
    .number()
    .int("Tarif per shift harus berupa bilangan bulat")
    .min(50000, "Tarif per shift minimal Rp 50.000")
    .max(100000000, "Tarif per shift maksimal Rp 100.000.000"),
  capsterCount: z.number().int().min(1, "Jumlah capster minimal 1").max(10, "Maksimal 10 capster"),
  minExperienceYears: z.number().nullable().optional(),
  requiredSkills: z.array(z.string()).default([]),
  notes: z.string().max(500, "Catatan maksimal 500 karakter").optional(),
  notifyFavorites: z.boolean().optional(),
});

export type CreateBulkShiftsInput = z.infer<typeof createBulkShiftsSchema>;

export const createShiftTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama template minimal 2 karakter.")
    .max(60, "Nama template maksimal 60 karakter."),
  title: z.string().trim().min(3, "Judul shift minimal 3 karakter."),
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  capsterCount: z.number().int().min(1).max(10).default(1),
  payType: z.enum(["FLAT", "PERCENTAGE"]).default("FLAT"),
  payAmount: z
    .number()
    .int("Tarif harus bilangan bulat")
    .min(50000, "Tarif minimal Rp 50.000")
    .max(100000000, "Tarif maksimal Rp 100.000.000"),
  requiredSkills: z.array(z.string()).default([]),
  notes: z.string().max(500, "Catatan maksimal 500 karakter").optional(),
});

export type CreateShiftTemplateInput = z.infer<typeof createShiftTemplateSchema>;
