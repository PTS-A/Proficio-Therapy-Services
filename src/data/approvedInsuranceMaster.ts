/**
 * Approved Insurance Master Catalog
 * Derived directly from authoritative CSV: "Insurance details - ABA (CA and UT).csv"
 * Single Source of Truth for Approved Insurance Payers and State/Discipline Eligibility.
 */

import { Payer } from "../types/index";

export interface ApprovedCsvRow {
  insurance: string;
  discipline: "ABA" | "Speech" | "OT";
  state: "CA" | "UT";
}

export const APPROVED_CSV_ROWS: ApprovedCsvRow[] = [
  {
    "insurance": "Aetna CA",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Blue Shield of California",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Magellan",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Anthem",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Valley Health Plan",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Select Health",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "UHC",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Santa Clara Family Health Plan",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Tricare",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Medi-Cal (Pave)",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Anthem Medi-Cal",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Health Plan of San Mateo",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Contra Costa Health Plan",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Alameda Alliance for Health",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Partnership HealthPlan of California",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Catalight",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Carelon",
    "discipline": "ABA",
    "state": "CA"
  },
  {
    "insurance": "Select Health",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "University of Utah",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Molina Utah",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "UHC",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Cigna",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Aetna UT",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Tricare",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Magellan",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "Medicaid UT",
    "discipline": "ABA",
    "state": "UT"
  },
  {
    "insurance": "California",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Aetna Preferred Therapy",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Cigna",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Blue Shield of California",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Anthem",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Valley Health Plan",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Select Health",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "UHC",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Santa Clara Family Health Plan",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "TriWest",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Medi-Cal (Pave)",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Health Plan of San Mateo",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Contra Costa Health Plan",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Partnership HealthPlan of California",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Sutter Health",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Health Plan of San Joaquin",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Vivant Health",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "ASH",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Hill Physicians Group",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "Alameda Alliance",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "CHCN",
    "discipline": "Speech",
    "state": "CA"
  },
  {
    "insurance": "UT Medicaid",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Molina UT",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "University of UT",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Regence of UT",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Aetna (Western Rehab)",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Cigna",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Select Health",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "UHC",
    "discipline": "Speech",
    "state": "UT"
  },
  {
    "insurance": "Aetna Preferred Therapy",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Cigna/ASH",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Blue Shield of California",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Anthem",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Valley Health Plan",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "UHC",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Santa Clara Family Health Plan",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "TriWest",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Medi-Cal",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Health Plan of San Mateo",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Contra Costa Health Plan",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Partnership HealthPlan of California",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Sutter Health",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Vivant Health",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Hill Physicians Group",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Alameda Alliance",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "CHCN",
    "discipline": "OT",
    "state": "CA"
  },
  {
    "insurance": "Aetna UT",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "Cigna/ASH",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "Regence of UT",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "Select Health",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "Molina UT",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "UT Medicaid",
    "discipline": "OT",
    "state": "UT"
  },
  {
    "insurance": "University of UT",
    "discipline": "OT",
    "state": "UT"
  }
];

export const APPROVED_INSURANCE_NAMES: string[] = [
  "Aetna CA",
  "Blue Shield of California",
  "Magellan",
  "Anthem",
  "Valley Health Plan",
  "Select Health",
  "UHC",
  "Santa Clara Family Health Plan",
  "Tricare",
  "Medi-Cal (Pave)",
  "Anthem Medi-Cal",
  "Health Plan of San Mateo",
  "Contra Costa Health Plan",
  "Alameda Alliance for Health",
  "Partnership HealthPlan of California",
  "Catalight",
  "Carelon",
  "University of Utah",
  "Molina Utah",
  "Cigna",
  "Aetna UT",
  "Medicaid UT",
  "California",
  "Aetna Preferred Therapy",
  "TriWest",
  "Sutter Health",
  "Health Plan of San Joaquin",
  "Vivant Health",
  "ASH",
  "Hill Physicians Group",
  "Alameda Alliance",
  "CHCN",
  "UT Medicaid",
  "Molina UT",
  "University of UT",
  "Regence of UT",
  "Aetna (Western Rehab)",
  "Cigna/ASH",
  "Medi-Cal"
];

const approvedNamesSet = new Set(APPROVED_INSURANCE_NAMES.map((n) => n.toLowerCase().trim()));
const approvedIdsSet = new Set(["pyr-aetna","pyr-bsc","pyr-magellan","pyr-anthem","pyr-vhp","pyr-selecthealth","pyr-uhc","pyr-scfhp","pyr-tricare","pyr-medical-pave","pyr-anthem-medical","pyr-hpsm","pyr-contra-costa","pyr-alameda-alliance","pyr-partnership","pyr-catalight","pyr-carelon","pyr-u-of-utah","pyr-molina-ut","pyr-cigna","pyr-aetna-ut","pyr-medicaid-ut","pyr-california-medi","pyr-aetna-pref-therapy","pyr-triwest","pyr-sutter-health","pyr-hpsj","pyr-vivant-health","pyr-ash","pyr-hill-physicians","pyr-alameda-alliance-sp","pyr-chcn","pyr-utmedicaid","pyr-molina-ut-sp","pyr-univ-of-ut-sp","pyr-regenceut","pyr-aetna-western-rehab","pyr-cigna-ash","pyr-medical"].map(id => id.toLowerCase()));

export function isApprovedInsurancePayer(nameOrId?: string): boolean {
  if (!nameOrId) return false;
  const clean = nameOrId.toLowerCase().trim();
  if (approvedNamesSet.has(clean) || approvedIdsSet.has(clean)) return true;
  // Check without pyr- slug prefix
  const unslug = clean.replace(/^pyr-/, "").replace(/-/g, " ");
  return Array.from(approvedNamesSet).some((an) => an === clean || an === unslug || clean.includes(an));
}

