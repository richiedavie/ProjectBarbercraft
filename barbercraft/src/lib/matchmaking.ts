/**
 * Pure deterministic calculation helpers for Phase 21:
 * - Capster Reliability Score (0..100) + Cold-Start Mitra Baru (< 3 shifts)
 * - Smart Matchmaking Ranking (40% Skill, 35% Reliability & Rating, 25% Haversine Distance)
 */

export const NEW_PARTNER_MIN_HISTORY = 3;
export const BASE_RELIABILITY_SCORE = 100;
export const NO_SHOW_PENALTY = 15;
export const LATE_CANCEL_PENALTY = 8;
export const COMPLETED_BONUS = 2;
export const FAST_RESPONSE_BONUS = 3;
export const FAST_RESPONSE_MAX_MINUTES = 60;
export const MAX_DISTANCE_SCORE_KM = 25;
export const FAVORITE_CAPSTER_MATCH_BONUS = 15;

export interface ReliabilityScoreInput {
  completedShiftsCount: number;
  noShowCount: number;
  lateCancelCount: number;
  avgResponseMinutes: number | null;
}

export interface ReliabilityScoreOutput {
  reliabilityScore: number;
  totalHistory: number;
  isNewPartner: boolean;
}

export function computeReliabilityScore(
  input: ReliabilityScoreInput
): ReliabilityScoreOutput {
  const completed = Math.max(0, input.completedShiftsCount);
  const noShow = Math.max(0, input.noShowCount);
  const lateCancel = Math.max(0, input.lateCancelCount);
  const totalHistory = completed + noShow + lateCancel;
  const isNewPartner = totalHistory < NEW_PARTNER_MIN_HISTORY;

  let raw =
    BASE_RELIABILITY_SCORE -
    noShow * NO_SHOW_PENALTY -
    lateCancel * LATE_CANCEL_PENALTY +
    completed * COMPLETED_BONUS;

  if (
    input.avgResponseMinutes !== null &&
    input.avgResponseMinutes <= FAST_RESPONSE_MAX_MINUTES
  ) {
    raw += FAST_RESPONSE_BONUS;
  }

  const reliabilityScore = Math.max(0, Math.min(100, Math.round(raw)));

  return {
    reliabilityScore,
    totalHistory,
    isNewPartner,
  };
}

export function computeSkillMatchRatio(
  capsterSkills: string[],
  targetSkills: string[]
): number {
  if (!targetSkills || targetSkills.length === 0) {
    return 1;
  }
  const normalizedCapster = new Set(
    (capsterSkills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const normalizedTarget = targetSkills
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (normalizedTarget.length === 0) return 1;

  let matched = 0;
  for (const skill of normalizedTarget) {
    if (normalizedCapster.has(skill)) matched++;
  }
  return matched / normalizedTarget.length;
}

export function computeDistanceProximityRatio(distanceKm: number | null): number {
  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return 0.5;
  }
  return Math.max(0, Math.min(1, 1 - distanceKm / MAX_DISTANCE_SCORE_KM));
}

/**
 * Skor kecocokan Capster untuk direktori Owner ("Paling Cocok"):
 * - 40% Kecocokan skill
 * - 35% Skor keandalan & rating (60% keandalan + 40% rating)
 * - 25% Kedekatan jarak Haversine
 */
export function computeCapsterMatchScore(params: {
  capsterSkills: string[];
  targetSkills: string[];
  reliabilityScore: number;
  averageRating: number | null;
  distanceKm: number | null;
  isFavorite?: boolean;
}): number {
  const skillRatio = computeSkillMatchRatio(params.capsterSkills, params.targetSkills);
  const reliabilityRatio = Math.max(0, Math.min(1, params.reliabilityScore / 100));
  const ratingRatio =
    params.averageRating !== null
      ? Math.max(0, Math.min(1, params.averageRating / 5))
      : 0.8;
  const trustRatio = reliabilityRatio * 0.6 + ratingRatio * 0.4;
  const distanceRatio = computeDistanceProximityRatio(params.distanceKm);

  const baseTotal = skillRatio * 40 + trustRatio * 35 + distanceRatio * 25;
  const total = Math.min(
    100,
    baseTotal + (params.isFavorite ? FAVORITE_CAPSTER_MATCH_BONUS : 0)
  );
  return Math.round(total * 10) / 10;
}

/**
 * Skor kecocokan Shift untuk feed Capster ("Paling Cocok"):
 * - 40% Kecocokan skill capster terhadap requiredSkills shift
 * - 35% Rating barbershop & keandalan
 * - 25% Kedekatan jarak Haversine
 */
export function computeShiftMatchScore(params: {
  capsterSkills: string[];
  shiftRequiredSkills: string[];
  shopRating: number | null;
  capsterReliabilityScore: number;
  distanceKm: number | null;
}): number {
  const skillRatio = computeSkillMatchRatio(
    params.capsterSkills,
    params.shiftRequiredSkills
  );
  const shopRatingRatio =
    params.shopRating !== null
      ? Math.max(0, Math.min(1, params.shopRating / 5))
      : 0.8;
  const reliabilityRatio = Math.max(
    0,
    Math.min(1, params.capsterReliabilityScore / 100)
  );
  const trustRatio = shopRatingRatio * 0.7 + reliabilityRatio * 0.3;
  const distanceRatio = computeDistanceProximityRatio(params.distanceKm);

  const total = skillRatio * 40 + trustRatio * 35 + distanceRatio * 25;
  return Math.round(total * 10) / 10;
}

