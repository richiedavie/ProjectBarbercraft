import crypto from "crypto";
import { DomainError } from "@/server/errors";
import {
  assertAllowedPaymentChannel,
  assertAllowedPayoutChannel,
  type CreateGatewayOrderInput,
  type CreateGatewayOrderResult,
  type CreateGatewayPayoutInput,
  type CreateGatewayPayoutResult,
  type ParsedPaymentWebhookEvent,
  type PaymentDriver,
} from "./types";

const XENDIT_E_WALLET_CODES: Record<"DANA" | "GOPAY", string> = {
  DANA: "ID_DANA",
  GOPAY: "ID_GOPAY",
};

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

/**
 * Driver pembayaran produksi Xendit Indonesia.
 * - Mengunci kanal pembayaran masuk HANYA ke QRIS, DANA (ID_DANA), dan GoPay (ID_GOPAY).
 * - Mengunci kanal pencairan keluar HANYA ke DANA (ID_DANA) dan GoPay (ID_GOPAY).
 */
export class XenditPaymentDriver implements PaymentDriver {
  readonly providerName = "xendit";

  private getAuthHeader(): string {
    const apiKey = process.env.XENDIT_SECRET_KEY?.trim();
    if (!apiKey) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Konfigurasi XENDIT_SECRET_KEY belum tersedia di server."
      );
    }
    return `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`;
  }

  async createPaymentOrder(
    input: CreateGatewayOrderInput
  ): Promise<CreateGatewayOrderResult> {
    assertAllowedPaymentChannel(input.channel);
    const authHeader = this.getAuthHeader();

    if (input.channel === "QRIS") {
      const res = await fetch("https://api.xendit.co/qr_codes", {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
          "api-version": "2022-07-31",
        },
        body: JSON.stringify({
          reference_id: input.externalId,
          type: "DYNAMIC",
          currency: "IDR",
          amount: input.amount,
          expires_at: input.expiresAt.toISOString(),
        }),
      });

      if (!res.ok) {
        throw new DomainError("VALIDATION_ERROR", "Gagal membuat kode QRIS pada Xendit.");
      }
      const data = (await res.json()) as { qr_string?: string };
      return {
        provider: this.providerName,
        externalId: input.externalId,
        qrString: data.qr_string ?? null,
        checkoutUrl: null,
      };
    }

    // DANA atau GOPAY (strictly ID_DANA / ID_GOPAY)
    const channelCode = XENDIT_E_WALLET_CODES[input.channel];
    const baseUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
    const res = await fetch("https://api.xendit.co/ewallets/charges", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        reference_id: input.externalId,
        currency: "IDR",
        amount: input.amount,
        checkout_method: "ONE_TIME_PAYMENT",
        channel_code: channelCode,
        channel_properties: {
          success_redirect_url: `${baseUrl}/owner/pembayaran/${input.bookingId}`,
        },
      }),
    });

    if (!res.ok) {
      throw new DomainError(
        "VALIDATION_ERROR",
        `Gagal membuat tagihan ${input.channel} pada Xendit.`
      );
    }

    const data = (await res.json()) as {
      actions?: {
        desktop_web_checkout_url?: string;
        mobile_web_checkout_url?: string;
      };
    };

    return {
      provider: this.providerName,
      externalId: input.externalId,
      qrString: null,
      checkoutUrl:
        data.actions?.mobile_web_checkout_url ||
        data.actions?.desktop_web_checkout_url ||
        null,
    };
  }

  verifyWebhookSignature(params: {
    rawBody: string;
    headers: Headers | Record<string, string | null | undefined>;
  }): boolean {
    const expected = process.env.XENDIT_WEBHOOK_TOKEN?.trim() || "";
    const provided = readHeader(params.headers, "x-callback-token").trim();
    if (!expected || !provided) {
      return false;
    }
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  parseWebhookEvent(rawBody: string): ParsedPaymentWebhookEvent {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new DomainError("VALIDATION_ERROR", "Payload webhook Xendit tidak valid.");
    }

    const dataObj =
      body.data && typeof body.data === "object"
        ? (body.data as Record<string, unknown>)
        : body;

    const eventId =
      (typeof body.id === "string" && body.id) ||
      (typeof dataObj.id === "string" && dataObj.id) ||
      "";
    const eventType =
      (typeof body.event === "string" && body.event) || "xendit.webhook";
    const externalId =
      (typeof dataObj.reference_id === "string" && dataObj.reference_id) ||
      (typeof body.external_id === "string" && body.external_id) ||
      "";
    const rawStatus =
      (typeof dataObj.status === "string" && dataObj.status.toUpperCase()) ||
      (typeof body.status === "string" && body.status.toUpperCase()) ||
      "";

    if (!eventId || !externalId) {
      throw new DomainError("VALIDATION_ERROR", "Payload webhook Xendit tidak lengkap.");
    }

    let status: ParsedPaymentWebhookEvent["status"] = "IGNORED";
    if (
      rawStatus === "SUCCEEDED" ||
      rawStatus === "COMPLETED" ||
      rawStatus === "PAID" ||
      eventType === "qr.payment"
    ) {
      status = "PAID";
    } else if (rawStatus === "EXPIRED") {
      status = "EXPIRED";
    } else if (rawStatus === "FAILED") {
      status = "FAILED";
    }

    return {
      provider: this.providerName,
      eventId,
      eventType,
      externalId,
      status,
    };
  }

  async createPayout(
    input: CreateGatewayPayoutInput
  ): Promise<CreateGatewayPayoutResult> {
    assertAllowedPayoutChannel(input.channel);
    const authHeader = this.getAuthHeader();
    const channelCode = XENDIT_E_WALLET_CODES[input.channel];

    const res = await fetch("https://api.xendit.co/v2/payouts", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        "Idempotency-key": input.externalId,
      },
      body: JSON.stringify({
        reference_id: input.externalId,
        channel_code: channelCode,
        channel_properties: {
          account_holder_name: input.accountHolderName,
          account_number: input.destinationPhone,
        },
        amount: input.amount,
        currency: "IDR",
        description: input.description,
      }),
    });

    if (!res.ok) {
      return {
        provider: this.providerName,
        externalId: input.externalId,
        status: "FAILED",
        failureReason: `Xendit payout ditolak (HTTP ${res.status}).`,
      };
    }

    const data = (await res.json()) as { status?: string };
    const st = (data.status || "").toUpperCase();
    return {
      provider: this.providerName,
      externalId: input.externalId,
      status: st === "SUCCEEDED" ? "SUCCEEDED" : "PROCESSING",
      failureReason: null,
    };
  }
}

