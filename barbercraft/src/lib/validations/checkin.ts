import { z } from "zod";

export const checkInGeoSchema = z.object({
  bookingId: z.string().min(1, "ID booking wajib diisi."),
  method: z.literal("GEO"),
  latitude: z
    .number({ invalid_type_error: "Latitude harus berupa angka." })
    .finite("Latitude tidak valid.")
    .min(-90, "Latitude tidak valid.")
    .max(90, "Latitude tidak valid."),
  longitude: z
    .number({ invalid_type_error: "Longitude harus berupa angka." })
    .finite("Longitude tidak valid.")
    .min(-180, "Longitude tidak valid.")
    .max(180, "Longitude tidak valid."),
});

export const checkInPinSchema = z.object({
  bookingId: z.string().min(1, "ID booking wajib diisi."),
  method: z.literal("PIN"),
  pin: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "PIN kehadiran harus terdiri dari 4 digit angka."),
});

export const checkInShiftSchema = z.discriminatedUnion("method", [
  checkInGeoSchema,
  checkInPinSchema,
]);

export type CheckInShiftInput = z.infer<typeof checkInShiftSchema>;

