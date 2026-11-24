import { z } from "zod";

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url("Endpoint push tidak valid.")
    .max(2048, "Endpoint push terlalu panjang.")
    .refine(
      (url) => url.startsWith("https://") || url.startsWith("http://localhost"),
      "Endpoint push harus menggunakan protokol HTTPS."
    ),
  keys: z.object({
    p256dh: z.string().trim().min(10, "Kunci p256dh tidak valid.").max(512),
    auth: z.string().trim().min(10, "Kunci auth tidak valid.").max(512),
  }),
  userAgent: z.string().trim().max(512).optional(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .url("Endpoint push tidak valid.")
    .max(2048, "Endpoint push terlalu panjang."),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
export type PushUnsubscribeInput = z.infer<typeof pushUnsubscribeSchema>;

