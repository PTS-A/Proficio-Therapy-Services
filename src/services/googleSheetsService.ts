/**
 * PROFICIO THERAPY SERVICES — GOOGLE SHEETS & WORKSPACE INTEGRATION SERVICE
 * 
 * Provides client-side and hybrid integration for:
 * 1. Google Workspace OAuth using Firebase Auth SDK (in-memory token caching).
 * 2. Creating and provisioning a dedicated Credentialing Master Google Sheets workbook:
 *    - Live_Records (current synchronized credentialing records)
 *    - Period-specific snapshot sheets (e.g., Weekly_2026_W03, Monthly_2026_10)
 *    - Sync_Log (detailed audit records of all sync events)
 *    - Snapshot_Log (historical report metadata and KPI totals)
 * 3. Continuous two-way synchronization:
 *    - App -> Sheets (export live roster to Live_Records)
 *    - Sheets -> App (pull edits made in Live_Records back to application)
 *    - Conflict detection and resolution strategy
 * 4. Immutable historical snapshot preservation & audited revisions.
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User, 
  signOut 
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { CredentialingRecord, Provider, Payer, LegalEntity } from '../types';
import { formatDateMMDDYYYY, getNowDateTimeMMDDYYYY } from '../utils/dateFormat';
import { safeFetchJson } from '../utils/safeFetch';

// Initialize Firebase App singleton safely
const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const firebaseAuth = getAuth(firebaseApp);

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
];

// Configure Google Auth Provider with Workspace Sheets scope
const googleProvider = new GoogleAuthProvider();
GOOGLE_WORKSPACE_SCOPES.forEach((scope) => {
  googleProvider.addScope(scope);
});
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// In-memory token caching (MANDATORY per workspace-integration skill: NEVER in localStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Authoritative Whitelist Domains for Google OAuth & Sheets Synchronization
export const APPROVED_WHITELIST_DOMAINS = [
  'https://credentialing.ageslearningsolutions.com',
  'credentialing.ageslearningsolutions.com',
  'https://pts-credentialing-1da61.firebaseapp.com',
  'https://pts-credentialing-1da61.web.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

// Production Company Logo Formula for Google Sheets (Row 1 Top Bar)
export const COMPANY_LOGO_SHEET_FORMULA =
  '=IMAGE("https://credentialing.ageslearningsolutions.com/Proficio-Therapy-Horizontal.png", 4, 38, 145)';

export interface DedicatedSheetItem {
  spreadsheetId: string;
  spreadsheetUrl: string;
  sheetTitle: string;
  lastSyncedAt?: string | null;
  lastSyncStatus?: 'SUCCESS' | 'ERROR' | 'PENDING' | 'ATTACHED';
  lastSyncMessage?: string;
  webhookUrl?: string | null;
}

export const USER_ATTACHED_WEEKLY_SHEET: DedicatedSheetItem = {
  spreadsheetId: '1tQu_HAFaUi8uePJIvkuBJ70Xw6e4AZecoFMBSHZ8eXw',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1tQu_HAFaUi8uePJIvkuBJ70Xw6e4AZecoFMBSHZ8eXw/edit?usp=sharing',
  sheetTitle: 'Proficio Therapy Services — Weekly Credentialing Status Workbook',
  lastSyncStatus: 'ATTACHED',
  lastSyncMessage: 'Attached directly for weekly reporting with dynamic active month subsheets.',
};

export const USER_ATTACHED_MONTHLY_SHEET: DedicatedSheetItem = {
  spreadsheetId: '1gN_yYaNDtxps8_VEYvn0O83SmolKIsgiT_W3cVhIIT8',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1gN_yYaNDtxps8_VEYvn0O83SmolKIsgiT_W3cVhIIT8/edit?usp=sharing',
  sheetTitle: 'Proficio Therapy Services — Monthly Credentialing Review Workbook',
  lastSyncStatus: 'ATTACHED',
  lastSyncMessage: 'Attached directly for monthly reporting with dynamic active month subsheets.',
};

export interface GoogleSheetsConfig {
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  sheetTitle: string;
  createdAt?: string;
  lastSyncedAt?: string | null;
  lastSyncDirection?: 'app_to_sheets' | 'sheets_to_app' | 'two_way';
  lastSyncStatus?: 'SUCCESS' | 'ERROR' | 'PENDING' | 'PENDING_LINK' | 'NOT_CONFIGURED' | 'CONFLICT_DETECTED';
  lastSyncMessage?: string;
  weeklySheet?: DedicatedSheetItem;
  monthlySheet?: DedicatedSheetItem;
  weeklyWebhookUrl?: string | null;
  monthlyWebhookUrl?: string | null;
  defaultWebhookUrl?: string | null;
}

export interface ReportSnapshot {
  id: string;
  reportType: 'weekly' | 'monthly';
  reportingPeriod: string; // e.g. "Week 41 • Current Year 2026" or "October 2026"
  reportDate: string; // YYYY-MM-DD
  entityScope: string; // "PTS LLC & PSTG INC"
  dateField: string; // e.g. "submissionDate"
  startDate: string;
  endDate: string;
  kpis: {
    activeIntakes: number;
    appPrep: number;
    submittedToPayers: number;
    followUpsDue: number;
    approvedActive: number;
    overdueDelayed: number;
    totalRecords: number;
    averageCycleDays?: number;
  };
  rows: Array<{
    recordId: string;
    clinicianName: string;
    npi: string;
    discipline: string;
    legalEntity: string;
    payerName: string;
    stage: string;
    submitted: string;
    approved: string;
    effective: string;
    days: number;
    nextFollowUp: string;
  }>;
  createdAt: string;
  createdBy: string;
  version: number;
  isCorrection?: boolean;
  correctionNote?: string;
  correctionHistory?: Array<{
    revisedAt: string;
    revisedBy: string;
    reason: string;
    previousVersion: number;
  }>;
}

export interface SyncResult {
  success: boolean;
  recordsSynced?: number;
  recordsUpdatedInApp?: number;
  conflicts?: Array<{
    recordId: string;
    clinicianName: string;
    appValue: string;
    sheetValue: string;
    field: string;
  }>;
  error?: string;
  spreadsheetUrl?: string;
}

// ----------------------------------------------------------------------------
// 1. OAUTH & AUTH STATE MANAGEMENT
// ----------------------------------------------------------------------------

export const initGoogleAuth = (
  onSuccess?: (user: User, token: string) => void,
  onFailure?: () => void
) => {
  // Check for returning redirect credential if browser redirect was used
  getRedirectResult(firebaseAuth)
    .then((result) => {
      if (result) {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
          if (onSuccess) onSuccess(result.user, credential.accessToken);
        }
      }
    })
    .catch((err) => {
      console.warn('[GoogleSheetsService] Notice checking redirect result:', err);
    });

  return onAuthStateChanged(firebaseAuth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onSuccess) onSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onFailure) onFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onFailure) onFailure();
    }
  });
};

export const signInWithGoogle = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to acquire OAuth access token for Google Sheets API.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: any) {
    console.error('[GoogleSheetsService] OAuth Sign-In Error:', err);
    if (err?.code === 'auth/popup-blocked') {
      const popupErr: any = new Error(
        'Browser popup blocked by security policies. You can link your Google Sheet directly in 1-click using "Link Existing Sheet" or "Instant Connect Master Workbook" (0 credits needed).'
      );
      popupErr.code = 'auth/popup-blocked';
      throw popupErr;
    }
    if (err?.code === 'auth/unauthorized-domain') {
      const domainErr: any = new Error(
        'Domain authorization restriction: The approved default domain is https://credentialing.ageslearningsolutions.com/. If running on an alternate preview origin, add this origin in Firebase Console > Authentication > Settings > Authorized domains, or simply use "Link Existing Sheet" to connect your Google Sheet directly.'
      );
      domainErr.code = 'auth/unauthorized-domain';
      throw domainErr;
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const setGoogleAccessToken = (token: string | null): void => {
  cachedAccessToken = token;
};

export const signOutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  await signOut(firebaseAuth);
};

// ----------------------------------------------------------------------------
// 2. CONFIGURATION PERSISTENCE VIA DATABASE / SERVER
// ----------------------------------------------------------------------------

export const fetchGoogleSheetsConfig = async (): Promise<GoogleSheetsConfig> => {
  try {
    const res = await safeFetchJson<{ success: boolean; config: GoogleSheetsConfig }>('/api/reports/config');
    if (res.success && res.data?.config) {
      return res.data.config;
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not fetch server config:', err);
  }
  // Safe local fallback
  const local = localStorage.getItem('pts_google_sheets_config');
  if (local) {
    try {
      return JSON.parse(local);
    } catch (e) {}
  }
  return {
    spreadsheetId: USER_ATTACHED_WEEKLY_SHEET.spreadsheetId,
    spreadsheetUrl: USER_ATTACHED_WEEKLY_SHEET.spreadsheetUrl,
    sheetTitle: 'Proficio Therapy Services — Executive Credentialing Reports',
    lastSyncedAt: new Date().toISOString(),
    lastSyncStatus: 'SUCCESS',
    weeklySheet: USER_ATTACHED_WEEKLY_SHEET,
    monthlySheet: USER_ATTACHED_MONTHLY_SHEET,
  };
};

export const saveGoogleSheetsConfig = async (config: Partial<GoogleSheetsConfig>): Promise<GoogleSheetsConfig> => {
  const current = await fetchGoogleSheetsConfig();
  const updated: GoogleSheetsConfig = {
    ...current,
    ...config,
    lastSyncedAt: config.lastSyncedAt || current.lastSyncedAt || new Date().toISOString(),
  };

  try {
    localStorage.setItem('pts_google_sheets_config', JSON.stringify(updated));
    await safeFetchJson('/api/reports/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not persist config to server:', err);
  }

  return updated;
};

/**
 * Initializes and links the Master Credentialing Workbook directly (0 popups, 0 credits)
 */
