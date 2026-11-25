import { prisma } from "@/lib/prisma";
import type { Prisma, AuditAction } from "@prisma/client";

export type PrismaTransaction = Prisma.TransactionClient;

export interface RecordAuditLogParams {
  actorId: string;
  action: AuditAction;
  entityType: "USER" | "REVIEW" | "REPORT" | "BOOKING" | "MEDIA" | "KYC";
  entityId: string;
  metadata: Record<string, unknown>;
}

/**
 * Filter metadata agar tidak memuat informasi sensitif
 * seperti password, token, nomor telepon/whatsapp, nomor rekening.
 */
function sanitizeMetadata(data: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  const forbiddenKeys = ["password", "token", "phone", "wa", "whatsapp", "accountNumber", "rekening", "secret"];

  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (forbiddenKeys.some((f) => lowerKey.includes(f))) {
      continue;
    }
    sanitized[key] = value;
  }
  return sanitized;
}

/**
 * Mencatat log audit dalam transaksi yang sama.
 * Wajib berhasil bersamaan dengan operasi bisnis.
 */
export async function recordAuditLog(
  params: RecordAuditLogParams,
  tx?: PrismaTransaction
) {
  const client = tx || prisma;

  return await client.auditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: sanitizeMetadata(params.metadata) as Prisma.InputJsonValue,
    },
  });
}

