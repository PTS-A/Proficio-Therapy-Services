/**
 * Authoritative Insurance Eligibility Catalog & Mappings
 * Source of truth: "Insurance details - ABA (CA and UT).csv"
 * Combining: Entity + Discipline/Service Line + State + Insurance Provider
 */

export interface AuthoritativeEligibilityItem {
  payerName: string;
  discipline: 'ABA' | 'Speech' | 'OT';
  state: 'CA' | 'UT';
  entityHint?: 'AGES' | 'PSTG' | 'CPTS';
}

export const AUTHORITATIVE_INSURANCE_ELIGIBILITY: AuthoritativeEligibilityItem[] = [
  // -------------------------------------------------------------
  // 1. ABA – California (CA)
  // -------------------------------------------------------------
  { payerName: 'Aetna CA', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Blue Shield of California', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Magellan', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Anthem', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Valley Health Plan', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Select Health', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'UHC', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Santa Clara Family Health Plan', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Tricare', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Medi-Cal (Pave)', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Anthem Medi-Cal', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Health Plan of San Mateo', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Contra Costa Health Plan', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Alameda Alliance for Health', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Partnership HealthPlan of California', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Catalight', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },
  { payerName: 'Carelon', discipline: 'ABA', state: 'CA', entityHint: 'AGES' },

  // -------------------------------------------------------------
  // 2. ABA – Utah (UT)
  // -------------------------------------------------------------
  { payerName: 'Select Health', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'University of Utah', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Molina Utah', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'UHC', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Cigna', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Aetna UT', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Tricare', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Magellan', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },
  { payerName: 'Medicaid UT', discipline: 'ABA', state: 'UT', entityHint: 'AGES' },

  // -------------------------------------------------------------
  // 3. PSTG – California (CA) (Speech)
  // -------------------------------------------------------------
  { payerName: 'California', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Aetna Preferred Therapy', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Cigna', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Blue Shield of California', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Anthem', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Valley Health Plan', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Select Health', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'UHC', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Santa Clara Family Health Plan', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'TriWest', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Medi-Cal (Pave)', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Health Plan of San Mateo', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Contra Costa Health Plan', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Partnership HealthPlan of California', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Sutter Health', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Health Plan of San Joaquin', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Vivant Health', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'ASH', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Hill Physicians Group', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'Alameda Alliance', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },
  { payerName: 'CHCN', discipline: 'Speech', state: 'CA', entityHint: 'PSTG' },

  // -------------------------------------------------------------
  // 4. PSTG – Utah (UT) (Speech)
  // -------------------------------------------------------------
  { payerName: 'UT Medicaid', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'Molina UT', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'University of UT', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'Regence of UT', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'Aetna (Western Rehab)', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'Cigna', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'Select Health', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },
  { payerName: 'UHC', discipline: 'Speech', state: 'UT', entityHint: 'PSTG' },

  // -------------------------------------------------------------
  // 5. CPTS – California (CA) (OT / ABA / Multi)
  // -------------------------------------------------------------
  { payerName: 'Aetna Preferred Therapy', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Cigna/ASH', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Blue Shield of California', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Anthem', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Valley Health Plan', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'UHC', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Santa Clara Family Health Plan', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'TriWest', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Medi-Cal', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Health Plan of San Mateo', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Contra Costa Health Plan', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Partnership HealthPlan of California', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Sutter Health', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Vivant Health', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Hill Physicians Group', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'Alameda Alliance', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },
  { payerName: 'CHCN', discipline: 'OT', state: 'CA', entityHint: 'CPTS' },

  // -------------------------------------------------------------
  // 6. CPTS – Utah (UT) (OT / Multi)
  // -------------------------------------------------------------
  { payerName: 'Aetna UT', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'Cigna/ASH', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'Regence of UT', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'Select Health', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'Molina UT', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'UT Medicaid', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
  { payerName: 'University of UT', discipline: 'OT', state: 'UT', entityHint: 'CPTS' },
];

/**
 * Filter the authoritative insurance list based on selections:
 * - entities: array of entity IDs or hints ('ent-1', 'ent-pstg-inc', 'ent-3', etc.)
 * - disciplines: array of disciplines ('ABA', 'Speech', 'OT', 'BCBA', 'BT', 'SLP', etc.)
 * - states: array of states ('CA', 'UT')
 */
export function getEligibleInsuranceNames(params: {
  entityIds?: string[];
  disciplines?: string[];
  states?: string[];
  entityAssignedPayers?: Record<string, string[]>; // entityId -> payerNames or IDs
}): string[] {
  const { entityIds = [], disciplines = [], states = [], entityAssignedPayers = {} } = params;

  // Normalize disciplines
  const normDiscs = disciplines.map((d) => {
    if (d === 'BCBA' || d === 'BT' || d === 'RBT' || d === 'PS') return 'ABA';
    if (d === 'SLP') return 'Speech';
    return d;
  });

  // Normalize entity IDs to hints
  const entityHints: string[] = [];
  entityIds.forEach((id) => {
    if (id === 'ent-1' || id.toLowerCase().includes('ages')) entityHints.push('AGES');
    if (id === 'ent-pstg-inc' || id === 'ent-2' || id.toLowerCase().includes('speech') || id.toLowerCase().includes('pstg')) entityHints.push('PSTG');
    if (id === 'ent-3' || id.toLowerCase().includes('child') || id.toLowerCase().includes('cpts')) entityHints.push('CPTS');
  });

  // Filter the authoritative list
  const matched = AUTHORITATIVE_INSURANCE_ELIGIBILITY.filter((item) => {
    // 1. Discipline check
    if (normDiscs.length > 0 && !normDiscs.includes(item.discipline)) {
      return false;
    }

    // 2. State check
    if (states.length > 0 && !states.includes(item.state)) {
      return false;
    }

    // 3. Entity check (union across selected entities)
    if (entityHints.length > 0 && item.entityHint && !entityHints.includes(item.entityHint)) {
      return false;
    }

    return true;
  });

  // Unique names preserving exact case
  const namesSet = new Set<string>();
  matched.forEach((m) => namesSet.add(m.payerName));

  // If specific entities have assigned payers configured in Supabase, intersect/union
  if (entityIds.length > 0 && Object.keys(entityAssignedPayers).length > 0) {
    const configuredNames = new Set<string>();
    entityIds.forEach((eid) => {
      const assigned = entityAssignedPayers[eid];
      if (Array.isArray(assigned) && assigned.length > 0) {
        assigned.forEach((n) => configuredNames.add(n));
      }
    });

    if (configuredNames.size > 0) {
      // Return intersection if configured, else fallback to authoritative
      const filtered = Array.from(namesSet).filter((n) => configuredNames.has(n));
      if (filtered.length > 0) return filtered;
    }
  }

  return Array.from(namesSet);
}