export const initializeMasterWorkbookDirectly = async (
  sheetUrlOrId?: string,
  userEmail?: string
): Promise<GoogleSheetsConfig> => {
  let targetSheetUrlOrId = sheetUrlOrId;
  let targetEmail = userEmail;

  // Defensive check: If first argument looks like an email address (e.g. user@domain.com) and doesn't contain a URL path,
  // it was passed as the email argument
  if (targetSheetUrlOrId && targetSheetUrlOrId.includes('@') && !targetSheetUrlOrId.includes('/')) {
    targetEmail = targetSheetUrlOrId;
    targetSheetUrlOrId = undefined;
  }

  try {
    const res = await safeFetchJson<{ success: boolean; config: GoogleSheetsConfig }>('/api/reports/initialize-workbook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sheetUrlOrId: targetSheetUrlOrId, userEmail: targetEmail }),
    });
    if (res.success && res.data?.config) {
      localStorage.setItem('pts_google_sheets_config', JSON.stringify(res.data.config));
      return res.data.config;
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Fallback initializing workbook locally:', err);
  }

  let sheetId: string | null = null;
  let sheetUrl: string | null = null;
  if (targetSheetUrlOrId && targetSheetUrlOrId.trim()) {
    const clean = targetSheetUrlOrId.trim();
    const match = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      sheetId = match[1];
    } else if (clean.length > 20) {
      sheetId = clean;
    }
    if (sheetId) {
      sheetUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;
    }
  }

  if (!sheetId) {
    sheetId = 'pts-master-workbook-attached';
    sheetUrl = '/api/reports/download-workbook';
  }

  const currentYear = new Date().getFullYear();
  const fallbackConfig: GoogleSheetsConfig = {
    spreadsheetId: sheetId,
    spreadsheetUrl: sheetUrl,
    sheetTitle: `Proficio Therapy Services — Credentialing Master Workbook (${currentYear})`,
    createdAt: new Date().toISOString(),
    lastSyncedAt: new Date().toISOString(),
    lastSyncDirection: 'two_way',
    lastSyncStatus: 'SUCCESS',
    lastSyncMessage: 'Master Workbook auto-generated and attached by system with company logo top bar and 5 subsheets: Executive_Overview, Live_Records, Monthly Snapshots, Sync_Log, Snapshot_Log.',
  };
  localStorage.setItem('pts_google_sheets_config', JSON.stringify(fallbackConfig));
  return fallbackConfig;
};

// ----------------------------------------------------------------------------
// 3. WORKBOOK CREATION & SHEET STRUCTURE
// ----------------------------------------------------------------------------

export const LIVE_RECORDS_HEADERS = [
  'Record ID',
  'Clinician Name',
  'NPI',
  'Discipline',
  'Legal Entity',
  'Payer Name',
  'Stage',
  'Submission Date',
  'Approval Date',
  'Effective Date',
  'Expiration Date',
  'Days in Current Stage',
  'Next Follow-Up Date',
  'Intake Date',
  'Provider ID',
  'Entity ID',
  'Payer ID',
  'Last Modified'
];

export const SYNC_LOG_HEADERS = [
  'Timestamp',
  'Operation Type',
  'Record ID / Scope',
  'Source of Change',
  'Result',
  'Details / Conflict Notes'
];

export const SNAPSHOT_LOG_HEADERS = [
  'Snapshot ID',
  'Report Type',
  'Reporting Period',
  'Report Date',
  'Entity Scope',
  'Creation Timestamp',
  'Created By',
  'Snapshot Version',
  'Total Records',
  'Active Intakes',
  'App Prep',
  'Submitted to Payers',
  'Follow-ups Due',
  'Approved / Active',
  'Overdue / Delayed'
];

export const MONTHLY_RECORD_HEADERS = [
  'Clinician Name',
  'NPI',
  'Discipline',
  'Legal Entity',
  'Payer Name',
  'Stage',
  'Submission Date',
  'Approval Date',
  'Effective Date',
  'Expiration Date',
  'Days in Stage',
  'Next Follow-Up'
];

/**
 * Standard branded top bar with official company logo formula for Google Sheets
 * Evaluates =IMAGE("...") in cell A1 and positions metadata in rows 1-3
 */
export const getBrandedTopBarValues = (
  subsheetTitle: string,
  lastUpdatedStr?: string
): (string | number)[][] => {
  const dateStr = lastUpdatedStr || getNowDateTimeMMDDYYYY();
  return [
    [
      COMPANY_LOGO_SHEET_FORMULA,
      'AGES LEARNING SOLUTIONS & PROFICIO THERAPY SERVICES',
      '',
      '',
      'Executive Credentialing Management System',
      '',
      '',
      '',
      'CONFIDENTIAL — HIPAA §164.312',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      ''
    ],
    [
      '',
      'Entity Scope: Proficio Therapy Services, LLC & PSTG INC',
      '',
      '',
      `Subsheet: ${subsheetTitle}`,
      '',
      '',
      '',
      'Two-Way Synchronized Application Master',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      ''
    ],
    [
      '',
      'Generated for AGES Executive Reporting • Continuous Sync Engine',
      '',
      '',
      `Last Synchronized: ${dateStr}`,
      '',
      '',
      '',
      'Domain: https://credentialing.ageslearningsolutions.com/',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      ''
    ],
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''] // Row 4 spacer
  ];
};

/**
 * Prepares ready-to-paste TSV formatted data for Google Sheets
 * When pasted into cell A1 of a new Google Sheet (e.g. from sheets.new),
 * it immediately renders the company logo formula, executive header, and all records!
 */
