/**
 * Server-side environment configuration & production validation helpers for Raapid Barbershop.
 */

export function isCounterOfferAllowed(): boolean {
  return process.env.ALLOW_COUNTER_OFFER !== "false";
}

const REQUIRED_PRODUCTION_VARS = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "CRON_SECRET",
] as const;

/**
 * Validasi environment variable wajib untuk runtime production.
 * Mewajibkan: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, CRON_SECRET.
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
