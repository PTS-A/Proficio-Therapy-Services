/**
 * Catalight Specialization Restriction Configuration & Enforcement
 *
 * Default allowed specializations: PS, BT, RBT, and BCBA.
 * Editable per-system via Supabase `system_config` (`catalight_lock_config`),
 * allowing administrators to unlock or customize permitted specializations.
 */

export interface CatalightLockConfig {
  lockEnabled: boolean;
  allowedSpecializations: string[];
}

export const DEFAULT_CATALIGHT_LOCK_CONFIG: CatalightLockConfig = {
  lockEnabled: true,
  allowedSpecializations: ['PS', 'BT', 'RBT', 'BCBA'],
};

export const ALL_CATALIGHT_SPECIALIZATION_OPTIONS = [
  'PS',
  'BT',
  'RBT',
  'BCBA',
  'ABA',
  'SLPA',
  'OT',
  'Clinical Director',
] as const;

export const CATALIGHT_RESTRICTION_MESSAGE =
  'Catalight credentialing is available only for PS, BT, RBT, and BCBA specializations.';

export const ALLOWED_CATALIGHT_SPECIALIZATIONS = ['PS', 'BT', 'RBT', 'BCBA'] as const;

export function getCatalightRestrictionMessage(config?: CatalightLockConfig): string {
  if (config && !config.lockEnabled) {
    return 'Catalight specialization restriction lock is currently unlocked (all clinical specializations permitted).';
  }
  const list =
    config?.allowedSpecializations && config.allowedSpecializations.length > 0
      ? config.allowedSpecializations
      : [...ALLOWED_CATALIGHT_SPECIALIZATIONS];
  return `Catalight credentialing is available only for ${list.join(', ')} specializations.`;
}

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
 * Respects dynamic CatalightLockConfig stored in Supabase.
 */
export function isPermittedCatalightSpecialization(
  candidate?: {
    specialization?: string;
    disciplines?: string[];
    providerType?: string;
    credentials?: string;
  },
  config?: CatalightLockConfig
): boolean {
  if (config && config.lockEnabled === false) return true;
  if (!candidate) return false;

  const configuredList =
    config?.allowedSpecializations && config.allowedSpecializations.length > 0
      ? config.allowedSpecializations
      : [...ALLOWED_CATALIGHT_SPECIALIZATIONS];
  const allowedTokens = new Set(configuredList.map((s) => s.trim().toUpperCase()));

  // Map common aliases to configured tokens
  if (allowedTokens.has('BT') || allowedTokens.has('RBT')) {
    allowedTokens.add('BEHAVIOR TECHNICIAN');
    allowedTokens.add('ABA THERAPIST');
  }
  if (allowedTokens.has('RBT')) {
    allowedTokens.add('REGISTERED BEHAVIOR TECHNICIAN');
  }
  if (allowedTokens.has('PS')) {
    allowedTokens.add('PROGRAM SUPERVISOR');
  }

  // 1. Direct specialization check
  const rawSpec = (candidate.specialization || '').trim().toUpperCase();
  if (rawSpec) {
    if (allowedTokens.has(rawSpec)) return true;
    if (allowedTokens.has('BCBA') && rawSpec.includes('BCBA')) return true;
    if (allowedTokens.has('RBT') && (rawSpec.includes('RBT') || rawSpec.includes('REGISTERED BEHAVIOR TECH'))) return true;
    if (allowedTokens.has('BT') && rawSpec.includes('BEHAVIOR TECH')) return true;
    if (allowedTokens.has('PS') && rawSpec.includes('PROGRAM SUP')) return true;
    if (allowedTokens.has('SLP') && rawSpec.includes('SLP')) return true;
    if (allowedTokens.has('OT') && (rawSpec === 'OT' || rawSpec.includes('OTR'))) return true;
    if (['SLP', 'SLPA', 'OT', 'OTR/L', 'COTA', 'CLINICAL DIRECTOR', 'SPEECH', 'ADMIN'].includes(rawSpec)) {
      return false;
    }
  }

  // 2. Candidate providerType check
  const rawType = (candidate.providerType || '').trim().toUpperCase();
  if (rawType) {
    if (allowedTokens.has(rawType)) return true;
    if (rawType === 'RBT' && (allowedTokens.has('RBT') || allowedTokens.has('BT'))) return true;
    if (rawType === 'BT' && (allowedTokens.has('BT') || allowedTokens.has('RBT'))) return true;
    if (rawType === 'BCBA' && allowedTokens.has('BCBA')) return true;
    if ((rawType === 'ABA THERAPIST' || rawType.includes('BEHAVIOR TECH')) && (allowedTokens.has('BT') || allowedTokens.has('RBT'))) {
      return true;
    }
    if (['SLP', 'SLPA', 'OTR/L', 'COTA', 'CLINICAL DIRECTOR', 'BILLING CLINICIAN'].includes(rawType)) {
      return false;
    }
  }

  // 3. Candidate disciplines check
  const discs = (candidate.disciplines || []).map((d) => d.trim().toUpperCase());
  for (const d of discs) {
    if (allowedTokens.has(d)) return true;
    if (
      d === 'ABA' &&
      (allowedTokens.has('BCBA') || allowedTokens.has('BT') || allowedTokens.has('RBT') || allowedTokens.has('PS') || allowedTokens.has('ABA')) &&
      !rawSpec.includes('SLP') &&
      !rawSpec.includes('OT')
    ) {
      return true;
    }
    if (d === 'SPEECH' && (allowedTokens.has('SLP') || allowedTokens.has('SLPA'))) return true;
    if (d === 'OT' && (allowedTokens.has('OT') || allowedTokens.has('OTR/L') || allowedTokens.has('COTA'))) return true;
  }

  // 4. Candidate credentials check
  const rawCreds = (candidate.credentials || '').trim().toUpperCase();
  if (rawCreds) {
    if (allowedTokens.has('BCBA') && rawCreds.includes('BCBA')) return true;
    if ((allowedTokens.has('RBT') || allowedTokens.has('BT')) && (rawCreds.includes('RBT') || rawCreds === 'BT')) return true;
    if (allowedTokens.has('PS') && rawCreds === 'PS') return true;
    if (allowedTokens.has('SLP') && rawCreds.includes('SLP')) return true;
    if ((allowedTokens.has('OT') || allowedTokens.has('OTR/L')) && rawCreds.includes('OT')) return true;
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
  },
  config?: CatalightLockConfig
): { isEligible: boolean; errorMessage?: string } {
  if (!payerNameOrId || !isCatalightPayer(payerNameOrId)) {
    return { isEligible: true };
  }

  const eligible = isPermittedCatalightSpecialization(clinician, config);
  if (!eligible) {
    return {
      isEligible: false,
      errorMessage: getCatalightRestrictionMessage(config),
    };
  }

  return { isEligible: true };
}
