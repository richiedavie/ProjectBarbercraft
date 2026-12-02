import { z } from "zod";
import { isValidYmdCalendarDate } from "@/lib/availability";

/**
 * Normalisasi dan validasi nomor WhatsApp Indonesia (+62)
 * Menerima format: "08123456789", "8123456789", "+628123456789", "628123456789"
 * Menyimpan sebagai format: "628123456789"
 */
export const normalizeWhatsApp = (val: string): string => {
  let cleaned = val.replace(/\D/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "62" + cleaned.slice(1);
  } else if (!cleaned.startsWith("62")) {
    cleaned = "62" + cleaned;
  }
  return cleaned;
};

export const whatsAppSchema = z
  .string()
  .min(8, "Nomor WhatsApp terlalu pendek")
  .max(16, "Nomor WhatsApp terlalu panjang")
  .refine((val) => {
    const cleaned = val.replace(/\D/g, "");
    return (
      (cleaned.startsWith("08") && cleaned.length >= 10 && cleaned.length <= 14) ||
      (cleaned.startsWith("628") && cleaned.length >= 11 && cleaned.length <= 15) ||
      (cleaned.startsWith("8") && cleaned.length >= 9 && cleaned.length <= 13)
    );
  }, "Nomor WhatsApp tidak valid (contoh: 081234567890)");

// Schema Profile Barbershop
export const barberProfileSchema = z.object({
  shopName: z.string().min(2, "Nama barbershop minimal 2 karakter"),
  address: z.string().min(5, "Alamat lengkap minimal 5 karakter"),
  city: z.string().min(3, "Kota / Kecamatan minimal 3 karakter"),
  whatsapp: whatsAppSchema,
  chairCount: z.number().min(1, "Minimal 1 kursi").max(50, "Maksimal 50 kursi"),
  openTime: z.string().regex(/^([01]\d|2[0-3])[:.][0-5]\d$/, "Format jam buka JJ.MM (contoh: 09.00)").optional().or(z.literal("")),
  closeTime: z.string().regex(/^([01]\d|2[0-3])[:.][0-5]\d$/, "Format jam tutup JJ.MM (contoh: 21.00)").optional().or(z.literal("")),
  openDays: z.array(z.number()).default([1, 2, 3, 4, 5, 6, 7]),
  sop: z.string().max(1000, "SOP maksimal 1000 karakter").optional(),
  latitude: z.number().min(-90, "Latitude tidak valid").max(90, "Latitude tidak valid").nullable().optional(),
  longitude: z.number().min(-180, "Longitude tidak valid").max(180, "Longitude tidak valid").nullable().optional(),
}).refine(
  (data) =>
    (data.latitude == null && data.longitude == null) ||
    (data.latitude != null && data.longitude != null),
  { message: "Latitude dan longitude harus diisi berpasangan", path: ["latitude"] }
);

export type BarberProfileInput = z.infer<typeof barberProfileSchema>;

// Schema Profile Capster
export const capsterProfileSchema = z.object({
  name: z.string().min(2, "Nama lengkap minimal 2 karakter"),
  whatsapp: whatsAppSchema,
  experienceYears: z.number().min(0, "Tahun pengalaman minimal 0").max(50, "Tahun pengalaman maksimal 50"),
  skills: z
    .array(z.string().trim().min(2, "Nama keahlian minimal 2 karakter").max(40, "Nama keahlian maksimal 40 karakter"))
    .min(1, "Pilih minimal 1 keahlian")
    .max(15, "Maksimal 15 keahlian"),
  dailyRate: z.number().min(50000, "Tarif harian minimal Rp 50.000"),
});

export type CapsterProfileInput = z.infer<typeof capsterProfileSchema>;

// Schema Ketersediaan & Tanggal Libur Capster (Phase 20)
export const capsterAvailabilitySchema = z.object({
  availableDays: z
    .array(z.number().int().min(0, "Hari tidak valid").max(6, "Hari tidak valid"))
    .max(7, "Maksimal 7 hari dalam seminggu")
    .refine((days) => new Set(days).size === days.length, {
      message: "Daftar hari aktif tidak boleh duplikat.",
    }),
  blackoutDates: z
    .array(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal libur harus YYYY-MM-DD.")
        .refine(isValidYmdCalendarDate, "Tanggal kalender tidak valid.")
    )
    .max(60, "Maksimal 60 tanggal libur khusus yang dapat disimpan.")
    .refine((dates) => new Set(dates).size === dates.length, {
      message: "Daftar tanggal libur tidak boleh memuat tanggal ganda.",
    }),
});

export type CapsterAvailabilityInput = z.infer<typeof capsterAvailabilitySchema>;

// Schema pembuatan akun Pengelola Cabang (OWNER) oleh Admin Raapid Barbershop
export const createBranchOwnerSchema = z.object({
  managerName: z.string().trim().min(2, "Nama penanggung jawab minimal 2 karakter").max(80),
  shopName: z.string().trim().min(2, "Nama cabang minimal 2 karakter").max(100),
  email: z.string().trim().email("Format email tidak valid"),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter")
    .max(128, "Kata sandi maksimal 128 karakter"),
  whatsapp: whatsAppSchema,
  city: z.string().trim().min(3, "Kota / Wilayah minimal 3 karakter").max(80),
  address: z.string().trim().min(5, "Alamat lengkap minimal 5 karakter").max(250),
  chairCount: z.number().int().min(1, "Minimal 1 kursi").max(50, "Maksimal 50 kursi"),
});

export type CreateBranchOwnerInput = z.infer<typeof createBranchOwnerSchema>;

