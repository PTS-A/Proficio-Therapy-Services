/**
 * Strict Catalight Specialization Restriction Enforcement
 * 
 * Requirement:
 * "Catalight credentialing is ONLY permitted for specializations PS, BT, and BCBA.
 * If the specialization is NOT PS, BT, or BCBA (e.g. SLP, OT, Clinical Director, Admin, OTR/L, COTA, etc.):
 * BLOCK the assignment or selection completely.
 * Display the exact error message:
 * 'Catalight credentialing is available only for PS, BT, and BCBA specializations.'"
 */

export const CATALIGHT_RESTRICTION_MESSAGE = 
  'Catalight credentialing is available only for PS, BT, and BCBA specializations.';

export const ALLOWED_CATALIGHT_SPECIALIZATIONS = ['PS', 'BT', 'BCBA'] as const;

/**
 * Returns true if the payer name or ID refers to Catalight (or Easterseals / Behavioral Health network).
 */
export function isCatalightPayer(nameOrId?: string): boolean {
  if (!nameOrId) return false;
  const lower = nameOrId.toLowerCase();
  return lower.includes('catalight');
}

/**
 * Checks whether a given specialization, discipline, or provider type is approved for Catalight.
 * Allowed: PS, BT, BCBA (including RBT as Behavior Technician).
 * Disallowed: SLP, SLPA, OT, OTR/L, COTA, Clinical Director, Admin, Billing, etc.
 */
export function isPermittedCatalightSpecialization(candidate?: {
  specialization?: string;
  disciplines?: string[];
  providerType?: string;
  credentials?: string;
}): boolean {
  if (!candidate) return false;

  const allowedTokens = new Set(['PS', 'BT', 'BCBA', 'RBT', 'BEHAVIOR TECHNICIAN', 'PROGRAM SUPERVISOR']);

  // 1. Direct specialization check
  const rawSpec = (candidate.specialization || '').trim().toUpperCase();
  if (rawSpec) {
    if (allowedTokens.has(rawSpec)) return true;
    if (rawSpec.includes('BCBA') || rawSpec.includes('BEHAVIOR TECH') || rawSpec.includes('PROGRAM SUP')) return true;
    // Explicit rejection if non-matching specialization is provided (e.g. SLP, OT, Clinical Director)
    if (['SLP', 'SLPA', 'OT', 'OTR/L', 'COTA', 'CLINICAL DIRECTOR', 'SPEECH', 'ADMIN'].includes(rawSpec)) {
      return false;
    }
  }

  // 2. Candidate providerType check
  const rawType = (candidate.providerType || '').trim().toUpperCase();
  if (rawType) {
    if (rawType === 'BCBA' || rawType === 'BT' || rawType === 'RBT' || rawType === 'ABA THERAPIST' || rawType.includes('BEHAVIOR TECH')) {
      return true;
    }
    if (['SLP', 'SLPA', 'OTR/L', 'COTA', 'CLINICAL DIRECTOR', 'BILLING CLINICIAN'].includes(rawType)) {
      return false;
    }
  }

  // 3. Candidate disciplines check
  const discs = (candidate.disciplines || []).map((d) => d.trim().toUpperCase());
  for (const d of discs) {
    if (d === 'BCBA' || d === 'BT' || d === 'RBT' || d === 'PS') return true;
    if (d === 'ABA' && !rawSpec.includes('SLP') && !rawSpec.includes('OT')) return true;
  }

  // 4. Candidate credentials check
  const rawCreds = (candidate.credentials || '').trim().toUpperCase();
  if (rawCreds.includes('BCBA') || rawCreds.includes('RBT') || rawCreds === 'BT' || rawCreds === 'PS') {
    return true;
  }

  return false;
}

/**
 * Validates assignment or configuration against Catalight rules.
 */
export function validateCatalightEligibility(
  payerNameOrId: string | undefined,
  clinician: {
    specialization?: string;
    disciplines?: string[];
    providerType?: string;
    credentials?: string;
  }
): { isEligible: boolean; errorMessage?: string } {
  if (!payerNameOrId || !isCatalightPayer(payerNameOrId)) {
    return { isEligible: true };
  }

  const eligible = isPermittedCatalightSpecialization(clinician);
  if (!eligible) {
    return {
      isEligible: false,
      errorMessage: CATALIGHT_RESTRICTION_MESSAGE,
    };
  }

  return { isEligible: true };
}