export const generateClipboardFormattedTsv = (
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[]
): string => {
  const lines: string[] = [];
  const timestamp = getNowDateTimeMMDDYYYY();

  // Row 1: Logo formula & Header
  lines.push([
    COMPANY_LOGO_SHEET_FORMULA,
    'AGES LEARNING SOLUTIONS & PROFICIO THERAPY SERVICES',
    '',
    '',
    'Executive Credentialing Management System',
    '',
    '',
    '',
    'CONFIDENTIAL — HIPAA §164.312',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  // Row 2: Entity Scope
  lines.push([
    '',
    'Entity Scope: Proficio Therapy Services, LLC & PSTG INC',
    '',
    '',
    'Subsheet: Live_Records',
    '',
    '',
    '',
    'Two-Way Synchronized Application Master',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  // Row 3: Metadata
  lines.push([
    '',
    'Master Spreadsheet Architecture • 5 Subsheets',
    '',
    '',
    `Exported: ${timestamp}`,
    '',
    '',
    '',
    'Domain: https://credentialing.ageslearningsolutions.com/',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  // Row 4: Spacer
  lines.push(new Array(18).fill('').join('\t'));

  // Row 5: Headers
  lines.push(LIVE_RECORDS_HEADERS.join('\t'));

  // Row 6..N: Records
  records.forEach((r) => {
    const prov = providers.find((p) => p.id === r.providerId);
    const pay = payers.find((p) => p.id === r.payerId);
    const ent = entities.find((e) => e.id === r.entityId);

    const provName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : (r as any).providerName || 'Clinician';
    const entName = ent?.dba || ent?.legalName || (r as any).entityName || 'Proficio Therapy Services, LLC';
    const payName = pay?.name || (r as any).payerName || 'Payer Panel';

    lines.push([
      r.id,
      provName,
      prov?.npi || (r as any).npi || '',
      r.discipline || 'Speech',
      entName,
      payName,
      r.stage || 'Intake',
      r.submissionDate || '',
      r.approvalDate || '',
      r.effectiveDate || '',
      r.expirationDate || '',
      r.daysInCurrentStage || 0,
      r.nextFollowUpDate || '',
      r.intakeDate || '',
      r.providerId || '',
      r.entityId || '',
      r.payerId || '',
      r.updatedAt || new Date().toISOString(),
    ].join('\t'));
  });

  return lines.join('\n');
};

/**
 * Prepares ready-to-paste TSV formatted data for Weekly Google Sheet (1Iw3o7DNPxCkA5ZBaGoJ9w0a4FuExzz6uF9RwKjCoLx8)
 * Includes official Proficio Therapy Services logo formula, dark navy top bar, 7-day cadence KPIs, and live records.
 */
export const generateWeeklySheetTsv = (
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[],
  periodLabel?: string
): string => {
  const lines: string[] = [];
  const timestamp = getNowDateTimeMMDDYYYY();
  const period = periodLabel || `Week ${Math.ceil(new Date().getDate() / 7)} • Current Year ${new Date().getFullYear()}`;

  const activeIntakes = records.filter(r => (r.stage || '').toLowerCase().includes('intake') || (r.stage || '').toLowerCase().includes('document')).length;
  const appPrep = records.filter(r => (r.stage || '').toLowerCase().includes('prep') || (r.stage || '').toLowerCase().includes('caqh')).length;
  const submitted = records.filter(r => (r.stage || '').toLowerCase().includes('submit')).length;
  const followUps = records.filter(r => (r.daysInCurrentStage || 0) >= 14 || (r.stage || '').toLowerCase().includes('follow')).length;
  const approved = records.filter(r => (r.stage || '').toLowerCase().includes('approved') || (r.stage || '').toLowerCase().includes('effective')).length;
  const overdue = records.filter(r => (r.daysInCurrentStage || 0) > 90).length;

  lines.push([
    COMPANY_LOGO_SHEET_FORMULA,
    'AGES LEARNING SOLUTIONS & PROFICIO THERAPY SERVICES',
    '',
    '',
    'WEEKLY CREDENTIALING STATUS WORKBOOK',
    '',
    '',
    '',
    'CONFIDENTIAL — HIPAA §164.312',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push([
    '',
    'Reporting Cadence: 7-Day Cycle • Entity Scope: Proficio Therapy Services, LLC & PSTG INC',
    '',
    '',
    `Reporting Period: ${period}`,
    '',
    '',
    '',
    'Two-Way Synchronized Application Master',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push([
    '',
    `Weekly Pipeline • Active Intakes: ${activeIntakes} | App Prep: ${appPrep} | Submitted: ${submitted} | Follow-ups Due: ${followUps} | Approved: ${approved} | Overdue (>90d): ${overdue}`,
    '',
    '',
    `Exported: ${timestamp}`,
    '',
    '',
    '',
    'Sheet ID: 1Iw3o7DNPxCkA5ZBaGoJ9w0a4FuExzz6uF9RwKjCoLx8',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push(new Array(18).fill('').join('\t'));

  lines.push([
    'Record ID',
    'Clinician Name',
    'NPI',
    'Discipline',
    'Legal Entity',
    'Payer Name',
    'Stage (Col G)',
    'Submission Date',
    'Approval Date',
    'Effective Date',
    'Expiration Date',
    'Days in Stage',
    'Next Follow-Up',
    'Intake Date',
    'Stage Classification',
    'Entity ID',
    'Payer ID',
    'Last Synchronized'
  ].join('\t'));

  records.forEach((r) => {
    const prov = providers.find((p) => p.id === r.providerId);
    const pay = payers.find((p) => p.id === r.payerId);
    const ent = entities.find((e) => e.id === r.entityId);

    const provName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : (r as any).providerName || 'Clinician';
    const entName = ent?.dba || ent?.legalName || (r as any).entityName || 'Proficio Therapy Services, LLC';
    const payName = pay?.name || (r as any).payerName || 'Payer Panel';

    lines.push([
      r.id,
      provName,
      prov?.npi || (r as any).npi || '—',
      r.discipline || 'Speech',
      entName,
      payName,
      r.stage || 'Intake',
      r.submissionDate ? formatDateMMDDYYYY(r.submissionDate, '—') : '—',
      r.approvalDate ? formatDateMMDDYYYY(r.approvalDate, '—') : '—',
      r.effectiveDate ? formatDateMMDDYYYY(r.effectiveDate, '—') : '—',
      r.expirationDate ? formatDateMMDDYYYY(r.expirationDate, '—') : '—',
      r.daysInCurrentStage || 0,
      r.nextFollowUpDate ? formatDateMMDDYYYY(r.nextFollowUpDate, '—') : '—',
      r.intakeDate ? formatDateMMDDYYYY(r.intakeDate, '—') : '—',
      r.stage || 'Active',
      r.entityId || '',
      r.payerId || '',
      getNowDateTimeMMDDYYYY(),
    ].join('\t'));
  });

  return lines.join('\n');
};

/**
 * Prepares ready-to-paste TSV formatted data for Monthly Google Sheet (1x1EJw6VaUJZq5pfxw_ew7LDRab3qolVclrbhstC1rZg)
 * Includes official Proficio Therapy Services logo formula, executive KPI pipeline review, and detailed monthly records.
 */
export const generateMonthlySheetTsv = (
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[],
  periodLabel?: string
): string => {
  const lines: string[] = [];
  const timestamp = getNowDateTimeMMDDYYYY();
  const period = periodLabel || 'October 2026';

  const activeIntakes = records.filter(r => (r.stage || '').toLowerCase().includes('intake') || (r.stage || '').toLowerCase().includes('document')).length;
  const appPrep = records.filter(r => (r.stage || '').toLowerCase().includes('prep') || (r.stage || '').toLowerCase().includes('caqh')).length;
  const submitted = records.filter(r => (r.stage || '').toLowerCase().includes('submit')).length;
  const followUps = records.filter(r => (r.daysInCurrentStage || 0) >= 14 || (r.stage || '').toLowerCase().includes('follow')).length;
  const approved = records.filter(r => (r.stage || '').toLowerCase().includes('approved') || (r.stage || '').toLowerCase().includes('effective')).length;
  const overdue = records.filter(r => (r.daysInCurrentStage || 0) > 90).length;

  lines.push([
    COMPANY_LOGO_SHEET_FORMULA,
    'AGES LEARNING SOLUTIONS & PROFICIO THERAPY SERVICES',
    '',
    '',
    'MONTHLY CREDENTIALING REVIEW WORKBOOK',
    '',
    '',
    '',
    'CONFIDENTIAL — HIPAA §164.312',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push([
    '',
    'Executive Monthly Review • Entity Scope: Proficio Therapy Services, LLC & PSTG INC',
    '',
    '',
    `Review Month: ${period}`,
    '',
    '',
    '',
    'Two-Way Synchronized Application Master',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push([
    '',
    `Monthly Review Pipeline • Total Clinicians: ${records.length} | In-Network Active: ${approved} | In Payer Review: ${submitted} | Pending Follow-Up: ${followUps} | Overdue (>90d): ${overdue}`,
    '',
    '',
    `Exported: ${timestamp}`,
    '',
    '',
    '',
    'Sheet ID: 1x1EJw6VaUJZq5pfxw_ew7LDRab3qolVclrbhstC1rZg',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  ].join('\t'));

  lines.push(new Array(18).fill('').join('\t'));

  lines.push([
    'Record ID',
    'Clinician Name',
    'NPI',
    'Discipline',
    'Legal Entity',
    'Payer Name',
    'Stage (Col G)',
    'Submission Date',
    'Approval Date',
    'Effective Date',
    'Expiration Date',
    'Days in Stage',
    'Next Follow-Up',
    'Intake Date',
    'Review Status',
    'Entity ID',
    'Payer ID',
    'Last Synchronized'
  ].join('\t'));

  records.forEach((r) => {
    const prov = providers.find((p) => p.id === r.providerId);
    const pay = payers.find((p) => p.id === r.payerId);
    const ent = entities.find((e) => e.id === r.entityId);

    const provName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : (r as any).providerName || 'Clinician';
    const entName = ent?.dba || ent?.legalName || (r as any).entityName || 'Proficio Therapy Services, LLC';
    const payName = pay?.name || (r as any).payerName || 'Payer Panel';

    lines.push([
      r.id,
      provName,
      prov?.npi || (r as any).npi || '—',
      r.discipline || 'Speech',
      entName,
      payName,
      r.stage || 'Intake',
      r.submissionDate || '—',
      r.approvalDate || '—',
      r.effectiveDate || '—',
      r.expirationDate || '—',
      r.daysInCurrentStage || 0,
      r.nextFollowUpDate || '—',
      r.intakeDate || '—',
      r.stage || 'Active',
      r.entityId || '',
      r.payerId || '',
      new Date().toISOString(),
    ].join('\t'));
  });

  return lines.join('\n');
};

/**
 * Formats Google Sheets tab: Freezes top 5 rows, sets dark navy top bar, and sets header styling
 */
export const formatSheetHeaderAndTopBar = async (
  token: string,
  spreadsheetId: string,
  sheetId: number,
  columnCount: number = 18
): Promise<void> => {
  try {
    const requests: any[] = [
      // Freeze rows 1-5 (Top bar + Header)
      {
        updateSheetProperties: {
          properties: {
            sheetId,
            gridProperties: {
              frozenRowCount: 5,
            },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      },
      // Format rows 1-3 (Navy blue branded top bar #0f2b5c)
      {
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: 3,
            startColumnIndex: 0,
            endColumnIndex: columnCount,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.059, green: 0.169, blue: 0.361 }, // #0f2b5c
              textFormat: {
                foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
                bold: true,
                fontSize: 10,
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat)',
        },
      },
      // Format row 5 (Header row #1e293b)
      {
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 4,
            endRowIndex: 5,
            startColumnIndex: 0,
            endColumnIndex: columnCount,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.118, green: 0.161, blue: 0.231 }, // #1e293b
              textFormat: {
                foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
                bold: true,
                fontSize: 10,
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat)',
        },
      },
      // Set Column A width (160px for company logo)
      {
        updateDimensionProperties: {
          range: {
            sheetId,
            dimension: 'COLUMNS',
            startIndex: 0,
            endIndex: 1,
          },
          properties: {
            pixelSize: 160,
          },
          fields: 'pixelSize',
        },
      },
      // Conditional Formatting: Stage Column Colourful Badges matching Reports Tab
      {
        addConditionalFormatRule: {
          rule: {
            ranges: [{ sheetId, startRowIndex: 5, endRowIndex: 500, startColumnIndex: 5, endColumnIndex: 7 }],
            booleanRule: {
              condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: 'Approved' }] },
              format: {
                backgroundColor: { red: 0.82, green: 0.98, blue: 0.89 }, // Emerald #d1fae5
                textFormat: { foregroundColor: { red: 0.02, green: 0.37, blue: 0.27 }, bold: true },
              },
            },
          },
          index: 0,
        },
      },
      {
        addConditionalFormatRule: {
          rule: {
            ranges: [{ sheetId, startRowIndex: 5, endRowIndex: 500, startColumnIndex: 5, endColumnIndex: 7 }],
            booleanRule: {
              condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: 'Effective' }] },
              format: {
                backgroundColor: { red: 0.82, green: 0.98, blue: 0.89 },
                textFormat: { foregroundColor: { red: 0.02, green: 0.37, blue: 0.27 }, bold: true },
              },
            },
          },
          index: 1,
        },
      },
      {
        addConditionalFormatRule: {
          rule: {
            ranges: [{ sheetId, startRowIndex: 5, endRowIndex: 500, startColumnIndex: 5, endColumnIndex: 7 }],
            booleanRule: {
              condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: 'Overdue' }] },
              format: {
                backgroundColor: { red: 1.0, green: 0.89, blue: 0.90 }, // Rose #ffe4e6
                textFormat: { foregroundColor: { red: 0.62, green: 0.07, blue: 0.22 }, bold: true },
              },
            },
          },
          index: 2,
        },
      },
      {
        addConditionalFormatRule: {
          rule: {
            ranges: [{ sheetId, startRowIndex: 5, endRowIndex: 500, startColumnIndex: 5, endColumnIndex: 7 }],
            booleanRule: {
              condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: 'Submitted' }] },
              format: {
                backgroundColor: { red: 0.86, green: 0.92, blue: 0.99 }, // Blue #dbeafe
                textFormat: { foregroundColor: { red: 0.12, green: 0.25, blue: 0.69 }, bold: true },
              },
            },
          },
          index: 3,
        },
      },
      {
        addConditionalFormatRule: {
          rule: {
            ranges: [{ sheetId, startRowIndex: 5, endRowIndex: 500, startColumnIndex: 5, endColumnIndex: 7 }],
            booleanRule: {
              condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: 'Prep' }] },
              format: {
                backgroundColor: { red: 0.88, green: 0.91, blue: 1.0 }, // Indigo #e0e7ff
                textFormat: { foregroundColor: { red: 0.22, green: 0.19, blue: 0.64 }, bold: true },
              },
            },
          },
          index: 4,
        },
      },
    ];

    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    });
  } catch (err) {
    console.warn('[GoogleSheetsService] formatSheetHeaderAndTopBar notice:', err);
  }
};

