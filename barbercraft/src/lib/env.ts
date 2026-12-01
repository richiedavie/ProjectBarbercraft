/**
 * Server-side environment configuration & production validation helpers for Raapid Barbershop.
 */

export function isEscrowEnabledEnv(): boolean {
  return process.env.ESCROW_ENABLED === "true";
}

export function getPlatformFeePercent(): number {
  const raw = process.env.PLATFORM_FEE_PERCENT;
  if (raw === undefined || raw.trim() === "") {
    return 5;
  }
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return parsed;
}

export function isCounterOfferAllowed(): boolean {
  return process.env.ALLOW_COUNTER_OFFER !== "false";
}

const REQUIRED_PRODUCTION_VARS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "CRON_SECRET",
  "PAYOUT_ENCRYPTION_KEY",
] as const;

const REQUIRED_XENDIT_ESCROW_VARS = [
  "XENDIT_SECRET_KEY",
  "XENDIT_WEBHOOK_TOKEN",
] as const;

/**
 * Validasi environment variable wajib untuk runtime production.
 * - Selalu mewajibkan: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, CRON_SECRET, PAYOUT_ENCRYPTION_KEY.
 * - Hanya mewajibkan XENDIT_SECRET_KEY & XENDIT_WEBHOOK_TOKEN jika ESCROW_ENABLED === "true".
 */
export function validateProductionEnv(
  env: Record<string, string | undefined> = process.env
): { valid: true } {
  const missing: string[] = [];

  for (const key of REQUIRED_PRODUCTION_VARS) {
    const val = env[key];
    if (!val || val.trim() === "") {
      missing.push(key);
    }
  }

  if (env.ESCROW_ENABLED === "true") {
    for (const key of REQUIRED_XENDIT_ESCROW_VARS) {
      const val = env[key];
      if (!val || val.trim() === "") {
        missing.push(key);
      }
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Konfigurasi environment produksi tidak lengkap. Variabel wajib belum disetel: ${missing.join(", ")}`
    );
  }

  return { valid: true };
}

/**
 * Dipanggil saat runtime server start (di luar fase `next build` dan di luar Vitest).
 */
export function assertProductionEnvOnBoot(): void {
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.VITEST) return;

  validateProductionEnv(process.env);
}
