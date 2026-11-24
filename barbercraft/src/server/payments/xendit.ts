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

const XENDIT_BASE_URL = "https://api.xendit.co";
const XENDIT_TIMEOUT_MS = 15_000;

const XENDIT_PAYOUT_CHANNEL_CODES: Record<"DANA" | "GOPAY", string> = {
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

function sanitizeGatewayErrorText(raw: string): string {
  // Hapus deretan angka panjang (berpotensi nomor HP/rekening) dan batasi panjang pesan
  return raw
    .replace(/\b(?:\+?62|08)\d{6,14}\b/g, "[disamarkan]")
    .replace(/xnd_[a-zA-Z0-9_]+/g, "[secret]")
    .slice(0, 180)
    .trim();
}

function getAppUrl(): string {
  const raw =
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

/**
 * Driver pembayaran nyata Xendit REST API (`https://api.xendit.co`).
 * - Mengunci pembayaran masuk HANYA ke QRIS (POST /qr_codes), DANA, dan GoPay (POST /v2/invoices).
 * - Mengunci pencairan keluar HANYA ke ID_DANA dan ID_GOPAY (POST /v2/payouts).
 * - Tidak mengandung URL dummy maupun stub palsu.
 */
export class XenditPaymentDriver implements PaymentDriver {
  readonly providerName = "xendit";
  private readonly secretKey: string;
  private readonly webhookToken: string;

  constructor() {
    const secretKey = process.env.XENDIT_SECRET_KEY?.trim() || "";
    const webhookToken = process.env.XENDIT_WEBHOOK_TOKEN?.trim() || "";

    if (!secretKey || !webhookToken) {
      throw new Error(
        "Konfigurasi XENDIT_SECRET_KEY dan XENDIT_WEBHOOK_TOKEN wajib tersedia saat PAYMENT_DRIVER=xendit."
      );
    }

    this.secretKey = secretKey;
    this.webhookToken = webhookToken;
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.secretKey}:`).toString("base64")}`;
  }

  private buildHeaders(idempotencyKey?: string): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: this.getAuthHeader(),
      "Content-Type": "application/json",
    };
    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }
    return headers;
  }

  private async extractSafeXenditError(res: Response, fallback: string): Promise<string> {
    try {
      const json = (await res.json()) as { message?: string; error_code?: string };
      const detail = json?.message || json?.error_code;
      if (detail) {
        return `${fallback} (${sanitizeGatewayErrorText(detail)})`;
      }
    } catch {
      // Abaikan kegagalan parsing JSON error body
    }
    return `${fallback} (HTTP ${res.status})`;
  }

  async createPaymentOrder(
    input: CreateGatewayOrderInput
  ): Promise<CreateGatewayOrderResult> {
    assertAllowedPaymentChannel(input.channel);
    const appUrl = getAppUrl();

    if (input.channel === "QRIS") {
      const res = await fetch(`${XENDIT_BASE_URL}/qr_codes`, {
        method: "POST",
        headers: this.buildHeaders(`qris-${input.externalId}`),
        signal: AbortSignal.timeout(XENDIT_TIMEOUT_MS),
        body: JSON.stringify({
          external_id: input.externalId,
          type: "DYNAMIC",
          currency: "IDR",
          amount: input.amount,
          callback_url: `${appUrl}/api/webhooks/payment`,
          expires_at: input.expiresAt.toISOString(),
        }),
      });

      if (!res.ok) {
        const msg = await this.extractSafeXenditError(res, "Gagal membuat QRIS dinamis Xendit");
        throw new DomainError("VALIDATION_ERROR", msg);
      }

      const data = (await res.json()) as { qr_string?: string };
      if (!data.qr_string) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "Respons Xendit QRIS tidak menyertakan qr_string."
        );
      }

      return {
        provider: this.providerName,
        externalId: input.externalId,
        qrString: data.qr_string,
        checkoutUrl: null,
      };
    }

    // DANA atau GOPAY -> kunci payment_methods ketat hanya [channel]
    const res = await fetch(`${XENDIT_BASE_URL}/v2/invoices`, {
      method: "POST",
      headers: this.buildHeaders(`invoice-${input.externalId}`),
      signal: AbortSignal.timeout(XENDIT_TIMEOUT_MS),
      body: JSON.stringify({
        external_id: input.externalId,
        amount: input.amount,
        currency: "IDR",
        invoice_duration: 7200,
        payment_methods: [input.channel],
        description: input.description,
        success_redirect_url: `${appUrl}/owner/pembayaran/${input.bookingId}?status=success`,
        failure_redirect_url: `${appUrl}/owner/pembayaran/${input.bookingId}?status=failed`,
      }),
    });

    if (!res.ok) {
      const msg = await this.extractSafeXenditError(
        res,
        `Gagal membuat invoice ${input.channel} Xendit`
      );
      throw new DomainError("VALIDATION_ERROR", msg);
    }

    const data = (await res.json()) as { invoice_url?: string };
    if (!data.invoice_url) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Respons Xendit Invoice tidak menyertakan invoice_url."
      );
    }

    return {
      provider: this.providerName,
      externalId: input.externalId,
      qrString: null,
      checkoutUrl: data.invoice_url,
    };
  }

  async getPaymentOrderStatus(input: {
    externalId: string;
    channel: PaymentChannel;
  }): Promise<GatewayOrderStatusResult> {
    assertAllowedPaymentChannel(input.channel);

    if (input.channel === "QRIS") {
      const res = await fetch(
        `${XENDIT_BASE_URL}/qr_codes/${encodeURIComponent(input.externalId)}`,
        {
          method: "GET",
          headers: this.buildHeaders(),
          signal: AbortSignal.timeout(XENDIT_TIMEOUT_MS),
        }
      );

      if (!res.ok) {
        const msg = await this.extractSafeXenditError(res, "Gagal memeriksa status QRIS Xendit");
        throw new DomainError("VALIDATION_ERROR", msg);
      }

      const data = (await res.json()) as {
        status?: string;
        amount?: number;
        updated?: string;
      };
      const st = (data.status || "").toUpperCase();
      if (st === "COMPLETED" || st === "PAID" || st === "SUCCEEDED") {
        return {
          status: "PAID",
          amount: typeof data.amount === "number" ? data.amount : undefined,
          paidAt: data.updated && !Number.isNaN(Date.parse(data.updated)) ? new Date(data.updated) : undefined,
        };
      }
      if (st === "EXPIRED" || st === "INACTIVE") {
        return { status: "EXPIRED" };
      }
      if (st === "FAILED") {
        return { status: "FAILED" };
      }
      return { status: "PENDING" };
    }

    // DANA atau GOPAY -> GET /v2/invoices?external_id=...
    const res = await fetch(
      `${XENDIT_BASE_URL}/v2/invoices?external_id=${encodeURIComponent(input.externalId)}`,
      {
        method: "GET",
        headers: this.buildHeaders(),
        signal: AbortSignal.timeout(XENDIT_TIMEOUT_MS),
      }
    );

    if (!res.ok) {
      const msg = await this.extractSafeXenditError(res, "Gagal memeriksa status invoice Xendit");
      throw new DomainError("VALIDATION_ERROR", msg);
    }

    const raw = (await res.json()) as
      | Array<{ status?: string; amount?: number; paid_amount?: number; paid_at?: string }>
      | { status?: string; amount?: number; paid_amount?: number; paid_at?: string };
    const inv = Array.isArray(raw) ? raw[0] : raw;
    if (!inv) {
      return { status: "PENDING" };
    }

    const st = (inv.status || "").toUpperCase();
    if (st === "PAID" || st === "SETTLED") {
      const paidAmount =
        typeof inv.paid_amount === "number"
          ? inv.paid_amount
          : typeof inv.amount === "number"
          ? inv.amount
          : undefined;
      return {
        status: "PAID",
        amount: paidAmount,
        paidAt:
          inv.paid_at && !Number.isNaN(Date.parse(inv.paid_at))
            ? new Date(inv.paid_at)
            : undefined,
      };
    }
    if (st === "EXPIRED") {
      return { status: "EXPIRED" };
    }
    if (st === "FAILED") {
      return { status: "FAILED" };
    }
    return { status: "PENDING" };
  }

  verifyWebhookSignature(params: {
    rawBody: string;
    headers: Headers | Record<string, string | null | undefined>;
  }): boolean {
    const provided = readHeader(params.headers, "x-callback-token").trim();
    if (!this.webhookToken || !provided) {
      return false;
    }
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(this.webhookToken, "utf8");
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

    const eventType =
      (typeof body.event === "string" && body.event.trim()) || "xendit.webhook";

    // 1. Payout webhook (`payout.succeeded` / `payout.failed`)
    if (eventType === "payout.succeeded" || eventType === "payout.failed") {
      const externalId =
        (typeof dataObj.reference_id === "string" && dataObj.reference_id.trim()) ||
        (typeof body.reference_id === "string" && body.reference_id.trim()) ||
        (typeof body.external_id === "string" && body.external_id.trim()) ||
        "";
      const eventId =
        (typeof body.id === "string" && body.id.trim()) ||
        (typeof dataObj.id === "string" && dataObj.id.trim()) ||
        (externalId ? `${eventType}:${externalId}` : "");

      if (!eventId || !externalId) {
        throw new DomainError("VALIDATION_ERROR", "Payload webhook payout Xendit tidak lengkap.");
      }

      const rawReason =
        (typeof dataObj.failure_reason === "string" && dataObj.failure_reason) ||
        (typeof dataObj.failure_code === "string" && dataObj.failure_code) ||
        (typeof body.failure_code === "string" && body.failure_code) ||
        null;

      return {
        provider: this.providerName,
        eventId,
        eventType,
        targetType: "PAYOUT",
        externalId,
        status: eventType === "payout.succeeded" ? "SUCCEEDED" : "FAILED",
        amount: typeof dataObj.amount === "number" ? dataObj.amount : undefined,
        failureReason: rawReason ? sanitizeGatewayErrorText(rawReason) : null,
      };
    }

    // 2. Pembayaran masuk: QRIS (`qr.payment`) atau Invoice (`PAID`/`EXPIRED`)
    const externalId =
      (typeof dataObj.external_id === "string" && dataObj.external_id.trim()) ||
      (typeof dataObj.reference_id === "string" && dataObj.reference_id.trim()) ||
      (typeof dataObj.qr_id === "string" && dataObj.qr_id.trim()) ||
      (typeof body.external_id === "string" && body.external_id.trim()) ||
      "";
    const rawStatus =
      (typeof dataObj.status === "string" && dataObj.status.toUpperCase()) ||
      (typeof body.status === "string" && body.status.toUpperCase()) ||
      "";
    const eventId =
      (typeof body.id === "string" && body.id.trim()) ||
      (typeof dataObj.id === "string" && dataObj.id.trim()) ||
      (externalId ? `xnd_${externalId}_${rawStatus || eventType}` : "");

    if (!eventId || !externalId) {
      throw new DomainError("VALIDATION_ERROR", "Payload webhook Xendit tidak lengkap.");
    }

    let status: ParsedPaymentWebhookEvent["status"] = "IGNORED";
    if (eventType === "qr.payment") {
      if (rawStatus === "COMPLETED" || rawStatus === "SUCCEEDED" || rawStatus === "PAID") {
        status = "PAID";
      } else if (rawStatus === "EXPIRED") {
        status = "EXPIRED";
      } else if (rawStatus === "FAILED") {
        status = "FAILED";
      }
    } else if (rawStatus === "PAID" || rawStatus === "SETTLED") {
      status = "PAID";
    } else if (rawStatus === "EXPIRED") {
      status = "EXPIRED";
    } else if (rawStatus === "FAILED") {
      status = "FAILED";
    }

    const amount =
      typeof body.paid_amount === "number"
        ? body.paid_amount
        : typeof dataObj.amount === "number"
        ? dataObj.amount
        : typeof body.amount === "number"
        ? body.amount
        : undefined;

    const paidAtRaw =
      (typeof body.paid_at === "string" && body.paid_at) ||
      (typeof dataObj.created === "string" && dataObj.created) ||
      undefined;

    return {
      provider: this.providerName,
      eventId,
      eventType,
      targetType: "PAYMENT",
      externalId,
      status,
      amount,
      paidAt: paidAtRaw && !Number.isNaN(Date.parse(paidAtRaw)) ? new Date(paidAtRaw) : undefined,
    };
  }

  async createPayout(
    input: CreateGatewayPayoutInput
  ): Promise<CreateGatewayPayoutResult> {
    assertAllowedPayoutChannel(input.channel);
    const channelCode = XENDIT_PAYOUT_CHANNEL_CODES[input.channel];

    const res = await fetch(`${XENDIT_BASE_URL}/v2/payouts`, {
      method: "POST",
      headers: this.buildHeaders(`payout-${input.transactionId}`),
      signal: AbortSignal.timeout(XENDIT_TIMEOUT_MS),
      body: JSON.stringify({
        reference_id: input.externalId,
        channel_code: channelCode,
        channel_properties: {
          account_number: input.destinationPhone,
          account_holder_name: input.accountHolderName,
        },
        amount: input.amount,
        currency: "IDR",
        description: input.description,
      }),
    });

    if (!res.ok) {
      const safeMsg = await this.extractSafeXenditError(res, "Xendit payout ditolak");
      return {
        provider: this.providerName,
        externalId: input.externalId,
        status: "FAILED",
        failureReason: safeMsg,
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