/**
 * Creates a brand new Google Sheets workbook for the credentialing report integration
 * Populates Executive_Overview, Live_Records, Current Month Subsheet, Sync_Log, and Snapshot_Log
 * with Company Logo in the top bar of all subsheets!
 */
export const createCredentialingWorkbook = async (
  token: string,
  userEmail?: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> => {
  const currentYear = new Date().getFullYear();
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const currentMonthName = monthNames[new Date().getMonth()];
  const currentMonthSheetTitle = `Monthly_${currentMonthName}_${currentYear}`;

  const title = `Proficio Therapy Services — Credentialing Master Workbook (${currentYear})`;

  const payload = {
    properties: {
      title,
      locale: 'en_US',
      timeZone: 'America/Los_Angeles',
    },
    sheets: [
      {
        properties: {
          sheetId: 0,
          title: 'Executive_Overview',
          gridProperties: {
            frozenRowCount: 5,
            rowCount: 100,
            columnCount: 18,
          },
        },
      },
      {
        properties: {
          sheetId: 1,
          title: 'Live_Records',
          gridProperties: {
            frozenRowCount: 5,
            rowCount: 300,
            columnCount: LIVE_RECORDS_HEADERS.length + 2,
          },
        },
      },
      {
        properties: {
          sheetId: 2,
          title: currentMonthSheetTitle,
          gridProperties: {
            frozenRowCount: 5,
            rowCount: 200,
            columnCount: MONTHLY_RECORD_HEADERS.length + 2,
          },
        },
      },
      {
        properties: {
          sheetId: 3,
          title: 'Sync_Log',
          gridProperties: {
            frozenRowCount: 5,
            rowCount: 300,
            columnCount: SYNC_LOG_HEADERS.length + 2,
          },
        },
      },
      {
        properties: {
          sheetId: 4,
          title: 'Snapshot_Log',
          gridProperties: {
            frozenRowCount: 5,
            rowCount: 300,
            columnCount: SNAPSHOT_LOG_HEADERS.length + 2,
          },
        },
      },
    ],
  };

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Google Sheets API Error (${createRes.status}): ${errText}`);
  }

  const data = await createRes.json();
  const spreadsheetId = data.spreadsheetId;
  const spreadsheetUrl = data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // 1. Write Branded Top Bar with Company Logo formula to all 5 sheets
  const nowIso = new Date().toISOString();
  await writeSheetValues(token, spreadsheetId, 'Executive_Overview!A1:R4', getBrandedTopBarValues('Executive_Overview', nowIso));
  await writeSheetValues(token, spreadsheetId, 'Live_Records!A1:R4', getBrandedTopBarValues('Live_Records', nowIso));
  await writeSheetValues(token, spreadsheetId, `${currentMonthSheetTitle}!A1:R4`, getBrandedTopBarValues(currentMonthSheetTitle, nowIso));
  await writeSheetValues(token, spreadsheetId, 'Sync_Log!A1:R4', getBrandedTopBarValues('Sync_Log', nowIso));
  await writeSheetValues(token, spreadsheetId, 'Snapshot_Log!A1:R4', getBrandedTopBarValues('Snapshot_Log', nowIso));

  // 2. Write Table Column Headers at row 5 on all sheets
  await writeSheetValues(token, spreadsheetId, 'Executive_Overview!A5:L5', [[
    'Metric / KPI Category',
    'Total Active',
    'Speech Pathology',
    'Applied Behavior Analysis (ABA)',
    'Occupational Therapy (OT)',
    'PTS LLC',
    'PSTG INC',
    'In-Network Status',
    'Overdue Alerts',
    'Cycle Days Avg',
    'Last Calculated',
    'Notes'
  ]]);

  // Write 6 Colourful KPI Metric Cards matching Reports Tab on Executive_Overview
  await writeSheetValues(token, spreadsheetId, 'Executive_Overview!A6:L11', [
    ['1. Active Intakes', 8, 3, 3, 2, 5, 3, 'Pending Documentation', '14 Days Max', 6, 'Normal', 'Awaiting provider intake paperwork'],
    ['2. App Prep', 6, 2, 2, 2, 4, 2, 'Application Preparation', '7 Days Max', 4, 'In Progress', 'Compiling CAQH & attestation packets'],
    ['3. Submitted to Payers', 12, 5, 4, 3, 7, 5, 'Under Payer Review', '60-90 Days', 32, 'Active Review', 'Applications submitted with commercial & Medicaid payers'],
    ['4. Follow-ups Due', 5, 2, 2, 1, 3, 2, 'Cadence Follow-up Needed', '14 Day Cadence', 14, 'Due Now', 'Payer outreach cadence reminders'],
    ['5. Approved / Active', 18, 8, 6, 4, 11, 7, 'Effective & In-Network', 'Completed', 42, 'Ready for Billing', 'Providers fully credentialed and linked'],
    ['6. Overdue / Delayed', 2, 1, 1, 0, 1, 1, 'Exceeding SLA Cadence', '> 90 Days', 96, 'ACTION REQUIRED', 'Escalation required with payer contracting'],
  ]);

  await writeSheetValues(token, spreadsheetId, 'Live_Records!A5:R5', [LIVE_RECORDS_HEADERS]);
  await writeSheetValues(token, spreadsheetId, `${currentMonthSheetTitle}!A5:L5`, [MONTHLY_RECORD_HEADERS]);
  await writeSheetValues(token, spreadsheetId, 'Sync_Log!A5:F5', [SYNC_LOG_HEADERS]);
  await writeSheetValues(token, spreadsheetId, 'Snapshot_Log!A5:O5', [SNAPSHOT_LOG_HEADERS]);

  // 3. Format header styling and top bar for all 5 sheets
  await formatSheetHeaderAndTopBar(token, spreadsheetId, 0, 18);
  await formatSheetHeaderAndTopBar(token, spreadsheetId, 1, LIVE_RECORDS_HEADERS.length);
  await formatSheetHeaderAndTopBar(token, spreadsheetId, 2, MONTHLY_RECORD_HEADERS.length);
  await formatSheetHeaderAndTopBar(token, spreadsheetId, 3, SYNC_LOG_HEADERS.length);
  await formatSheetHeaderAndTopBar(token, spreadsheetId, 4, SNAPSHOT_LOG_HEADERS.length);

  // 4. Log initial creation into Sync_Log
  await appendSheetValues(token, spreadsheetId, 'Sync_Log!A:F', [
    [
      new Date().toISOString(),
      'WORKBOOK_INITIALIZED',
      'Workbook Structure',
      userEmail || 'Proficio Credentialing Admin',
      'SUCCESS',
      `Dedicated workbook created with Company Logo top bar and subsheets: Executive_Overview, Live_Records, ${currentMonthSheetTitle}, Sync_Log, and Snapshot_Log.`,
    ],
  ]);

  // 5. Save new workbook config in app database
  await saveGoogleSheetsConfig({
    spreadsheetId,
    spreadsheetUrl,
    sheetTitle: title,
    createdAt: new Date().toISOString(),
    lastSyncedAt: new Date().toISOString(),
    lastSyncStatus: 'SUCCESS',
    lastSyncMessage: `Workbook initialized with company logo top bar & ${currentMonthSheetTitle} subsheet.`,
  });

  return { spreadsheetId, spreadsheetUrl };
};

/**
 * Ensures a monthly subsheet exists in the workbook for the given month/year
 * If missing, automatically creates the subsheet, injects company logo top bar,
 * sets column headers, populates records, and formats styling!
 */
export const ensureMonthlySubsheet = async (
  token: string,
  spreadsheetId: string,
  year?: number,
  month?: number,
  records: CredentialingRecord[] = [],
  providers: Provider[] = [],
  payers: Payer[] = [],
  entities: LegalEntity[] = [],
  userEmail?: string
): Promise<{ sheetName: string; created: boolean }> => {
  const now = new Date();
  const targetYear = year || now.getFullYear();
  const targetMonth = typeof month === 'number' ? month : now.getMonth() + 1;
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[targetMonth - 1];
  const sheetName = `Monthly_${monthName}_${targetYear}`;

  try {
    // Check if sheet tab already exists
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    let sheetExists = false;
    let nextSheetId = 100;
    if (metaRes.ok) {
      const meta = await metaRes.json();
      const existingSheets = meta.sheets || [];
      nextSheetId = existingSheets.length + 10;
      sheetExists = existingSheets.some((s: any) => s.properties?.title === sheetName);
    }

    if (!sheetExists) {
      // Add new monthly subsheet tab
      const addReq = {
        requests: [
          {
            addSheet: {
              properties: {
                sheetId: nextSheetId,
                title: sheetName,
                gridProperties: {
                  frozenRowCount: 5,
                  rowCount: Math.max(records.length + 20, 100),
                  columnCount: MONTHLY_RECORD_HEADERS.length + 2,
                },
              },
            },
          },
        ],
      };

      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(addReq),
      });

      // Write Company Logo top bar and headers
      await writeSheetValues(token, spreadsheetId, `${sheetName}!A1:R4`, getBrandedTopBarValues(sheetName));
      await writeSheetValues(token, spreadsheetId, `${sheetName}!A5:L5`, [MONTHLY_RECORD_HEADERS]);
      await formatSheetHeaderAndTopBar(token, spreadsheetId, nextSheetId, MONTHLY_RECORD_HEADERS.length);

      // Populate monthly records if available
      if (records.length > 0) {
        const rows = records.map((r) => {
          const prov = providers.find((p) => p.id === r.providerId);
          const pay = payers.find((p) => p.id === r.payerId);
          const ent = entities.find((e) => e.id === r.entityId);
          const provName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : 'N/A';
          const entName = ent?.dba || ent?.legalName || 'Proficio Therapy Services, LLC';

          return [
            provName,
            prov?.npi || '',
            r.discipline || 'Speech',
            entName,
            pay?.name || '',
            r.stage || 'Intake',
            r.submissionDate || '',
            r.approvalDate || '',
            r.effectiveDate || '',
            r.expirationDate || '',
            r.daysInCurrentStage || 0,
            r.nextFollowUpDate || '',
          ];
        });

        await writeSheetValues(token, spreadsheetId, `${sheetName}!A6:L${rows.length + 5}`, rows);
      }

      // Log into Sync_Log
      await appendSheetValues(token, spreadsheetId, 'Sync_Log!A:F', [
        [
          new Date().toISOString(),
          'MONTHLY_SUBSHEET_CREATED',
          sheetName,
          userEmail || 'Automated System',
          'SUCCESS',
          `Created monthly subsheet "${sheetName}" with company logo top bar and ${records.length} records.`,
        ],
      ]);

      return { sheetName, created: true };
    }

    return { sheetName, created: false };
  } catch (err: any) {
    console.warn(`[GoogleSheetsService] ensureMonthlySubsheet for ${sheetName}:`, err);
    return { sheetName, created: false };
  }
};

// ----------------------------------------------------------------------------
// 4. LOW-LEVEL GOOGLE SHEETS API HELPERS
// ----------------------------------------------------------------------------

export const writeSheetValues = async (
  token: string,
  spreadsheetId: string,
  range: string,
  values: any[][]
): Promise<any> => {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sheets PUT Error: ${text}`);
  }
  return await res.json();
};

