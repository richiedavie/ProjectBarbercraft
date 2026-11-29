import { z } from "zod";
import { DomainError } from "@/server/errors";
import { paymentChannelSchema } from "./payment";

export const counterOfferSchema = z.object({
  proposedPayAmount: z
    .number()
    .int("Nominal negosiasi harus berupa bilangan bulat.")
    .positive("Nominal negosiasi harus lebih dari 0.")
    .refine((v) => v % 1000 === 0, "Nominal negosiasi harus kelipatan Rp 1.000."),
  counterOfferReason: z
    .string()
    .trim()
    .max(200, "Alasan negosiasi maksimal 200 karakter.")
    .optional(),
});

export function validateCounterOfferAgainstShift(params: {
  proposedPayAmount: number;
  basePayAmount: number;
  heldPaymentOrderId?: string | null;
  escrowCreditAmount?: number;
}) {
  const parsed = counterOfferSchema.safeParse({
    proposedPayAmount: params.proposedPayAmount,
  });
  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Nominal negosiasi tidak valid."
    );
  }

  const minAllowed = Math.ceil(params.basePayAmount * 0.5);
  const maxAllowed = Math.floor(params.basePayAmount * 2);

  if (params.proposedPayAmount < minAllowed || params.proposedPayAmount > maxAllowed) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Nominal negosiasi harus berada antara 50% hingga 200% dari tarif standar shift.`
    );
  }

  if (
    params.heldPaymentOrderId &&
    typeof params.escrowCreditAmount === "number" &&
    params.escrowCreditAmount > 0 &&
    params.proposedPayAmount > params.escrowCreditAmount
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Nominal negosiasi tidak boleh melebihi dana escrow pengganti yang tersedia pada shift ini."
    );
  }
}

export const decideCounterOfferSchema = z.object({
  bookingId: z.string().min(1, "ID booking wajib diisi."),
  decision: z.enum(["ACCEPT", "REJECT"]),
});

export const createBookingTipSchema = z.object({
  bookingId: z.string().min(1, "ID booking wajib diisi."),
  amount: z
    .number()
    .int("Nominal tip harus berupa bilangan bulat.")
    .min(5000, "Nominal tip minimal Rp 5.000.")
    .max(1000000, "Nominal tip maksimal Rp 1.000.000.")
    .refine((v) => v % 1000 === 0, "Nominal tip harus kelipatan Rp 1.000."),
  channel: paymentChannelSchema.optional().nullable(),
});