export function matchApprovedPayerName(rawName?: string): string | null {
  if (!rawName) return null;
  const clean = rawName.toLowerCase().trim();
  for (const approved of APPROVED_INSURANCE_NAMES) {
    if (approved.toLowerCase() === clean) return approved;
  }
  for (const approved of APPROVED_INSURANCE_NAMES) {
    if (clean.includes(approved.toLowerCase()) || approved.toLowerCase().includes(clean)) {
      return approved;
    }
  }
  return null;
}

export const APPROVED_INSURANCE_PAYERS: Payer[] = [
  {
    "id": "pyr-aetna",
    "name": "Aetna CA",
    "code": "PAYER-AETNA",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-aetna-portal-main",
        "name": "Aetna CA Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-aetna-portal-prov",
        "name": "Aetna CA Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-aetna-portal-cred",
        "name": "Aetna CA Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-aetna-portal-claims",
        "name": "Aetna CA Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-aetna-1",
        "name": "Aetna CA Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@aetna.com",
        "phone": "(800) 555-001",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@aetna.com"
        ],
        "additionalPhones": [
          "(888) 555-0101"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-aetna-ca-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-aetna-init",
        "payerId": "pyr-aetna",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.992Z"
      }
    ]
  },
  {
    "id": "pyr-bsc",
    "name": "Blue Shield of California",
    "code": "PAYER-BSC",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.blueshieldca.com/provider",
    "portals": [
      {
        "id": "pyr-bsc-portal-main",
        "name": "Blue Shield of California Main Portal",
        "category": "Main Portal",
        "url": "https://www.blueshieldca.com/provider"
      },
      {
        "id": "pyr-bsc-portal-prov",
        "name": "Blue Shield of California Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.blueshieldca.com/provider/providers"
      },
      {
        "id": "pyr-bsc-portal-cred",
        "name": "Blue Shield of California Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.blueshieldca.com/provider/credentialing"
      },
      {
        "id": "pyr-bsc-portal-claims",
        "name": "Blue Shield of California Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.blueshieldca.com/provider/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-bsc-1",
        "name": "Blue Shield of California Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@bsc.com",
        "phone": "(800) 555-002",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@bsc.com"
        ],
        "additionalPhones": [
          "(888) 555-0102"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.blueshieldca.com/provider. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-blue-shield-of-california-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-blue-shield-of-california-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-blue-shield-of-california-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-bsc-init",
        "payerId": "pyr-bsc",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.992Z"
      }
    ]
  },
  {
    "id": "pyr-magellan",
    "name": "Magellan",
    "code": "PAYER-MAGELLAN",
    "type": "Network",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA",
      "UT"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.magellanprovider.com",
    "portals": [
      {
        "id": "pyr-magellan-portal-main",
        "name": "Magellan Main Portal",
        "category": "Main Portal",
        "url": "https://www.magellanprovider.com"
      },
      {
        "id": "pyr-magellan-portal-prov",
        "name": "Magellan Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.magellanprovider.com/providers"
      },
      {
        "id": "pyr-magellan-portal-cred",
        "name": "Magellan Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.magellanprovider.com/credentialing"
      },
      {
        "id": "pyr-magellan-portal-claims",
        "name": "Magellan Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.magellanprovider.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-magellan-1",
        "name": "Magellan Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@magellan.com",
        "phone": "(800) 555-003",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@magellan.com"
        ],
        "additionalPhones": [
          "(888) 555-0103"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.magellanprovider.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-magellan-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-magellan-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-magellan-init",
        "payerId": "pyr-magellan",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.992Z"
      }
    ]
  },
  {
    "id": "pyr-anthem",
    "name": "Anthem",
    "code": "PAYER-ANTHEM",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-anthem-portal-main",
        "name": "Anthem Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-anthem-portal-prov",
        "name": "Anthem Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-anthem-portal-cred",
        "name": "Anthem Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-anthem-portal-claims",
        "name": "Anthem Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-anthem-1",
        "name": "Anthem Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@anthem.com",
        "phone": "(800) 555-004",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@anthem.com"
        ],
        "additionalPhones": [
          "(888) 555-0104"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-anthem-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-anthem-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-anthem-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-anthem-init",
        "payerId": "pyr-anthem",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.992Z"
      }
    ]
  },
  {
    "id": "pyr-vhp",
    "name": "Valley Health Plan",
    "code": "PAYER-VHP",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-vhp-portal-main",
        "name": "Valley Health Plan Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-vhp-portal-prov",
        "name": "Valley Health Plan Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-vhp-portal-cred",
        "name": "Valley Health Plan Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-vhp-portal-claims",
        "name": "Valley Health Plan Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-vhp-1",
        "name": "Valley Health Plan Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@vhp.com",
        "phone": "(800) 555-005",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@vhp.com"
        ],
        "additionalPhones": [
          "(888) 555-0105"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-valley-health-plan-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-valley-health-plan-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-valley-health-plan-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-vhp-init",
        "payerId": "pyr-vhp",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-selecthealth",
    "name": "Select Health",
    "code": "PAYER-SELECTHEALTH",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA",
      "UT"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://selecthealth.org/providers",
    "portals": [
      {
        "id": "pyr-selecthealth-portal-main",
        "name": "Select Health Main Portal",
        "category": "Main Portal",
        "url": "https://selecthealth.org/providers"
      },
      {
        "id": "pyr-selecthealth-portal-prov",
        "name": "Select Health Provider Portal",
        "category": "Provider Portal",
        "url": "https://selecthealth.org/providers/providers"
      },
      {
        "id": "pyr-selecthealth-portal-cred",
        "name": "Select Health Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://selecthealth.org/providers/credentialing"
      },
      {
        "id": "pyr-selecthealth-portal-claims",
        "name": "Select Health Claims Portal",
        "category": "Claims Portal",
        "url": "https://selecthealth.org/providers/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-selecthealth-1",
        "name": "Select Health Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@selecthealth.com",
        "phone": "(800) 555-006",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@selecthealth.com"
        ],
        "additionalPhones": [
          "(888) 555-0106"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://selecthealth.org/providers. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-select-health-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-select-health-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-select-health-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-select-health-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-select-health-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-selecthealth-init",
        "payerId": "pyr-selecthealth",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-uhc",
    "name": "UHC",
    "code": "PAYER-UHC",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA",
      "UT"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.uhcprovider.com",
    "portals": [
      {
        "id": "pyr-uhc-portal-main",
        "name": "UHC Main Portal",
        "category": "Main Portal",
        "url": "https://www.uhcprovider.com"
      },
      {
        "id": "pyr-uhc-portal-prov",
        "name": "UHC Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.uhcprovider.com/providers"
      },
      {
        "id": "pyr-uhc-portal-cred",
        "name": "UHC Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.uhcprovider.com/credentialing"
      },
      {
        "id": "pyr-uhc-portal-claims",
        "name": "UHC Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.uhcprovider.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-uhc-1",
        "name": "UHC Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@uhc.com",
        "phone": "(800) 555-007",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@uhc.com"
        ],
        "additionalPhones": [
          "(888) 555-0107"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.uhcprovider.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-uhc-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-uhc-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-uhc-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-uhc-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-uhc-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-uhc-init",
        "payerId": "pyr-uhc",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-scfhp",
    "name": "Santa Clara Family Health Plan",
    "code": "PAYER-SCFHP",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-scfhp-portal-main",
        "name": "Santa Clara Family Health Plan Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-scfhp-portal-prov",
        "name": "Santa Clara Family Health Plan Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-scfhp-portal-cred",
        "name": "Santa Clara Family Health Plan Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-scfhp-portal-claims",
        "name": "Santa Clara Family Health Plan Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-scfhp-1",
        "name": "Santa Clara Family Health Plan Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@scfhp.com",
        "phone": "(800) 555-008",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@scfhp.com"
        ],
        "additionalPhones": [
          "(888) 555-0108"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-santa-clara-family-health-plan-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-santa-clara-family-health-plan-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-santa-clara-family-health-plan-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-scfhp-init",
        "payerId": "pyr-scfhp",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-tricare",
    "name": "Tricare",
    "code": "PAYER-TRICARE",
    "type": "Government",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA",
      "UT"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.mytricare.com",
    "portals": [
      {
        "id": "pyr-tricare-portal-main",
        "name": "Tricare Main Portal",
        "category": "Main Portal",
        "url": "https://www.mytricare.com"
      },
      {
        "id": "pyr-tricare-portal-prov",
        "name": "Tricare Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.mytricare.com/providers"
      },
      {
        "id": "pyr-tricare-portal-cred",
        "name": "Tricare Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.mytricare.com/credentialing"
      },
      {
        "id": "pyr-tricare-portal-claims",
        "name": "Tricare Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.mytricare.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-tricare-1",
        "name": "Tricare Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@tricare.com",
        "phone": "(800) 555-009",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@tricare.com"
        ],
        "additionalPhones": [
          "(888) 555-0109"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.mytricare.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-tricare-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-tricare-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-tricare-init",
        "payerId": "pyr-tricare",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-medical-pave",
    "name": "Medi-Cal (Pave)",
    "code": "PAYER-MEDICAL-PAVE",
    "type": "Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc"
    ],
    "portalUrl": "https://www.medi-cal.ca.gov",
    "portals": [
      {
        "id": "pyr-medical-pave-portal-main",
        "name": "Medi-Cal (Pave) Main Portal",
        "category": "Main Portal",
        "url": "https://www.medi-cal.ca.gov"
      },
      {
        "id": "pyr-medical-pave-portal-prov",
        "name": "Medi-Cal (Pave) Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.medi-cal.ca.gov/providers"
      },
      {
        "id": "pyr-medical-pave-portal-cred",
        "name": "Medi-Cal (Pave) Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.medi-cal.ca.gov/credentialing"
      },
      {
        "id": "pyr-medical-pave-portal-claims",
        "name": "Medi-Cal (Pave) Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.medi-cal.ca.gov/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-medical-pave-1",
        "name": "Medi-Cal (Pave) Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@medicalpave.com",
        "phone": "(800) 555-010",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@medicalpave.com"
        ],
        "additionalPhones": [
          "(888) 555-0110"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 75,
    "followUpCadenceDays": 7,
    "submissionMethod": "State Portal / PAVE",
    "requiresCaqh": true,
    "requiresPave": true,
    "requiresMedicaidId": true,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.medi-cal.ca.gov. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-medi-cal--pave--aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-medi-cal--pave--speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-medical-pave-init",
        "payerId": "pyr-medical-pave",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-anthem-medical",
    "name": "Anthem Medi-Cal",
    "code": "PAYER-ANTHEM-MEDICAL",
    "type": "Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-anthem-medical-portal-main",
        "name": "Anthem Medi-Cal Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-anthem-medical-portal-prov",
        "name": "Anthem Medi-Cal Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-anthem-medical-portal-cred",
        "name": "Anthem Medi-Cal Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-anthem-medical-portal-claims",
        "name": "Anthem Medi-Cal Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-anthem-medical-1",
        "name": "Anthem Medi-Cal Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@anthemmedical.com",
        "phone": "(800) 555-011",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@anthemmedical.com"
        ],
        "additionalPhones": [
          "(888) 555-0111"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 75,
    "followUpCadenceDays": 7,
    "submissionMethod": "State Portal / PAVE",
    "requiresCaqh": true,
    "requiresPave": true,
    "requiresMedicaidId": true,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-anthem-medi-cal-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-anthem-medical-init",
        "payerId": "pyr-anthem-medical",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-hpsm",
    "name": "Health Plan of San Mateo",
    "code": "PAYER-HPSM",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-hpsm-portal-main",
        "name": "Health Plan of San Mateo Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-hpsm-portal-prov",
        "name": "Health Plan of San Mateo Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-hpsm-portal-cred",
        "name": "Health Plan of San Mateo Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-hpsm-portal-claims",
        "name": "Health Plan of San Mateo Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-hpsm-1",
        "name": "Health Plan of San Mateo Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@hpsm.com",
        "phone": "(800) 555-012",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@hpsm.com"
        ],
        "additionalPhones": [
          "(888) 555-0112"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-health-plan-of-san-mateo-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-health-plan-of-san-mateo-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-health-plan-of-san-mateo-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-hpsm-init",
        "payerId": "pyr-hpsm",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-contra-costa",
    "name": "Contra Costa Health Plan",
    "code": "PAYER-CONTRA-COSTA",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-contra-costa-portal-main",
        "name": "Contra Costa Health Plan Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-contra-costa-portal-prov",
        "name": "Contra Costa Health Plan Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-contra-costa-portal-cred",
        "name": "Contra Costa Health Plan Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-contra-costa-portal-claims",
        "name": "Contra Costa Health Plan Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-contra-costa-1",
        "name": "Contra Costa Health Plan Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@contracosta.com",
        "phone": "(800) 555-013",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@contracosta.com"
        ],
        "additionalPhones": [
          "(888) 555-0113"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-contra-costa-health-plan-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-contra-costa-health-plan-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-contra-costa-health-plan-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-contra-costa-init",
        "payerId": "pyr-contra-costa",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-alameda-alliance",
    "name": "Alameda Alliance for Health",
    "code": "PAYER-ALAMEDA-ALLIANCE",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-alameda-alliance-portal-main",
        "name": "Alameda Alliance for Health Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-alameda-alliance-portal-prov",
        "name": "Alameda Alliance for Health Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-alameda-alliance-portal-cred",
        "name": "Alameda Alliance for Health Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-alameda-alliance-portal-claims",
        "name": "Alameda Alliance for Health Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-alameda-alliance-1",
        "name": "Alameda Alliance for Health Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@alamedaalliance.com",
        "phone": "(800) 555-014",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@alamedaalliance.com"
        ],
        "additionalPhones": [
          "(888) 555-0114"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-alameda-alliance-for-health-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-alameda-alliance-init",
        "payerId": "pyr-alameda-alliance",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-partnership",
    "name": "Partnership HealthPlan of California",
    "code": "PAYER-PARTNERSHIP",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-partnership-portal-main",
        "name": "Partnership HealthPlan of California Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-partnership-portal-prov",
        "name": "Partnership HealthPlan of California Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-partnership-portal-cred",
        "name": "Partnership HealthPlan of California Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-partnership-portal-claims",
        "name": "Partnership HealthPlan of California Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-partnership-1",
        "name": "Partnership HealthPlan of California Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@partnership.com",
        "phone": "(800) 555-015",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@partnership.com"
        ],
        "additionalPhones": [
          "(888) 555-0115"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-partnership-healthplan-of-california-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-partnership-healthplan-of-california-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-partnership-healthplan-of-california-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-partnership-init",
        "payerId": "pyr-partnership",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-catalight",
    "name": "Catalight",
    "code": "PAYER-CATALIGHT",
    "type": "Network",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.catalight.org/providers",
    "portals": [
      {
        "id": "pyr-catalight-portal-main",
        "name": "Catalight Main Portal",
        "category": "Main Portal",
        "url": "https://www.catalight.org/providers"
      },
      {
        "id": "pyr-catalight-portal-prov",
        "name": "Catalight Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.catalight.org/providers/providers"
      },
      {
        "id": "pyr-catalight-portal-cred",
        "name": "Catalight Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.catalight.org/providers/credentialing"
      },
      {
        "id": "pyr-catalight-portal-claims",
        "name": "Catalight Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.catalight.org/providers/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-catalight-1",
        "name": "Catalight Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@catalight.com",
        "phone": "(800) 555-016",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@catalight.com"
        ],
        "additionalPhones": [
          "(888) 555-0116"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 45,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "STRICT NOTICE: Catalight credentialing is available only for PS, BT, and BCBA specializations. Ensure clinician specialization is PS, BT, or BCBA before submitting roster.",
    "notes": "Catalight credentialing is restricted strictly to PS, BT, and BCBA specializations.",
    "eligibilityRules": [
      {
        "id": "rule-catalight-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-catalight-init",
        "payerId": "pyr-catalight",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-carelon",
    "name": "Carelon",
    "code": "PAYER-CARELON",
    "type": "Network",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.carelonbehavioralhealth.com/providers",
    "portals": [
      {
        "id": "pyr-carelon-portal-main",
        "name": "Carelon Main Portal",
        "category": "Main Portal",
        "url": "https://www.carelonbehavioralhealth.com/providers"
      },
      {
        "id": "pyr-carelon-portal-prov",
        "name": "Carelon Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.carelonbehavioralhealth.com/providers/providers"
      },
      {
        "id": "pyr-carelon-portal-cred",
        "name": "Carelon Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.carelonbehavioralhealth.com/providers/credentialing"
      },
      {
        "id": "pyr-carelon-portal-claims",
        "name": "Carelon Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.carelonbehavioralhealth.com/providers/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-carelon-1",
        "name": "Carelon Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@carelon.com",
        "phone": "(800) 555-017",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@carelon.com"
        ],
        "additionalPhones": [
          "(888) 555-0117"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.carelonbehavioralhealth.com/providers. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-carelon-aba-ca",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-carelon-init",
        "payerId": "pyr-carelon",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-u-of-utah",
    "name": "University of Utah",
    "code": "PAYER-U-OF-UTAH",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-u-of-utah-portal-main",
        "name": "University of Utah Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-u-of-utah-portal-prov",
        "name": "University of Utah Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-u-of-utah-portal-cred",
        "name": "University of Utah Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-u-of-utah-portal-claims",
        "name": "University of Utah Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-u-of-utah-1",
        "name": "University of Utah Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@uofutah.com",
        "phone": "(800) 555-018",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@uofutah.com"
        ],
        "additionalPhones": [
          "(888) 555-0118"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-university-of-utah-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-u-of-utah-init",
        "payerId": "pyr-u-of-utah",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-molina-ut",
    "name": "Molina Utah",
    "code": "PAYER-MOLINA-UT",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-molina-ut-portal-main",
        "name": "Molina Utah Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-molina-ut-portal-prov",
        "name": "Molina Utah Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-molina-ut-portal-cred",
        "name": "Molina Utah Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-molina-ut-portal-claims",
        "name": "Molina Utah Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-molina-ut-1",
        "name": "Molina Utah Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@molinaut.com",
        "phone": "(800) 555-019",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@molinaut.com"
        ],
        "additionalPhones": [
          "(888) 555-0119"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-molina-utah-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-molina-ut-init",
        "payerId": "pyr-molina-ut",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-cigna",
    "name": "Cigna",
    "code": "PAYER-CIGNA",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT",
      "CA"
    ],
    "supportedDisciplines": [
      "ABA",
      "Speech"
    ],
    "entityIds": [
      "ent-1",
      "ent-pstg-inc"
    ],
    "portalUrl": "https://cignaforhcp.cigna.com",
    "portals": [
      {
        "id": "pyr-cigna-portal-main",
        "name": "Cigna Main Portal",
        "category": "Main Portal",
        "url": "https://cignaforhcp.cigna.com"
      },
      {
        "id": "pyr-cigna-portal-prov",
        "name": "Cigna Provider Portal",
        "category": "Provider Portal",
        "url": "https://cignaforhcp.cigna.com/providers"
      },
      {
        "id": "pyr-cigna-portal-cred",
        "name": "Cigna Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://cignaforhcp.cigna.com/credentialing"
      },
      {
        "id": "pyr-cigna-portal-claims",
        "name": "Cigna Claims Portal",
        "category": "Claims Portal",
        "url": "https://cignaforhcp.cigna.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-cigna-1",
        "name": "Cigna Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@cigna.com",
        "phone": "(800) 555-020",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@cigna.com"
        ],
        "additionalPhones": [
          "(888) 555-0120"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://cignaforhcp.cigna.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-cigna-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-cigna-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-cigna-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-cigna-init",
        "payerId": "pyr-cigna",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-aetna-ut",
    "name": "Aetna UT",
    "code": "PAYER-AETNA-UT",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "ABA",
      "OT"
    ],
    "entityIds": [
      "ent-1",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-aetna-ut-portal-main",
        "name": "Aetna UT Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-aetna-ut-portal-prov",
        "name": "Aetna UT Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-aetna-ut-portal-cred",
        "name": "Aetna UT Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-aetna-ut-portal-claims",
        "name": "Aetna UT Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-aetna-ut-1",
        "name": "Aetna UT Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@aetnaut.com",
        "phone": "(800) 555-021",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@aetnaut.com"
        ],
        "additionalPhones": [
          "(888) 555-0121"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-aetna-ut-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-aetna-ut-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-aetna-ut-init",
        "payerId": "pyr-aetna-ut",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-medicaid-ut",
    "name": "Medicaid UT",
    "code": "PAYER-MEDICAID-UT",
    "type": "Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "ABA"
    ],
    "entityIds": [
      "ent-1"
    ],
    "portalUrl": "https://medicaid.utah.gov",
    "portals": [
      {
        "id": "pyr-medicaid-ut-portal-main",
        "name": "Medicaid UT Main Portal",
        "category": "Main Portal",
        "url": "https://medicaid.utah.gov"
      },
      {
        "id": "pyr-medicaid-ut-portal-prov",
        "name": "Medicaid UT Provider Portal",
        "category": "Provider Portal",
        "url": "https://medicaid.utah.gov/providers"
      },
      {
        "id": "pyr-medicaid-ut-portal-cred",
        "name": "Medicaid UT Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://medicaid.utah.gov/credentialing"
      },
      {
        "id": "pyr-medicaid-ut-portal-claims",
        "name": "Medicaid UT Claims Portal",
        "category": "Claims Portal",
        "url": "https://medicaid.utah.gov/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-medicaid-ut-1",
        "name": "Medicaid UT Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@medicaidut.com",
        "phone": "(800) 555-022",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@medicaidut.com"
        ],
        "additionalPhones": [
          "(888) 555-0122"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 75,
    "followUpCadenceDays": 7,
    "submissionMethod": "State Portal / PAVE",
    "requiresCaqh": true,
    "requiresPave": true,
    "requiresMedicaidId": true,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://medicaid.utah.gov. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-medicaid-ut-aba-ut",
        "entityId": "ent-1",
        "entityName": "Ages Learning Solutions LLC",
        "discipline": "ABA",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-medicaid-ut-init",
        "payerId": "pyr-medicaid-ut",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-california-medi",
    "name": "California",
    "code": "PAYER-CALIFORNIA-MEDI",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech"
    ],
    "entityIds": [
      "ent-pstg-inc"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-california-medi-portal-main",
        "name": "California Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-california-medi-portal-prov",
        "name": "California Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-california-medi-portal-cred",
        "name": "California Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-california-medi-portal-claims",
        "name": "California Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-california-medi-1",
        "name": "California Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@californiamedi.com",
        "phone": "(800) 555-023",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@californiamedi.com"
        ],
        "additionalPhones": [
          "(888) 555-0123"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-california-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-california-medi-init",
        "payerId": "pyr-california-medi",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-aetna-pref-therapy",
    "name": "Aetna Preferred Therapy",
    "code": "PAYER-AETNA-PREF-THERAPY",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-aetna-pref-therapy-portal-main",
        "name": "Aetna Preferred Therapy Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-aetna-pref-therapy-portal-prov",
        "name": "Aetna Preferred Therapy Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-aetna-pref-therapy-portal-cred",
        "name": "Aetna Preferred Therapy Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-aetna-pref-therapy-portal-claims",
        "name": "Aetna Preferred Therapy Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-aetna-pref-therapy-1",
        "name": "Aetna Preferred Therapy Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@aetnapreftherapy.com",
        "phone": "(800) 555-024",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@aetnapreftherapy.com"
        ],
        "additionalPhones": [
          "(888) 555-0124"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-aetna-preferred-therapy-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-aetna-preferred-therapy-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-aetna-pref-therapy-init",
        "payerId": "pyr-aetna-pref-therapy",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-triwest",
    "name": "TriWest",
    "code": "PAYER-TRIWEST",
    "type": "Government",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.triwest.com/provider",
    "portals": [
      {
        "id": "pyr-triwest-portal-main",
        "name": "TriWest Main Portal",
        "category": "Main Portal",
        "url": "https://www.triwest.com/provider"
      },
      {
        "id": "pyr-triwest-portal-prov",
        "name": "TriWest Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.triwest.com/provider/providers"
      },
      {
        "id": "pyr-triwest-portal-cred",
        "name": "TriWest Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.triwest.com/provider/credentialing"
      },
      {
        "id": "pyr-triwest-portal-claims",
        "name": "TriWest Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.triwest.com/provider/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-triwest-1",
        "name": "TriWest Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@triwest.com",
        "phone": "(800) 555-025",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@triwest.com"
        ],
        "additionalPhones": [
          "(888) 555-0125"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.triwest.com/provider. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-triwest-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-triwest-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-triwest-init",
        "payerId": "pyr-triwest",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-sutter-health",
    "name": "Sutter Health",
    "code": "PAYER-SUTTER-HEALTH",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-sutter-health-portal-main",
        "name": "Sutter Health Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-sutter-health-portal-prov",
        "name": "Sutter Health Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-sutter-health-portal-cred",
        "name": "Sutter Health Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-sutter-health-portal-claims",
        "name": "Sutter Health Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-sutter-health-1",
        "name": "Sutter Health Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@sutterhealth.com",
        "phone": "(800) 555-026",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@sutterhealth.com"
        ],
        "additionalPhones": [
          "(888) 555-0126"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-sutter-health-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-sutter-health-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-sutter-health-init",
        "payerId": "pyr-sutter-health",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-hpsj",
    "name": "Health Plan of San Joaquin",
    "code": "PAYER-HPSJ",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech"
    ],
    "entityIds": [
      "ent-pstg-inc"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-hpsj-portal-main",
        "name": "Health Plan of San Joaquin Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-hpsj-portal-prov",
        "name": "Health Plan of San Joaquin Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-hpsj-portal-cred",
        "name": "Health Plan of San Joaquin Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-hpsj-portal-claims",
        "name": "Health Plan of San Joaquin Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-hpsj-1",
        "name": "Health Plan of San Joaquin Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@hpsj.com",
        "phone": "(800) 555-027",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@hpsj.com"
        ],
        "additionalPhones": [
          "(888) 555-0127"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-health-plan-of-san-joaquin-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-hpsj-init",
        "payerId": "pyr-hpsj",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-vivant-health",
    "name": "Vivant Health",
    "code": "PAYER-VIVANT-HEALTH",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-vivant-health-portal-main",
        "name": "Vivant Health Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-vivant-health-portal-prov",
        "name": "Vivant Health Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-vivant-health-portal-cred",
        "name": "Vivant Health Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-vivant-health-portal-claims",
        "name": "Vivant Health Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-vivant-health-1",
        "name": "Vivant Health Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@vivanthealth.com",
        "phone": "(800) 555-028",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@vivanthealth.com"
        ],
        "additionalPhones": [
          "(888) 555-0128"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-vivant-health-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-vivant-health-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-vivant-health-init",
        "payerId": "pyr-vivant-health",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-ash",
    "name": "ASH",
    "code": "PAYER-ASH",
    "type": "Network",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech"
    ],
    "entityIds": [
      "ent-pstg-inc"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-ash-portal-main",
        "name": "ASH Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-ash-portal-prov",
        "name": "ASH Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-ash-portal-cred",
        "name": "ASH Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-ash-portal-claims",
        "name": "ASH Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-ash-1",
        "name": "ASH Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@ash.com",
        "phone": "(800) 555-029",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@ash.com"
        ],
        "additionalPhones": [
          "(888) 555-0129"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-ash-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-ash-init",
        "payerId": "pyr-ash",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-hill-physicians",
    "name": "Hill Physicians Group",
    "code": "PAYER-HILL-PHYSICIANS",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-hill-physicians-portal-main",
        "name": "Hill Physicians Group Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-hill-physicians-portal-prov",
        "name": "Hill Physicians Group Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-hill-physicians-portal-cred",
        "name": "Hill Physicians Group Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-hill-physicians-portal-claims",
        "name": "Hill Physicians Group Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-hill-physicians-1",
        "name": "Hill Physicians Group Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@hillphysicians.com",
        "phone": "(800) 555-030",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@hillphysicians.com"
        ],
        "additionalPhones": [
          "(888) 555-0130"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-hill-physicians-group-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-hill-physicians-group-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-hill-physicians-init",
        "payerId": "pyr-hill-physicians",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-alameda-alliance-sp",
    "name": "Alameda Alliance",
    "code": "PAYER-ALAMEDA-ALLIANCE-SP",
    "type": "Regional / Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-alameda-alliance-sp-portal-main",
        "name": "Alameda Alliance Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-alameda-alliance-sp-portal-prov",
        "name": "Alameda Alliance Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-alameda-alliance-sp-portal-cred",
        "name": "Alameda Alliance Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-alameda-alliance-sp-portal-claims",
        "name": "Alameda Alliance Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-alameda-alliance-sp-1",
        "name": "Alameda Alliance Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@alamedaalliancesp.com",
        "phone": "(800) 555-031",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@alamedaalliancesp.com"
        ],
        "additionalPhones": [
          "(888) 555-0131"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-alameda-alliance-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-alameda-alliance-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-alameda-alliance-sp-init",
        "payerId": "pyr-alameda-alliance-sp",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-chcn",
    "name": "CHCN",
    "code": "PAYER-CHCN",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-chcn-portal-main",
        "name": "CHCN Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-chcn-portal-prov",
        "name": "CHCN Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-chcn-portal-cred",
        "name": "CHCN Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-chcn-portal-claims",
        "name": "CHCN Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-chcn-1",
        "name": "CHCN Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@chcn.com",
        "phone": "(800) 555-032",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@chcn.com"
        ],
        "additionalPhones": [
          "(888) 555-0132"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-chcn-speech-ca",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-chcn-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-chcn-init",
        "payerId": "pyr-chcn",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-utmedicaid",
    "name": "UT Medicaid",
    "code": "PAYER-UTMEDICAID",
    "type": "Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://medicaid.utah.gov",
    "portals": [
      {
        "id": "pyr-utmedicaid-portal-main",
        "name": "UT Medicaid Main Portal",
        "category": "Main Portal",
        "url": "https://medicaid.utah.gov"
      },
      {
        "id": "pyr-utmedicaid-portal-prov",
        "name": "UT Medicaid Provider Portal",
        "category": "Provider Portal",
        "url": "https://medicaid.utah.gov/providers"
      },
      {
        "id": "pyr-utmedicaid-portal-cred",
        "name": "UT Medicaid Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://medicaid.utah.gov/credentialing"
      },
      {
        "id": "pyr-utmedicaid-portal-claims",
        "name": "UT Medicaid Claims Portal",
        "category": "Claims Portal",
        "url": "https://medicaid.utah.gov/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-utmedicaid-1",
        "name": "UT Medicaid Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@utmedicaid.com",
        "phone": "(800) 555-033",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@utmedicaid.com"
        ],
        "additionalPhones": [
          "(888) 555-0133"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 75,
    "followUpCadenceDays": 7,
    "submissionMethod": "State Portal / PAVE",
    "requiresCaqh": true,
    "requiresPave": true,
    "requiresMedicaidId": true,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://medicaid.utah.gov. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-ut-medicaid-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-ut-medicaid-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-utmedicaid-init",
        "payerId": "pyr-utmedicaid",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-molina-ut-sp",
    "name": "Molina UT",
    "code": "PAYER-MOLINA-UT-SP",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-molina-ut-sp-portal-main",
        "name": "Molina UT Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-molina-ut-sp-portal-prov",
        "name": "Molina UT Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-molina-ut-sp-portal-cred",
        "name": "Molina UT Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-molina-ut-sp-portal-claims",
        "name": "Molina UT Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-molina-ut-sp-1",
        "name": "Molina UT Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@molinautsp.com",
        "phone": "(800) 555-034",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@molinautsp.com"
        ],
        "additionalPhones": [
          "(888) 555-0134"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-molina-ut-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-molina-ut-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-molina-ut-sp-init",
        "payerId": "pyr-molina-ut-sp",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-univ-of-ut-sp",
    "name": "University of UT",
    "code": "PAYER-UNIV-OF-UT-SP",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-univ-of-ut-sp-portal-main",
        "name": "University of UT Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-univ-of-ut-sp-portal-prov",
        "name": "University of UT Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-univ-of-ut-sp-portal-cred",
        "name": "University of UT Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-univ-of-ut-sp-portal-claims",
        "name": "University of UT Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-univ-of-ut-sp-1",
        "name": "University of UT Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@univofutsp.com",
        "phone": "(800) 555-035",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@univofutsp.com"
        ],
        "additionalPhones": [
          "(888) 555-0135"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-university-of-ut-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-university-of-ut-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-univ-of-ut-sp-init",
        "payerId": "pyr-univ-of-ut-sp",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-regenceut",
    "name": "Regence of UT",
    "code": "PAYER-REGENCEUT",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "Speech",
      "OT"
    ],
    "entityIds": [
      "ent-pstg-inc",
      "ent-3"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-regenceut-portal-main",
        "name": "Regence of UT Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-regenceut-portal-prov",
        "name": "Regence of UT Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-regenceut-portal-cred",
        "name": "Regence of UT Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-regenceut-portal-claims",
        "name": "Regence of UT Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-regenceut-1",
        "name": "Regence of UT Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@regenceut.com",
        "phone": "(800) 555-036",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@regenceut.com"
        ],
        "additionalPhones": [
          "(888) 555-0136"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-regence-of-ut-speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      },
      {
        "id": "rule-regence-of-ut-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-regenceut-init",
        "payerId": "pyr-regenceut",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-aetna-western-rehab",
    "name": "Aetna (Western Rehab)",
    "code": "PAYER-AETNA-WESTERN-REHAB",
    "type": "Commercial",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "UT"
    ],
    "supportedDisciplines": [
      "Speech"
    ],
    "entityIds": [
      "ent-pstg-inc"
    ],
    "portalUrl": "https://www.availity.com",
    "portals": [
      {
        "id": "pyr-aetna-western-rehab-portal-main",
        "name": "Aetna (Western Rehab) Main Portal",
        "category": "Main Portal",
        "url": "https://www.availity.com"
      },
      {
        "id": "pyr-aetna-western-rehab-portal-prov",
        "name": "Aetna (Western Rehab) Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.availity.com/providers"
      },
      {
        "id": "pyr-aetna-western-rehab-portal-cred",
        "name": "Aetna (Western Rehab) Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.availity.com/credentialing"
      },
      {
        "id": "pyr-aetna-western-rehab-portal-claims",
        "name": "Aetna (Western Rehab) Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.availity.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-aetna-western-rehab-1",
        "name": "Aetna (Western Rehab) Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@aetnawesternrehab.com",
        "phone": "(800) 555-037",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@aetnawesternrehab.com"
        ],
        "additionalPhones": [
          "(888) 555-0137"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.availity.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-aetna--western-rehab--speech-ut",
        "entityId": "ent-pstg-inc",
        "entityName": "Proficio Speech Therapy Group, INC.",
        "discipline": "Speech",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-aetna-western-rehab-init",
        "payerId": "pyr-aetna-western-rehab",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-cigna-ash",
    "name": "Cigna/ASH",
    "code": "PAYER-CIGNA-ASH",
    "type": "Network",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA",
      "UT"
    ],
    "supportedDisciplines": [
      "OT"
    ],
    "entityIds": [
      "ent-3"
    ],
    "portalUrl": "https://cignaforhcp.cigna.com",
    "portals": [
      {
        "id": "pyr-cigna-ash-portal-main",
        "name": "Cigna/ASH Main Portal",
        "category": "Main Portal",
        "url": "https://cignaforhcp.cigna.com"
      },
      {
        "id": "pyr-cigna-ash-portal-prov",
        "name": "Cigna/ASH Provider Portal",
        "category": "Provider Portal",
        "url": "https://cignaforhcp.cigna.com/providers"
      },
      {
        "id": "pyr-cigna-ash-portal-cred",
        "name": "Cigna/ASH Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://cignaforhcp.cigna.com/credentialing"
      },
      {
        "id": "pyr-cigna-ash-portal-claims",
        "name": "Cigna/ASH Claims Portal",
        "category": "Claims Portal",
        "url": "https://cignaforhcp.cigna.com/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-cigna-ash-1",
        "name": "Cigna/ASH Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@cignaash.com",
        "phone": "(800) 555-038",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@cignaash.com"
        ],
        "additionalPhones": [
          "(888) 555-0138"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 60,
    "followUpCadenceDays": 7,
    "submissionMethod": "Online Portal",
    "requiresCaqh": true,
    "requiresPave": false,
    "requiresMedicaidId": false,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://cignaforhcp.cigna.com. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-cigna-ash-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      },
      {
        "id": "rule-cigna-ash-ot-ut",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "UT",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-cigna-ash-init",
        "payerId": "pyr-cigna-ash",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  },
  {
    "id": "pyr-medical",
    "name": "Medi-Cal",
    "code": "PAYER-MEDICAL",
    "type": "Medicaid",
    "isApproved": true,
    "status": "Active",
    "active": true,
    "statesServed": [
      "CA"
    ],
    "supportedDisciplines": [
      "OT"
    ],
    "entityIds": [
      "ent-3"
    ],
    "portalUrl": "https://www.medi-cal.ca.gov",
    "portals": [
      {
        "id": "pyr-medical-portal-main",
        "name": "Medi-Cal Main Portal",
        "category": "Main Portal",
        "url": "https://www.medi-cal.ca.gov"
      },
      {
        "id": "pyr-medical-portal-prov",
        "name": "Medi-Cal Provider Portal",
        "category": "Provider Portal",
        "url": "https://www.medi-cal.ca.gov/providers"
      },
      {
        "id": "pyr-medical-portal-cred",
        "name": "Medi-Cal Credentialing Portal",
        "category": "Credentialing Portal",
        "url": "https://www.medi-cal.ca.gov/credentialing"
      },
      {
        "id": "pyr-medical-portal-claims",
        "name": "Medi-Cal Claims Portal",
        "category": "Claims Portal",
        "url": "https://www.medi-cal.ca.gov/claims"
      }
    ],
    "contacts": [
      {
        "id": "cnt-pyr-medical-1",
        "name": "Medi-Cal Provider Relations Lead",
        "role": "Provider Relations Representative",
        "title": "Network Specialist",
        "email": "providerrelations@medical.com",
        "phone": "(800) 555-039",
        "department": "Credentialing & Enrollment",
        "isPrimary": true,
        "additionalEmails": [
          "credentialing@medical.com"
        ],
        "additionalPhones": [
          "(888) 555-0139"
        ]
      }
    ],
    "requiredDocuments": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredDocumentTypes": [
      "State Professional License",
      "W-9 Form (Matching Billing Entity)",
      "Certificate of Insurance (COI)",
      "CAQH ProView Attested Profile"
    ],
    "requiredFields": [
      "NPI",
      "CAQH ID",
      "Tax ID",
      "Practice Location"
    ],
    "averageTatDays": 75,
    "followUpCadenceDays": 7,
    "submissionMethod": "State Portal / PAVE",
    "requiresCaqh": true,
    "requiresPave": true,
    "requiresMedicaidId": true,
    "recredentialingCycleDays": 1095,
    "credentialingInstructions": "Submit complete application packet via https://www.medi-cal.ca.gov. Track turnaround time and execute weekly cadence follow-ups.",
    "notes": "Approved network per master CSV configuration.",
    "eligibilityRules": [
      {
        "id": "rule-medi-cal-ot-ca",
        "entityId": "ent-3",
        "entityName": "Child's Play Therapy Services PC",
        "discipline": "OT",
        "state": "CA",
        "isActive": true
      }
    ],
    "auditHistory": [
      {
        "id": "audit-pyr-medical-init",
        "payerId": "pyr-medical",
        "field": "initial_setup",
        "oldValue": null,
        "newValue": "Imported from Approved Insurance CSV Master",
        "changedBy": "system@proficio.com",
        "changedAt": "2026-11-07T08:08:40.993Z"
      }
    ]
  }
];
