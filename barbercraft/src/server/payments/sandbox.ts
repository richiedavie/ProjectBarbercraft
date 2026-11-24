import crypto from "crypto";
import type { PaymentChannel } from "@prisma/client";
import { DomainError } from "@/server/errors";
import {
  assertAllowedPaymentChannel,
  assertAllowedPayoutChannel,
  type CreateGatewayOrderInput,
  type CreateGatewayOrderResult,
  type CreateGatewayPayoutInput,
  type CreateGatewayPayoutResult,
  type GatewayOrderStatusResult,
  type ParsedPaymentWebhookEvent,
  type PaymentDriver,
} from "./types";

function readHeader(
  headers: Headers | Record<string, string | null | undefined>,
  name: string
): string {
  if (headers instanceof Headers) {
    return headers.get(name) || "";
  }
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && typeof v === "string") {
      return v;
    }
  }
  return "";
}

export function getSandboxWebhookToken(): string {
  return (
    process.env.PAYMENT_WEBHOOK_TOKEN?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "sandbox-barbercraft-webhook-token"
  );
}

/**
 * Driver pembayaran Sandbox lokal & pengujian otomatis (npm test).
 * - Mengunci kanal pembayaran masuk HANYA ke QRIS, DANA, GoPay.
 * - Mengunci kanal pencairan keluar HANYA ke DANA, GoPay.
 */
export class MockSandboxPaymentDriver implements PaymentDriver {
  readonly providerName = "sandbox";

  async createPaymentOrder(
    input: CreateGatewayOrderInput
  ): Promise<CreateGatewayOrderResult> {
    assertAllowedPaymentChannel(input.channel);

    if (input.channel === "QRIS") {
      const amountStr = String(input.amount);
      const qrString = `00020101021226610014ID.BARBERCRAFT01189360091400000000010215${input.externalId.slice(
        0,
        15
      )}52047230530336054${String(amountStr.length).padStart(2, "0")}${amountStr}5802ID5911BARBERCRAFT6007JAKARTA6304ABCD`;
      return {
        provider: this.providerName,
        externalId: input.externalId,
        qrString,
        checkoutUrl: null,
      };
    }

    // DANA atau GOPAY
    return {
      provider: this.providerName,
      externalId: input.externalId,
      qrString: null,
      checkoutUrl: `/owner/pembayaran/${input.bookingId}?sandboxChannel=${input.channel}`,
    };
  }

  async getPaymentOrderStatus(
    _input: { externalId: string; channel: PaymentChannel }
  ): Promise<GatewayOrderStatusResult> {
    void _input;
    return { status: "PENDING" };
  }

  verifyWebhookSignature(params: {
    rawBody: string;
    headers: Headers | Record<string, string | null | undefined>;
  }): boolean {
    const expectedToken = getSandboxWebhookToken();
    const providedToken = readHeader(params.headers, "x-callback-token").trim();
    if (!providedToken || !expectedToken) {
      return false;
    }

    const a = Buffer.from(providedToken, "utf8");
    const b = Buffer.from(expectedToken, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  parseWebhookEvent(rawBody: string): ParsedPaymentWebhookEvent {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new DomainError("VALIDATION_ERROR", "Payload webhook JSON tidak valid.");
    }

    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const eventType = typeof body.eventType === "string" ? body.eventType.trim() : "payment.update";
    const externalId = typeof body.externalId === "string" ? body.externalId.trim() : "";
    const rawStatus = typeof body.status === "string" ? body.status.toUpperCase() : "";

    if (!eventId || !externalId) {
      throw new DomainError("VALIDATION_ERROR", "Field eventId dan externalId wajib ada pada webhook.");
    }

    const isPayoutEvent = eventType.startsWith("payout.");
    let status: ParsedPaymentWebhookEvent["status"] = "IGNORED";
    if (isPayoutEvent) {
      if (rawStatus === "SUCCEEDED" || eventType === "payout.succeeded") {
        status = "SUCCEEDED";
      } else if (rawStatus === "FAILED" || eventType === "payout.failed") {
        status = "FAILED";
      }
    } else if (rawStatus === "PAID" || rawStatus === "SUCCEEDED" || rawStatus === "COMPLETED") {
      status = "PAID";
    } else if (rawStatus === "EXPIRED") {
      status = "EXPIRED";
    } else if (rawStatus === "FAILED") {
      status = "FAILED";
    }

    const paidAt =
      typeof body.paidAt === "string" && !Number.isNaN(Date.parse(body.paidAt))
        ? new Date(body.paidAt)
        : undefined;

    const amount = typeof body.amount === "number" ? body.amount : undefined;
    const failureReason =
      typeof body.failureReason === "string" ? body.failureReason : null;

    return {
      provider: this.providerName,
      eventId,
      eventType,
      targetType: isPayoutEvent ? "PAYOUT" : "PAYMENT",
      externalId,
      status,
      amount,
      paidAt,
      failureReason,
    };
  }

  async createPayout(
    input: CreateGatewayPayoutInput
  ): Promise<CreateGatewayPayoutResult> {
    assertAllowedPayoutChannel(input.channel);

    // Simulasi kegagalan deterministik jika nomor tujuan berakhiran 0000 (untuk pengujian)
    if (input.destinationPhone.endsWith("0000")) {
      return {
        provider: this.providerName,
        externalId: input.externalId,
        status: "FAILED",
        failureReason: "Akun e-wallet tujuan tidak ditemukan di sandbox.",
      };
    }

    return {
      provider: this.providerName,
      externalId: input.externalId,
      status: "SUCCEEDED",
      failureReason: null,
    };
  }
}