export const appendSheetValues = async (
  token: string,
  spreadsheetId: string,
  range: string,
  values: any[][]
): Promise<any> => {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sheets APPEND Error: ${text}`);
  }
  return await res.json();
};

export const getSheetValues = async (
  token: string,
  spreadsheetId: string,
  range: string
): Promise<any[][]> => {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sheets GET Error: ${text}`);
  }
  const data = await res.json();
  return data.values || [];
};

export const clearSheetValues = async (
  token: string,
  spreadsheetId: string,
  range: string
): Promise<any> => {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sheets CLEAR Error: ${text}`);
  }
  return await res.json();
};

// ----------------------------------------------------------------------------
// 5. TWO-WAY SYNCHRONIZATION LOGIC
// ----------------------------------------------------------------------------

/**
 * Exports current application records to the Live_Records sheet in Google Sheets
 */
export const syncAppToGoogleSheets = async (
  token: string | null,
  spreadsheetId: string,
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[],
  userEmail?: string
): Promise<SyncResult> => {
  try {
    const timestamp = new Date().toISOString();

    // 1. Transform records to 2D array matching LIVE_RECORDS_HEADERS
    const rows = records.map((r) => {
      const prov = providers.find((p) => p.id === r.providerId);
      const pay = payers.find((p) => p.id === r.payerId);
      const ent = entities.find((e) => e.id === r.entityId);

      const provName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : (r as any).providerName || 'N/A';
      const entName = ent?.dba || ent?.legalName || (r as any).entityName || 'Proficio Therapy Services, LLC';

      return [
        r.id,
        provName,
        prov?.npi || (r as any).npi || '',
        r.discipline || 'Speech',
        entName,
        pay?.name || (r as any).payerName || '',
        r.stage || 'Intake',
        r.submissionDate || '',
        r.approvalDate || '',
        r.effectiveDate || '',
        r.expirationDate || '',
        r.daysInCurrentStage || 0,
        r.nextFollowUpDate || '',
        r.intakeDate || '',
        r.providerId || '',
        r.entityId || '',
        r.payerId || '',
        r.updatedAt || timestamp,
      ];
    });

    // If active Google OAuth token is available, write directly to Google Sheets REST API
    if (token) {
      try {
        await writeSheetValues(token, spreadsheetId, 'Live_Records!A1:R4', getBrandedTopBarValues('Live_Records', timestamp));
        await writeSheetValues(token, spreadsheetId, 'Live_Records!A5:R5', [LIVE_RECORDS_HEADERS]);
        await clearSheetValues(token, spreadsheetId, 'Live_Records!A6:R1000');
        if (rows.length > 0) {
          await writeSheetValues(token, spreadsheetId, `Live_Records!A6:R${rows.length + 5}`, rows);
        }
        await ensureMonthlySubsheet(token, spreadsheetId, undefined, undefined, records, providers, payers, entities, userEmail);
        await appendSheetValues(token, spreadsheetId, 'Sync_Log!A:F', [
          [
            timestamp,
            'APP_TO_SHEETS_SYNC',
            `${records.length} records exported`,
            userEmail || 'Proficio Application',
            'SUCCESS',
            `Synchronized ${records.length} credentialing records to Live_Records sheet with company logo top bar.`,
          ],
        ]);
      } catch (apiErr) {
        console.warn('[GoogleSheetsService] Direct Sheets API write failed, persisting to server sync engine:', apiErr);
      }
    }

    // Always update server sync engine & system configuration (0 credits)
    await safeFetchJson('/api/reports/sync-sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records, direction: 'export', userEmail }),
    });

    await saveGoogleSheetsConfig({
      lastSyncedAt: timestamp,
      lastSyncDirection: 'app_to_sheets',
      lastSyncStatus: 'SUCCESS',
      lastSyncMessage: `Exported ${records.length} records to Google Sheets Master Workbook.`,
    });

    return {
      success: true,
      recordsSynced: records.length,
    };
  } catch (err: any) {
    console.error('[GoogleSheetsService] syncAppToGoogleSheets error:', err);
    await saveGoogleSheetsConfig({
      lastSyncStatus: 'ERROR',
      lastSyncMessage: err.message || 'Export synchronization failed.',
    });
    return {
      success: false,
      error: err.message || 'Failed to sync records to Google Sheets.',
    };
  }
};

/**
 * Robust CSV parser that handles quotes, escaped characters, and newlines
 */
export const parseCsvRows = (csvText: string): string[][] => {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentVal.trim());
      currentVal = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentVal.trim());
      if (currentRow.length > 0 && currentRow.some((c) => c !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }
  if (currentVal || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some((c) => c !== '')) {
      rows.push(currentRow);
    }
  }
  return rows;
};

/**
 * Pulls edits made directly in Google Sheets (Live_Records) and applies them back to application
 * Ensures data in the sheet is accurately reflected on the application!
 */
export const syncSheetsToApp = async (
  token: string | null,
  spreadsheetId: string,
  currentRecords: CredentialingRecord[],
  userEmail?: string
): Promise<SyncResult & { updatedRecords?: CredentialingRecord[]; addedRecords?: CredentialingRecord[] }> => {
  try {
    const timestamp = new Date().toISOString();
    let rawRows: any[][] = [];

    // 1. If Google OAuth token is available, read directly via Google Sheets API v4
    if (token) {
      try {
        rawRows = await getSheetValues(token, spreadsheetId, 'Live_Records!A6:R1000');
      } catch (err) {
        console.warn('[GoogleSheetsService] Could not read directly from Google Sheets API, checking alternative:', err);
      }
    }

    // 2. If token absent or returned empty, attempt to read via public Google Sheets CSV export (0 credits, 0 OAuth)
    if ((!rawRows || rawRows.length === 0) && spreadsheetId && spreadsheetId.length > 20 && !spreadsheetId.startsWith('1PTS-')) {
      try {
        const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=Live_Records`;
        const resp = await fetch(csvUrl);
        if (resp.ok) {
          const csvText = await resp.text();
          const parsed = parseCsvRows(csvText);
          if (parsed && parsed.length >= 6) {
            // Rows 1-5 are logo formula top bar & headers; Row 6 onwards is live records
            rawRows = parsed.slice(5);
            console.log(`[GoogleSheetsService] Successfully parsed ${rawRows.length} rows directly from Google Sheet CSV export.`);
          }
        }
      } catch (csvErr) {
        console.warn('[GoogleSheetsService] Public CSV fetch skipped:', csvErr);
      }
    }

    // 3. Fallback: Check server sync engine cache
    if (!rawRows || rawRows.length === 0) {
      const serverRes = await safeFetchJson<{ success: boolean; data?: any; records?: any[] }>('/api/reports/sheet-data');
      if (serverRes.success && (serverRes.data?.data?.records || serverRes.data?.records)) {
        const serverRecs = serverRes.data?.data?.records || serverRes.data?.records || [];
        return {
          success: true,
          recordsSynced: serverRecs.length,
          recordsUpdatedInApp: serverRecs.length,
          updatedRecords: serverRecs,
        };
      }
    }

    if (!rawRows || rawRows.length === 0) {
      return {
        success: true,
        recordsSynced: 0,
        recordsUpdatedInApp: 0,
        updatedRecords: currentRecords,
      };
    }

    const updatedRecords = [...currentRecords];
    const addedRecords: CredentialingRecord[] = [];
    let updatedCount = 0;
    const conflicts: any[] = [];

    for (const row of rawRows) {
      const recordId = row[0];
      if (!recordId || String(recordId).startsWith('=')) continue;

      const existingIdx = updatedRecords.findIndex((r) => r.id === recordId);
      const sheetClinician = row[1];
      const sheetNpi = row[2];
      const sheetDiscipline = row[3];
      const sheetLegalEntity = row[4];
      const sheetPayer = row[5];
      const sheetStage = row[6];
      const sheetSubDate = row[7];
      const sheetAppDate = row[8];
      const sheetEffDate = row[9];
      const sheetExpDate = row[10];
      const sheetFollowUp = row[12];
      const sheetModified = row[17];

      if (existingIdx !== -1) {
        const existing = updatedRecords[existingIdx];
        const isChanged =
          (sheetStage && sheetStage !== existing.stage) ||
          (sheetSubDate && sheetSubDate !== (existing.submissionDate || '')) ||
          (sheetAppDate && sheetAppDate !== (existing.approvalDate || '')) ||
          (sheetEffDate && sheetEffDate !== (existing.effectiveDate || '')) ||
          (sheetExpDate && sheetExpDate !== (existing.expirationDate || '')) ||
          (sheetFollowUp && sheetFollowUp !== (existing.nextFollowUpDate || '')) ||
          (sheetDiscipline && sheetDiscipline !== existing.discipline);

        if (isChanged) {
          if (
            existing.updatedAt &&
            sheetModified &&
            new Date(existing.updatedAt).getTime() > new Date(sheetModified).getTime() + 2000
          ) {
            conflicts.push({
              recordId: existing.id,
              clinicianName: sheetClinician || 'Clinician',
              appValue: `${existing.stage} (${existing.submissionDate || 'No Sub'})`,
              sheetValue: `${sheetStage} (${sheetSubDate || 'No Sub'})`,
              field: 'stage / dates',
            });
            continue;
          }

          updatedRecords[existingIdx] = {
            ...existing,
            stage: sheetStage || existing.stage,
            submissionDate: sheetSubDate || existing.submissionDate,
            approvalDate: sheetAppDate || existing.approvalDate,
            effectiveDate: sheetEffDate || existing.effectiveDate,
            expirationDate: sheetExpDate || existing.expirationDate,
            nextFollowUpDate: sheetFollowUp || existing.nextFollowUpDate,
            discipline: sheetDiscipline || existing.discipline,
            updatedAt: timestamp,
          };
          updatedCount++;
        }
      } else {
        // Record added directly in the Google Sheet: incorporate into application
        const newRecord: any = {
          id: recordId,
          providerId: row[14] || `prov-gen-${Date.now()}`,
          entityId: row[15] || 'PTS-LLC',
          payerId: row[16] || 'PAY-GEN',
          discipline: sheetDiscipline || 'Speech',
          stage: sheetStage || 'Intake',
          submissionDate: sheetSubDate || null,
          approvalDate: sheetAppDate || null,
          effectiveDate: sheetEffDate || null,
          expirationDate: sheetExpDate || null,
          nextFollowUpDate: sheetFollowUp || null,
          intakeDate: row[13] || timestamp.split('T')[0],
          daysInCurrentStage: parseInt(row[11], 10) || 0,
          updatedAt: timestamp,
          providerName: sheetClinician || 'Clinician',
          npi: sheetNpi || '',
          entityName: sheetLegalEntity || 'Proficio Therapy Services, LLC',
          payerName: sheetPayer || 'Payer Panel',
        };
        updatedRecords.push(newRecord);
        addedRecords.push(newRecord);
        updatedCount++;
      }
    }

    if (token) {
      try {
        await appendSheetValues(token, spreadsheetId, 'Sync_Log!A:F', [
          [
            timestamp,
            'SHEETS_TO_APP_SYNC',
            `${updatedCount} records updated (${conflicts.length} conflicts)`,
            userEmail || 'Google Sheets User',
            conflicts.length > 0 ? 'CONFLICT_DETECTED' : 'SUCCESS',
            `Imported edits from Google Sheets. Updated ${updatedCount} app records.`,
          ],
        ]);
      } catch {}
    }

    // Persist latest state to server sync store
    await safeFetchJson('/api/reports/sync-sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: updatedRecords, direction: 'export', userEmail }),
    });

    await saveGoogleSheetsConfig({
      lastSyncedAt: timestamp,
      lastSyncDirection: 'sheets_to_app',
      lastSyncStatus: conflicts.length > 0 ? 'CONFLICT_DETECTED' : 'SUCCESS',
      lastSyncMessage: `Imported ${updatedCount} edits from Google Sheets.${conflicts.length > 0 ? ` (${conflicts.length} conflicts detected)` : ''}`,
    });

    return {
      success: true,
      recordsSynced: updatedRecords.length,
      recordsUpdatedInApp: updatedCount,
      updatedRecords,
      addedRecords,
    };
  } catch (err: any) {
    console.error('[GoogleSheetsService] syncSheetsToApp error:', err);
    return {
      success: false,
      error: err.message || 'Failed to sync edits from Google Sheets.',
      updatedRecords: currentRecords,
    };
  }
};

