/**
 * Server-side environment configuration helpers for Raapid Barbershop.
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
