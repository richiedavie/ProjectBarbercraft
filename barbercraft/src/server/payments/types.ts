import type { PaymentChannel, PayoutChannel } from "@prisma/client";
import { DomainError } from "@/server/errors";
import { getPlatformFeePercent } from "@/lib/env";
import {
  ALLOWED_PAYMENT_CHANNELS,
  ALLOWED_PAYOUT_CHANNELS,
} from "@/lib/validations/payment";

export const PLATFORM_FEE_RATE = 0.05; // 5% biaya layanan platform default
export const PLATFORM_FEE_MIN = 2500;  // Minimal Rp 2.500

export function calculatePlatformFee(shiftAmount: number): number {
  const pct = getPlatformFeePercent();
  if (pct <= 0) {
    return 0;
  }
  return Math.max(PLATFORM_FEE_MIN, Math.round(shiftAmount * (pct / 100)));
}

export function assertAllowedPaymentChannel(
  channel: string
): asserts channel is PaymentChannel {
  if (!(ALLOWED_PAYMENT_CHANNELS as readonly string[]).includes(channel)) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Metode pembayaran tidak diizinkan. Hanya QRIS, DANA, dan GoPay yang didukung."
    );
  }
}

export function assertAllowedPayoutChannel(
  channel: string
): asserts channel is PayoutChannel {
  if (!(ALLOWED_PAYOUT_CHANNELS as readonly string[]).includes(channel)) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Kanal pencairan tidak diizinkan. Hanya DANA dan GoPay yang didukung."
    );
  }
}

export interface CreateGatewayOrderInput {
  externalId: string;
  bookingId: string;
  channel: PaymentChannel;
  amount: number;
  description: string;
  expiresAt: Date;
}

export interface CreateGatewayOrderResult {
  provider: string;
  externalId: string;
  qrString: string | null;
  checkoutUrl: string | null;
}

export interface GatewayOrderStatusResult {
  status: "PENDING" | "PAID" | "EXPIRED" | "FAILED";
  amount?: number;
  paidAt?: Date;
}

export interface ParsedPaymentWebhookEvent {
  provider: string;
  eventId: string;
  eventType: string;
  targetType: "PAYMENT" | "PAYOUT";
  externalId: string;
  status: "PAID" | "EXPIRED" | "SUCCEEDED" | "FAILED" | "IGNORED";
  amount?: number;
  paidAt?: Date;
  failureReason?: string | null;
}

export interface CreateGatewayPayoutInput {
  transactionId: string;
  externalId: string;
  channel: PayoutChannel;
  amount: number;
  destinationPhone: string;
  accountHolderName: string;
  description: string;
}

export interface CreateGatewayPayoutResult {
  provider: string;
  externalId: string;
  status: "SUCCEEDED" | "PROCESSING" | "FAILED";
  failureReason?: string | null;
}

export interface PaymentDriver {
  readonly providerName: string;
  createPaymentOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  getPaymentOrderStatus(input: {
    externalId: string;
    channel: PaymentChannel;
  }): Promise<GatewayOrderStatusResult>;
  verifyWebhookSignature(params: {
    rawBody: string;
    headers: Headers | Record<string, string | null | undefined>;
  }): boolean;
  parseWebhookEvent(rawBody: string): ParsedPaymentWebhookEvent;
  createPayout(input: CreateGatewayPayoutInput): Promise<CreateGatewayPayoutResult>;
}