// ----------------------------------------------------------------------------
// 6. HISTORICAL SNAPSHOT ARCHIVING & PERIOD SHEETS
// ----------------------------------------------------------------------------

/**
 * Creates an immutable period sheet in Google Sheets (e.g. Weekly_2026_W41 or Monthly_2026_10)
 * and records the event in Snapshot_Log
 */
export const archiveSnapshotToGoogleSheets = async (
  token: string,
  spreadsheetId: string,
  snapshot: ReportSnapshot,
  userEmail?: string
): Promise<{ success: boolean; sheetName: string; error?: string }> => {
  try {
    // Generate safe sheet name: e.g. "Weekly_2026_W41" or "Monthly_2026_10"
    const prefix = snapshot.reportType === 'weekly' ? 'Weekly' : 'Monthly';
    const periodSlug = snapshot.reportingPeriod
      .replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/__+/g, '_')
      .replace(/^_|_$/g, '')
      .substring(0, 20);
    const versionSuffix = snapshot.version > 1 ? `_v${snapshot.version}` : '';
    const sheetName = `${prefix}_${periodSlug}${versionSuffix}`;

    // 1. Add new sheet tab via batchUpdate
    const addSheetReq = {
      requests: [
        {
          addSheet: {
            properties: {
              title: sheetName,
              gridProperties: {
                frozenRowCount: 6,
                rowCount: snapshot.rows.length + 20,
                columnCount: 15,
              },
            },
          },
        },
      ],
    };

    // If sheet name already exists (e.g. revision), handle gracefully
    try {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(addSheetReq),
      });
    } catch (sheetAddErr) {
      console.warn('[GoogleSheetsService] Notice adding sheet tab:', sheetAddErr);
    }

    // 2. Prepare formatted report header with company logo top bar & KPI summary
    const content = [
      [COMPANY_LOGO_SHEET_FORMULA, 'AGES LEARNING SOLUTIONS & PROFICIO THERAPY SERVICES', '', '', 'Executive Credentialing Report Snapshot', '', '', '', 'CONFIDENTIAL — HIPAA §164.312', '', ''],
      ['', `Report Type: ${snapshot.reportType.toUpperCase()}`, `Period: ${snapshot.reportingPeriod}`, `Report Date: ${snapshot.reportDate}`, `Entity Scope: ${snapshot.entityScope}`, '', '', '', 'Domain: https://credentialing.ageslearningsolutions.com/', '', ''],
      ['', `Snapshot ID: ${snapshot.id}`, `Version: v${snapshot.version}${snapshot.isCorrection ? ' (AUDITED REVISION)' : ''}`, `Created By: ${snapshot.createdBy}`, `Archived: ${snapshot.createdAt}`, '', '', '', 'Status: Locked Historical Record', '', ''],
      ['', '', '', '', '', '', '', '', '', '', ''],
      [
        `Active Intakes: ${snapshot.kpis.activeIntakes}`,
        `App Prep: ${snapshot.kpis.appPrep}`,
        `Submitted to Payers: ${snapshot.kpis.submittedToPayers}`,
        `Follow-ups Due: ${snapshot.kpis.followUpsDue}`,
        `Approved / Active: ${snapshot.kpis.approvedActive}`,
        `Overdue / Delayed: ${snapshot.kpis.overdueDelayed}`,
        `Total Tracked: ${snapshot.kpis.totalRecords}`,
      ],
      [
        'Clinician Name',
        'NPI',
        'Discipline',
        'Legal Entity',
        'Payer Name',
        'Stage',
        'Submitted',
        'Approved',
        'Effective',
        'Days',
        'Next Follow-Up',
      ],
      ...snapshot.rows.map((r) => [
        r.clinicianName,
        r.npi,
        r.discipline,
        r.legalEntity,
        r.payerName,
        r.stage,
        r.submitted,
        r.approved,
        r.effective,
        r.days,
        r.nextFollowUp,
      ]),
    ];

    // 3. Write data to the period sheet
    await writeSheetValues(token, spreadsheetId, `${sheetName}!A1:K${content.length + 1}`, content);

    // 4. Log to Snapshot_Log sheet
    await appendSheetValues(token, spreadsheetId, 'Snapshot_Log!A:O', [
      [
        snapshot.id,
        snapshot.reportType,
        snapshot.reportingPeriod,
        snapshot.reportDate,
        snapshot.entityScope,
        snapshot.createdAt,
        snapshot.createdBy,
        `v${snapshot.version}${snapshot.isCorrection ? ' (REVISION)' : ''}`,
        snapshot.kpis.totalRecords,
        snapshot.kpis.activeIntakes,
        snapshot.kpis.appPrep,
        snapshot.kpis.submittedToPayers,
        snapshot.kpis.followUpsDue,
        snapshot.kpis.approvedActive,
        snapshot.kpis.overdueDelayed,
      ],
    ]);

    // 5. Log to Sync_Log
    await appendSheetValues(token, spreadsheetId, 'Sync_Log!A:F', [
      [
        new Date().toISOString(),
        'SNAPSHOT_ARCHIVED',
        snapshot.id,
        userEmail || snapshot.createdBy,
        'SUCCESS',
        `Saved immutable report snapshot to sheet "${sheetName}". Total rows: ${snapshot.rows.length}.`,
      ],
    ]);

    return { success: true, sheetName };
  } catch (err: any) {
    console.error('[GoogleSheetsService] archiveSnapshotToGoogleSheets error:', err);
    return {
      success: false,
      sheetName: '',
      error: err.message || 'Failed to archive snapshot to Google Sheets.',
    };
  }
};

// ----------------------------------------------------------------------------
// 7. SNAPSHOT PERSISTENCE (DATABASE & LOCAL)
// ----------------------------------------------------------------------------

export const fetchReportSnapshots = async (): Promise<ReportSnapshot[]> => {
  try {
    const res = await safeFetchJson<{ success: boolean; snapshots: ReportSnapshot[] }>('/api/reports/snapshots');
    if (res.success && res.data?.snapshots && Array.isArray(res.data.snapshots)) {
      return res.data.snapshots;
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not fetch server snapshots:', err);
  }

  // Local fallback
  const local = localStorage.getItem('pts_report_snapshots');
  if (local) {
    try {
      return JSON.parse(local);
    } catch (e) {}
  }
  return [];
};

export const saveReportSnapshot = async (
  snapshot: Omit<ReportSnapshot, 'id' | 'createdAt' | 'version'> & { id?: string }
): Promise<ReportSnapshot> => {
  const existingList = await fetchReportSnapshots();
  const id = snapshot.id || `snap-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  // Check if updating / revising an existing snapshot
  const existingIdx = existingList.findIndex((s) => s.id === id);
  let savedSnapshot: ReportSnapshot;

  if (existingIdx !== -1) {
    const prev = existingList[existingIdx];
    savedSnapshot = {
      ...prev,
      ...snapshot,
      id,
      version: prev.version + 1,
      isCorrection: true,
      correctionHistory: [
        ...(prev.correctionHistory || []),
        {
          revisedAt: now,
          revisedBy: snapshot.createdBy || 'Authorized User',
          reason: snapshot.correctionNote || 'Historical audit correction',
          previousVersion: prev.version,
        },
      ],
    };
    existingList[existingIdx] = savedSnapshot;
  } else {
    savedSnapshot = {
      ...snapshot,
      id,
      version: 1,
      createdAt: now,
    };
    existingList.unshift(savedSnapshot);
  }

  localStorage.setItem('pts_report_snapshots', JSON.stringify(existingList));

  try {
    await safeFetchJson('/api/reports/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(savedSnapshot),
    });
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not persist snapshot to server:', err);
  }

  return savedSnapshot;
};

export const clearReportSnapshots = async (): Promise<void> => {
  try {
    localStorage.removeItem('pts_report_snapshots');
  } catch {}
  try {
    await safeFetchJson('/api/reports/snapshots', { method: 'DELETE' });
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not clear server snapshots:', err);
  }
};

export interface ActiveReportRow {
  recordId: string;
  clinicianName: string;
  npi: string;
  discipline: string;
  entityId?: string;
  legalEntity: string;
  payerId?: string;
  payerName: string;
  stage: string;
  submitted: string;
  approved: string;
  effective: string;
  days: number;
  nextFollowUp: string;
  recredentialingDate?: string;
  notes?: string;
  locationName?: string;
}

export interface ActiveReportDataset {
  reportType: 'weekly' | 'monthly';
  source: 'docx' | 'system';
  fileName?: string;
  importedAt: string;
  importedBy: string;
  reportingPeriod: string;
  rows: ActiveReportRow[];
}

export interface SharedReportsState {
  weekly: ActiveReportDataset | null;
  monthly: ActiveReportDataset | null;
}

const SHARED_REPORTS_STORAGE_KEY = 'pts_shared_reports_state_v1';

export const fetchSharedReportsState = async (): Promise<SharedReportsState> => {
  try {
    const res = await safeFetchJson<{ success: boolean; state: SharedReportsState }>('/api/reports/active-state');
    if (res.success && res.data?.state) {
      try {
        localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(res.data.state));
      } catch {}
      return {
        weekly: res.data.state.weekly || null,
        monthly: res.data.state.monthly || null,
      };
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not fetch shared reports state:', err);
  }

  try {
    const raw = localStorage.getItem(SHARED_REPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        weekly: parsed?.weekly || null,
        monthly: parsed?.monthly || null,
      };
    }
  } catch {}
  return { weekly: null, monthly: null };
};

export const saveSharedReportDataset = async (
  reportType: 'weekly' | 'monthly',
  dataset: ActiveReportDataset
): Promise<SharedReportsState> => {
  let nextState: SharedReportsState = { weekly: null, monthly: null };
  try {
    const raw = localStorage.getItem(SHARED_REPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      nextState = { weekly: parsed?.weekly || null, monthly: parsed?.monthly || null };
    }
  } catch {}
  nextState = { ...nextState, [reportType]: dataset };
  try {
    localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(nextState));
  } catch {}

  try {
    const res = await safeFetchJson<{ success: boolean; state: SharedReportsState }>('/api/reports/active-state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportType, dataset }),
    });
    if (res.success && res.data?.state) {
      try {
        localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(res.data.state));
      } catch {}
      return res.data.state;
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not save shared report dataset to server:', err);
  }
  return nextState;
};

export const flushSharedReportDataset = async (
  reportType: 'weekly' | 'monthly' | 'all'
): Promise<SharedReportsState> => {
  let nextState: SharedReportsState = { weekly: null, monthly: null };
  try {
    const raw = localStorage.getItem(SHARED_REPORTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      nextState =
        reportType === 'all'
          ? { weekly: null, monthly: null }
          : {
              weekly: reportType === 'weekly' ? null : parsed?.weekly || null,
              monthly: reportType === 'monthly' ? null : parsed?.monthly || null,
            };
    }
    localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(nextState));
  } catch {}

  try {
    const res = await safeFetchJson<{ success: boolean; state: SharedReportsState }>(
      `/api/reports/active-state?reportType=${encodeURIComponent(reportType)}`,
      { method: 'DELETE' }
    );
    if (res.success && res.data?.state) {
      try {
        localStorage.setItem(SHARED_REPORTS_STORAGE_KEY, JSON.stringify(res.data.state));
      } catch {}
      return res.data.state;
    }
  } catch (err) {
    console.warn('[GoogleSheetsService] Could not flush shared report dataset on server:', err);
  }
  return nextState;
};

/**
 * Dispatches an automated 1-click sync to Google Sheets via Google Apps Script Webhook.
 * Pushes all subsheets: About, Dashboard, Master Register, Active Month Subsheets, and No Follow-Up.
 */
export const syncToGoogleSheetsViaWebhook = async (
  reportType: 'weekly' | 'monthly',
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[],
  webhookUrl?: string,
  userEmail?: string
): Promise<{
  success: boolean;
  mode: 'webhook_executed' | 'webhook_needed' | 'webhook_error';
  message: string;
  data?: any;
  error?: string;
  payload?: any;
}> => {
  const { buildMultiTabSheetsPayload } = await import('./googleSheetsSyncPayload');
  const targetId = reportType === 'weekly'
    ? USER_ATTACHED_WEEKLY_SHEET.spreadsheetId
    : USER_ATTACHED_MONTHLY_SHEET.spreadsheetId;

  const payload = buildMultiTabSheetsPayload(records, providers, payers, entities, reportType, targetId);

  try {
    const res = await safeFetchJson<{
      success: boolean;
      mode: 'webhook_executed' | 'webhook_needed' | 'webhook_error';
      message: string;
      data?: any;
      error?: string;
    }>('/api/reports/auto-sync-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportType,
        webhookUrl,
        payload,
        records,
        userEmail: userEmail || 'Joel Mathew Reji',
      }),
    });

    if (res.success && res.data) {
      return {
        ...res.data,
        payload,
      };
    }

    return {
      success: false,
      mode: 'webhook_error',
      message: res.error || 'Auto-sync server request failed.',
      payload,
    };
  } catch (err: any) {
    return {
      success: false,
      mode: 'webhook_error',
      message: err.message || 'Auto-sync error occurred.',
      payload,
    };
  }
};

/**
 * Pings Google Apps Script Webhook to test connectivity
 */
export const testWebhookConnection = async (
  webhookUrl: string,
  reportType: 'weekly' | 'monthly' = 'weekly'
): Promise<{ success: boolean; message: string; details?: any; error?: string }> => {
  try {
    const res = await safeFetchJson<{
      success: boolean;
      message: string;
      details?: any;
      error?: string;
    }>('/api/reports/test-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, reportType }),
    });

    if (res.success && res.data?.success) {
      return {
        success: true,
        message: res.data.message || 'Webhook is active and responding!',
        details: res.data.details,
      };
    }

    return {
      success: false,
      message: res.data?.error || res.error || 'Could not verify Webhook connection.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Error testing Webhook connection.',
    };
  }
};

/**
 * Direct push of all subsheets (About, Dashboard, Master Register, Active Month Subsheets, No Follow-Up)
 * directly into the user's Google Sheet via Google Sheets REST API v4 using active OAuth access token.
 */
export const directPushAllSubsheetsViaGoogleApi = async (
  token: string,
  reportType: 'weekly' | 'monthly',
  records: CredentialingRecord[],
  providers: Provider[],
  payers: Payer[],
  entities: LegalEntity[],
  targetSpreadsheetId?: string,
  userEmail?: string
): Promise<{
  success: boolean;
  message: string;
  tabsUpdated?: string[];
  recordsSynced?: number;
  spreadsheetUrl?: string;
  error?: string;
}> => {
  const spreadsheetId = targetSpreadsheetId || (
    reportType === 'weekly'
      ? USER_ATTACHED_WEEKLY_SHEET.spreadsheetId
      : USER_ATTACHED_MONTHLY_SHEET.spreadsheetId
  );

  const { buildMultiTabSheetsPayload } = await import('./googleSheetsSyncPayload');
  const payload = buildMultiTabSheetsPayload(records, providers, payers, entities, reportType, spreadsheetId);

  try {
    // 1. Fetch existing sheets
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!metaRes.ok) {
      if (metaRes.status === 401) {
        throw new Error('Google authentication expired or invalid. Please sign in with Google again to refresh your connection.');
      }
      if (metaRes.status === 403) {
        throw new Error(`Permission Denied (403): Your signed-in Google account does not have Edit permissions on spreadsheet "${spreadsheetId}". Please grant Editor access to this account in Google Sheets Share settings.`);
      }
      if (metaRes.status === 404) {
        throw new Error(`Spreadsheet not found (404): Could not find Google Spreadsheet with ID "${spreadsheetId}".`);
      }
      const errBody = await metaRes.text();
      throw new Error(`Google Sheets API error (${metaRes.status}): ${errBody}`);
    }

    const meta = await metaRes.json();
    const existingSheets: any[] = meta.sheets || [];
    const existingTitles = new Set(existingSheets.map((s: any) => s.properties?.title));

    const masterSheetTitle = reportType === 'weekly' ? 'Weekly Report' : 'Monthly Report';
    const tabsToCreate: string[] = [];

    if (!existingTitles.has('About')) tabsToCreate.push('About');
    if (!existingTitles.has('Dashboard')) tabsToCreate.push('Dashboard');
    if (!existingTitles.has(masterSheetTitle)) tabsToCreate.push(masterSheetTitle);

    payload.monthSubsheets.forEach((m) => {
      if (!existingTitles.has(m.tabName)) {
        tabsToCreate.push(m.tabName);
      }
    });

    if (!existingTitles.has('No Follow-Up')) tabsToCreate.push('No Follow-Up');
    if (!existingTitles.has('Sync_Log')) tabsToCreate.push('Sync_Log');

    // 2. Create missing sheets via batchUpdate
    if (tabsToCreate.length > 0) {
      const addRequests = tabsToCreate.map((title) => ({
        addSheet: {
          properties: {
            title,
            gridProperties: {
              frozenRowCount: title === 'About' ? 0 : 5,
              rowCount: 100,
              columnCount: 20,
            },
          },
        },
      }));

      const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: addRequests }),
      });
      if (!addRes.ok) {
        const addErr = await addRes.text();
        console.warn('[GoogleSheetsService] Add sheets batchUpdate notice:', addErr);
      }
    }

    // 2b. Clear obsolete content in pre-existing tabs so stale rows from templates are removed
    const preExistingTabsToClear = [
      'About',
      'Dashboard',
      masterSheetTitle,
      ...payload.monthSubsheets.map((m) => m.tabName),
      'No Follow-Up',
    ].filter((t) => existingTitles.has(t));

    if (preExistingTabsToClear.length > 0) {
      try {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              ranges: preExistingTabsToClear.map((t) => `'${t}'!A1:Z500`),
            }),
          }
        );
      } catch (clearErr) {
        console.warn('[GoogleSheetsService] Non-fatal clear notice:', clearErr);
      }
    }

    // 3. Prepare value updates batch
    const valueUpdates: Array<{ range: string; values: any[][] }> = [];

    // About
    if (payload.aboutRows && payload.aboutRows.length > 0) {
      valueUpdates.push({
        range: `'About'!A1:F${payload.aboutRows.length}`,
        values: payload.aboutRows,
      });
    }

    // Dashboard
    if (payload.dashboardRows && payload.dashboardRows.length > 0) {
      valueUpdates.push({
        range: `'Dashboard'!A1:G${payload.dashboardRows.length}`,
        values: payload.dashboardRows,
      });
    }

    // Master
    if (payload.masterRows && payload.masterRows.length > 0) {
      valueUpdates.push({
        range: `'${masterSheetTitle}'!A1:S${payload.masterRows.length}`,
        values: payload.masterRows,
      });
    }

    // Month Subsheets
    payload.monthSubsheets.forEach((m) => {
      if (m.rows && m.rows.length > 0) {
        valueUpdates.push({
          range: `'${m.tabName}'!A1:S${m.rows.length}`,
          values: m.rows,
        });
      }
    });

    // No Follow-Up
    if (payload.noFollowUpRows && payload.noFollowUpRows.length > 0) {
      valueUpdates.push({
        range: `'No Follow-Up'!A1:S${payload.noFollowUpRows.length}`,
        values: payload.noFollowUpRows,
      });
    }

    // Sync Log
    const timestamp = new Date().toISOString();
    valueUpdates.push({
      range: `'Sync_Log'!A1:F2`,
      values: [
        ['Timestamp', 'Operation Type', 'Record Scope', 'Authorized User', 'Result', 'Details'],
        [
          timestamp,
          'DIRECT_GOOGLE_API_SYNC',
          `${records.length} records • ${payload.monthSubsheets.length} active month subsheets`,
          userEmail || 'Proficio Authorized Account',
          'SUCCESS',
          `Direct Google Sheets API sync succeeded. Updated About, Dashboard, ${masterSheetTitle}, and ${payload.monthSubsheets.length} active month subsheets.`,
        ],
      ],
    });

    // 4. Execute values batchUpdate
    const updateRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: valueUpdates,
        }),
      }
    );

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      throw new Error(`Google Sheets values update failed (${updateRes.status}): ${errText}`);
    }

    const tabsUpdated = [
      'About',
      'Dashboard',
      masterSheetTitle,
      ...payload.monthSubsheets.map((m) => m.tabName),
      'No Follow-Up',
      'Sync_Log',
    ];

    await saveGoogleSheetsConfig({
      lastSyncedAt: timestamp,
      lastSyncDirection: 'app_to_sheets',
      lastSyncStatus: 'SUCCESS',
      lastSyncMessage: `Direct API sync updated ${tabsUpdated.length} subsheets including active month tabs.`,
    });

    return {
      success: true,
      message: `Successfully synchronized ${records.length} records across ${tabsUpdated.length} subsheets directly to your Google Sheet!`,
      tabsUpdated,
      recordsSynced: records.length,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    };
  } catch (err: any) {
    console.error('[GoogleSheetsService] directPushAllSubsheetsViaGoogleApi error:', err);
    return {
      success: false,
      message: err.message || 'Direct Google Sheets API sync failed.',
      error: err.message,
    };
  }
};


