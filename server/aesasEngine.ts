import { Resend } from 'resend';
import path from 'path';
import fs from 'fs';
import {
  SYSTEM_TIMEZONE,
  getPstNowParts,
  getPstTodayKey,
  getPstTodayMMDDYYYY,
  getPstNowTimeHHMM,
  toPstComparableDateKey,
  addDaysPstMMDDYYYY,
  formatPstMMDDYYYY,
  diffCalendarDaysFromPstToday,
  formatPstTimestamp,
  formatPstMonthYear,
  normalizeHHMM,
  pstDateTimeToUtcIso,
  isPstDateTimeDueNowOrPast,
} from './pstTime.ts';
import { getReadableDataPath, getWritableDataPath, getBundledAssetPath } from './runtimeStorage.ts';

export interface AesasTemplate {
  id: string;
  name: string;
  code: 'onboarding' | 'pending_reminder' | 'recredentialing' | 'test';
  to: string;
  subject: string;
  cc: string;
  body: string;
  description: string;
  updatedAt: string;
}

export interface AesasReminderItem {
  id: string;
  templateCode: 'onboarding' | 'pending_reminder' | 'recredentialing' | 'test' | 'matrix_reminder' | string;
  recipientEmail: string;
  cc?: string;
  subject: string;
  customBody?: string;
  scheduledDate: string; // MM-DD-YYYY or YYYY-MM-DD (interpreted in PST)
  scheduledTime: string; // HH:mm (PST)
  employeeId?: string;
  employeeName?: string;
  payerId?: string;
  payerName?: string;
  entityId?: string;
  status: 'scheduled' | 'pending' | 'sent' | 'failed' | 'overdue';
  sentAt?: string;
  lastSentPstDate?: string;
  lastDeliverySimulated?: boolean;
  error?: string;
  resendId?: string;
  resendScheduled?: boolean;
  scheduledResendId?: string;
  confirmationResendId?: string;
  consecutiveDays: number;
  autoRepeatDaily?: boolean;
  responsiblePerson?: string;
  overdueExplanation?: string;
  createdBy?: string;
  createdAt: string;
  notes?: string;
}

export interface AesasGlobalConfig {
  globalSentToEmail: string;
  globalCcRoster: string[];
  fromEmail: string;
  lastMonthlyDigestPstDate?: string;
}

const CC_ROSTER_FILE = 'aesas_cc_roster.json';
const CONFIG_FILE = 'aesas_config.json';
const QUEUE_FILE = 'aesas_queue.json';
const LOGS_FILE = 'aesas_logs.json';

export const CREDENTIALING_HEAD_EMAILS: string[] = [];

export const SYSTEM_ADMIN_EMAILS: string[] = [];

function readDiskConfig(): Record<string, any> {
  try {
    const configPath = getReadableDataPath(CONFIG_FILE);
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) || {};
    }
  } catch {}
  return {};
}

function writeDiskConfig(data: Record<string, any>): void {
  try {
    const existing = readDiskConfig();
    fs.writeFileSync(getWritableDataPath(CONFIG_FILE), JSON.stringify({ ...existing, ...data }, null, 2), 'utf8');
  } catch (err) {
    console.warn('[AESAS] Could not write config file:', err);
  }
}

export function getResendApiKey(): string {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) {
    return process.env.RESEND_API_KEY.trim();
  }
  if ((globalThis as any).__RESEND_API_KEY) {
    return String((globalThis as any).__RESEND_API_KEY).trim();
  }
  const disk = readDiskConfig();
  if (disk.resendApiKey && typeof disk.resendApiKey === 'string' && disk.resendApiKey.trim().startsWith('re_')) {
    return disk.resendApiKey.trim();
  }
  return '';
}

const initialDiskConfig = readDiskConfig();

export function normalizeCredoraSender(raw?: string): string {
  const defaultSender = 'Credora System Message <mail@credentialing.ageslearningsolutions.com>';
  if (!raw || !raw.trim()) return defaultSender;
  const trimmed = raw.trim();
  if (/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(trimmed)) {
    return `Credora System Message <${trimmed}>`;
  }
  return trimmed.replace(
    /^(?:AGES\s*&\s*Proficio|Proficio\s*&\s*AGES)\s+Credentialing(?:\s+Hub)?\s*(<[^>]+>)$/i,
    'Credora System Message $1'
  );
}

let aesasConfig: AesasGlobalConfig = {
  globalSentToEmail: initialDiskConfig.globalSentToEmail || '',
  globalCcRoster: (() => {
    try {
      const ccPath = getReadableDataPath(CC_ROSTER_FILE);
      if (fs.existsSync(ccPath)) {
        const parsed = JSON.parse(fs.readFileSync(ccPath, 'utf8'));
        if (Array.isArray(parsed)) {
          return parsed.filter((e) => typeof e === 'string' && e.includes('@'));
        }
      }
    } catch (err) {
      console.warn('[AESAS] Could not read saved CC roster file:', err);
    }
    return [];
  })(),
  fromEmail: normalizeCredoraSender(initialDiskConfig.fromEmail || process.env.RESEND_FROM_EMAIL),
  lastMonthlyDigestPstDate: initialDiskConfig.lastMonthlyDigestPstDate || '',
};

export const getProgrammedCcRoster = (): string[] => {
  return Array.isArray(aesasConfig.globalCcRoster) ? aesasConfig.globalCcRoster : [];
};

export const updateProgrammedCcRoster = (roster: string[]): string[] => {
  const cleaned = (roster || [])
    .map((e) => (typeof e === 'string' ? e.trim().toLowerCase() : ''))
    .filter((e) => e && e.includes('@'));
  aesasConfig.globalCcRoster = cleaned;
  try {
    fs.writeFileSync(getWritableDataPath(CC_ROSTER_FILE), JSON.stringify(cleaned, null, 2), 'utf8');
  } catch (err) {
    console.warn('[AESAS] Could not write CC roster file:', err);
  }
  return aesasConfig.globalCcRoster;
};

const TEMPLATES_FILE = 'aesas_templates.json';

export const DEFAULT_AESAS_TEMPLATES: AesasTemplate[] = [
  {
    id: 'tmpl-1',
    name: '1. Onboarding to System',
    code: 'onboarding',
    to: '{employee_email}',
    cc: '',
    subject: 'Welcome to Credora System Message — Your Access Credentials & Setup Notice',
    body: `Dear {employee_name},

Welcome to the AGES Learning Solutions & Proficio Speech Therapy Group Credentialing Network.

Your administrative staff profile has been provisioned:
• Access Portal: https://proficiotherapy.com/login
• Assigned System Role: {role_title}
• Authorized Operating Entity: {entity_name}
• Primary Login Email: {employee_email}
• Temporary Initial Password: {temporary_password}

MANDATORY FIRST-LOGIN SECURITY POLICY:
Upon your first authentication, you are required by organizational security policy to immediately update your password and verify your profile contact information.

If you encounter any questions or require additional authorization, please contact your credentialing administrator immediately.

Best regards,
Credentialing Operations & Systems Governance`,
    description: 'Dispatched when a credentialing lead or employee is provisioned in the system. Contains initial credentials and first-login password update reminder. Note: Excluded from CC Roster.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tmpl-2',
    name: '2. Pending Insurance Credentialing Reminder',
    code: 'pending_reminder',
    to: '{responsible_email}',
    cc: '',
    subject: 'ACTION REQUIRED: Pending Insurance Enrollment Reminder — {employee_name} ({payer_name})',
    body: `ATTENTION: Credentialing Operations & Provider Enrollment

This is an automated AESAS reminder regarding pending insurance credentialing:

• Clinician / Employee: {employee_name}
• Insurance Payer: {payer_name}
• Operating Entity: {entity_name}
• Primary Location: {location_name}
• Scheduled Alert Date & Time: {reminder_datetime}
• Current Status: PENDING ENROLLMENT
• Days Pending: {days_pending}

REASON FOR EMAIL:
Insurance enrollment for this clinician is currently pending attachment, verification, or payer response.

CONSECUTIVE ALERT STATUS:
This reminder will recur daily until the clinician's insurance status is updated to Approved with start/expiration dates, or documented with an approved status change.

Responsible Staff: {responsible_person}
Proficio Therapy Services Automated Email Alert System (AESAS)`,
    description: 'Sent per employee and per pending insurance on the chosen Date & Time. Automatically resends the next day if no change is done on that employee profile.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tmpl-3',
    name: '3. Re-credentialing & Expiration Alert',
    code: 'recredentialing',
    to: '{recipient_email}',
    cc: '',
    subject: 'EXPIRATION ALERT: {employee_name} — {payer_name} Deadline Notice',
    body: `Dear Credentialing Lead & System Administrator,

This is an AESAS re-credentialing and expiration compliance alert regarding:

• Clinician / Employee: {employee_name}
• License / NPI: {npi_number}
• Insurance Payer / Panel: {payer_name}
• Entity Affiliation: {entity_name}
• Effective Expiration Date: {expiration_date}
• Cycle Stage: {recred_cycle_stage}

ACTION REQUIRED:
Please ensure all updated CAQH attestations, current malpractice COI, and updated state licenses are collected and transmitted to {payer_name} to avoid payer claim interruption or de-credentialing.

RECIPIENT ROUTING:
Dispatched strictly to authorized system-account employees:
• Credentialing Lead / Specialist
• System Administrator

Dispatched by: Automated Email Sending Alert System (AESAS)
Proficio Therapy Services & AGES Learning Solutions`,
    description: 'Dispatched strictly to system-account employees (Credentialing Leads, Specialists, and System Administrators) at scheduled dates/times. Never sent to clinical staff.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tmpl-4',
    name: '4. A TEST EMAIL (System Admin Only)',
    code: 'test',
    to: '{admin_email}',
    cc: '',
    subject: 'AESAS Resend API Operational Health Verification — TEST DISPATCH',
    body: `SYSTEM ADMINISTRATOR OPERATIONAL VERIFICATION

This is an automated diagnostic test email generated by the AESAS (Automated Email Sending Alert System) utilizing the Resend API.

Diagnostic Parameters:
• Dispatch Timestamp: {current_timestamp}
• Environment: Production / Sandboxed Cloud
• Server Port: 3000
• Resend API Provider Status: ACTIVE & COMPLIANT
• Target Administrator: {admin_name} ({admin_email})
• Operating Entities Monitored: AGES Learning Solutions, Proficio Therapy Services, Child's Play Therapy Services

All AESAS background alert daemons, scheduled reminders, and consecutive dispatch mechanisms are verified and functional.`,
    description: 'Dedicated template for System Administrators to verify live Resend API delivery and CC-roster routing.',
    updatedAt: new Date().toISOString(),
  },
];

let aesasTemplates: AesasTemplate[] = (() => {
  try {
    const templatesPath = getReadableDataPath(TEMPLATES_FILE);
    if (fs.existsSync(templatesPath)) {
      const parsed = JSON.parse(fs.readFileSync(templatesPath, 'utf8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[AESAS] Could not read saved templates file:', err);
  }
  return JSON.parse(JSON.stringify(DEFAULT_AESAS_TEMPLATES));
})();

let aesasQueue: AesasReminderItem[] = (() => {
  try {
    const queuePath = getReadableDataPath(QUEUE_FILE);
    if (fs.existsSync(queuePath)) {
      const parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[AESAS] Could not read saved queue file:', err);
  }
  return [];
})();

let aesasExecutionLogs: any[] = (() => {
  try {
    const logsPath = getReadableDataPath(LOGS_FILE);
    if (fs.existsSync(logsPath)) {
      const parsed = JSON.parse(fs.readFileSync(logsPath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[AESAS] Could not read saved logs file:', err);
  }
  return [];
})();

function persistAesasQueue(): void {
  try {
    fs.writeFileSync(getWritableDataPath(QUEUE_FILE), JSON.stringify(aesasQueue, null, 2), 'utf8');
  } catch (err) {
    console.warn('[AESAS] Could not write queue file:', err);
  }
}

function persistAesasLogs(): void {
  try {
    fs.writeFileSync(getWritableDataPath(LOGS_FILE), JSON.stringify(aesasExecutionLogs.slice(0, 500), null, 2), 'utf8');
  } catch (err) {
    console.warn('[AESAS] Could not write logs file:', err);
  }
}

export const clearAesasQueue = (): void => {
  aesasQueue = [];
  persistAesasQueue();
};

export const clearAesasLogs = (): void => {
  aesasExecutionLogs = [];
  persistAesasLogs();
};

export const getAesasConfig = (): AesasGlobalConfig & {
  resendConfigured: boolean;
  timezone: string;
  currentPstTimestamp: string;
} => {
  const key = getResendApiKey();
  return {
    ...aesasConfig,
    resendConfigured: Boolean(key && key.startsWith('re_')),
    timezone: SYSTEM_TIMEZONE,
    currentPstTimestamp: formatPstTimestamp(),
  };
};

export const updateAesasConfig = (
  updates: Partial<AesasGlobalConfig & { resendApiKey?: string }>
): AesasGlobalConfig & { resendConfigured: boolean; timezone: string; currentPstTimestamp: string } => {
  const diskPatch: Record<string, any> = {};
  if (typeof updates.resendApiKey === 'string') {
    const cleanKey = updates.resendApiKey.trim();
    if (cleanKey && cleanKey.startsWith('re_')) {
      process.env.RESEND_API_KEY = cleanKey;
      (globalThis as any).__RESEND_API_KEY = cleanKey;
      diskPatch.resendApiKey = cleanKey;
    } else if (cleanKey === '') {
      delete process.env.RESEND_API_KEY;
      delete (globalThis as any).__RESEND_API_KEY;
      diskPatch.resendApiKey = '';
    }
  }
  if (typeof updates.fromEmail === 'string' && updates.fromEmail.trim()) {
    aesasConfig.fromEmail = normalizeCredoraSender(updates.fromEmail.trim());
    diskPatch.fromEmail = aesasConfig.fromEmail;
  }
  if (typeof updates.globalSentToEmail === 'string') {
    aesasConfig.globalSentToEmail = updates.globalSentToEmail.trim();
    diskPatch.globalSentToEmail = aesasConfig.globalSentToEmail;
  }
  if (Array.isArray(updates.globalCcRoster)) {
    updateProgrammedCcRoster(updates.globalCcRoster);
  }
  if (Object.keys(diskPatch).length > 0) {
    writeDiskConfig(diskPatch);
  }
  return getAesasConfig();
};

export const getAesasTemplates = (): AesasTemplate[] => {
  return aesasTemplates;
};

export const updateAesasTemplate = (id: string, updates: Partial<AesasTemplate>): AesasTemplate | null => {
  const idx = aesasTemplates.findIndex((t) => t.id === id || t.code === id);
  if (idx === -1) return null;
  aesasTemplates[idx] = {
    ...aesasTemplates[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  try {
    fs.writeFileSync(getWritableDataPath(TEMPLATES_FILE), JSON.stringify(aesasTemplates, null, 2), 'utf8');
  } catch (err) {
    console.warn('[AESAS] Could not write templates file:', err);
  }
  return aesasTemplates[idx];
};

export const resetAesasTemplate = (id: string): AesasTemplate | null => {
  const def = DEFAULT_AESAS_TEMPLATES.find((t) => t.id === id || t.code === id);
  if (!def) return null;
  return updateAesasTemplate(id, def);
};

export const getAesasQueue = (): AesasReminderItem[] => {
  return aesasQueue;
};

export const addAesasReminder = (
  reminder: Omit<AesasReminderItem, 'id' | 'createdAt' | 'consecutiveDays' | 'status'>
): AesasReminderItem => {
  const cleanRecipient = String(reminder?.recipientEmail || '').trim().toLowerCase();
  if (!cleanRecipient || !cleanRecipient.includes('@')) {
    throw new Error('A valid recipient email address is required to schedule an AESAS reminder.');
  }
  const rawDate = String(reminder?.scheduledDate || '').trim() || getPstTodayMMDDYYYY();
  const normalizedDate = formatPstMMDDYYYY(rawDate, rawDate);
  const normalizedTime = normalizeHHMM(reminder?.scheduledTime);
  const newItem: AesasReminderItem = {
    id: `rem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    ...reminder,
    recipientEmail: cleanRecipient,
    subject: String(reminder?.subject || `Credentialing Follow-Up Reminder — ${reminder?.employeeName || 'Clinician'}`).trim(),
    scheduledDate: normalizedDate || rawDate,
    scheduledTime: normalizedTime,
    autoRepeatDaily: reminder?.autoRepeatDaily === true,
    status: 'scheduled',
    consecutiveDays: 0,
    createdAt: new Date().toISOString(),
  };
  aesasQueue.unshift(newItem);
  persistAesasQueue();
  return newItem;
};

export const updateAesasReminder = (id: string, updates: Partial<AesasReminderItem>): AesasReminderItem | null => {
  const idx = aesasQueue.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  aesasQueue[idx] = { ...aesasQueue[idx], ...updates };
  persistAesasQueue();
  return aesasQueue[idx];
};

export const deleteAesasReminder = (id: string): boolean => {
  const lenBefore = aesasQueue.length;
  aesasQueue = aesasQueue.filter((r) => r.id !== id);
  if (aesasQueue.length < lenBefore) {
    persistAesasQueue();
    return true;
  }
  return false;
};

export const getAesasLogs = (limit = 100): any[] => {
  return aesasExecutionLogs.slice(0, limit);
};

/**
 * Strict validator to detect and eliminate any fake/demo/placeholder employee records
 */
export const isFakeEmployeeRecord = (item: any): boolean => {
  if (!item) return true;
  const name = `${item.firstName || ''} ${item.lastName || ''} ${item.name || ''} ${item.fullName || ''} ${item.employeeName || ''}`.toLowerCase().trim();
  const email = (item.email || item.employeeEmail || '').toLowerCase().trim();
  const id = (item.id || '').toLowerCase().trim();
  const isFake = [
    'fake',
    'placeholder',
    'demo user',
    'test provider',
    'john doe',
    'jane doe',
    'new clinical',
    'new.clinical',
    'sarah jenkins',
    'sarah.j',
    'michael chang',
    'amanda brooks',
    'david rodriguez',
    'saha torres',
    'sara torres',
    'ashley vanderbilt',
    'vanderbilt',
    'ashley.v',
  ].some((f) => name.includes(f) || email.includes(f));

  if (isFake || id.startsWith('fake-') || id === 'prv-1788608145700' || id === 'emp-prv-1788608145700') {
    return true;
  }
  return false;
};

/**
 * Resolves all upcoming expiration and re-credentialing events from Clinical Staff Manage Insurances
 */
export async function getRealClinicalStaffExpirations(): Promise<ExpirationAdvisoryItem[]> {
  const items: ExpirationAdvisoryItem[] = [];

  try {
    let providersList: any[] = [];

    // 1. Prefer live Supabase providers table
    try {
      const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://uqaiotacheqjvfbanxtp.supabase.co';
      const cleanUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
      const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
      if (cleanUrl && key) {
        const { createClient } = await import('@supabase/supabase-js');
        const sb = createClient(cleanUrl, key);
        const { data } = await sb.from('providers').select('*').limit(500);
        if (Array.isArray(data) && data.length > 0) {
          providersList = data.map((row: any) => (row.data && typeof row.data === 'object' ? { ...row.data, id: row.id } : row));
        }
      }
    } catch {}

    // 2. Fallback to data_export.json
    if (providersList.length === 0) {
      const exportFile = getBundledAssetPath('supabase', 'data_export.json');
      if (fs.existsSync(exportFile)) {
        const raw = JSON.parse(fs.readFileSync(exportFile, 'utf8'));
        if (Array.isArray(raw.providers) && raw.providers.length > 0) {
          providersList = raw.providers;
        } else if (Array.isArray(raw.demo_providers)) {
          providersList = raw.demo_providers;
        }
      }
    }

    // Filter out any fake employee
    const realProviders = providersList.filter((p) => !isFakeEmployeeRecord(p));

    for (const p of realProviders) {
      const staffName = p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Clinical Staff Member';
      const staffEmail = p.email || '';
      const primaryDisc = (Array.isArray(p.disciplines) ? p.disciplines[0] : p.discipline) || (p.providerType === 'BCBA' || p.providerType === 'RBT' ? 'ABA' : 'Speech');
      const entityName = p.dba || 'AGES Learning Solutions';

      // 1. Clinical Staff Manage Insurances Panel Enrollments
      if (Array.isArray(p.payerEnrollments)) {
        p.payerEnrollments.forEach((enr: any, idx: number) => {
          const expDate = enr.expirationDate || enr.recredentialingDueDate || enr.recredentialingDate;
          if (expDate) {
            const diff = diffCalendarDaysFromPstToday(expDate);
            if (diff !== null) {
              items.push({
                id: `enr-${p.id}-${enr.payerId || idx}`,
                employeeName: staffName,
                employeeEmail: staffEmail,
                discipline: primaryDisc,
                credentialType: `${enr.payerName || 'Insurance Panel'} — Validity / Re-credentialing (${enr.status || enr.approvalStatus || 'In-Network'})`,
                payerName: enr.payerName,
                entityName,
                expirationDate: formatPstMMDDYYYY(expDate, expDate),
                daysRemaining: diff,
              });
            }
          }
        });
      }

      // 2. State Board License
      if (p.licenseExpiration) {
        const diff = diffCalendarDaysFromPstToday(p.licenseExpiration);
        if (diff !== null) {
          items.push({
            id: `lic-${p.id}`,
            employeeName: staffName,
            employeeEmail: staffEmail,
            discipline: primaryDisc,
            credentialType: `${p.licenseState || 'State'} License #${p.licenseNumber || 'Active'}`,
            entityName,
            expirationDate: formatPstMMDDYYYY(p.licenseExpiration, p.licenseExpiration),
            daysRemaining: diff,
          });
        }
      }

      // 3. BCBA Board Certification
      if (p.bcbaExpiryDate) {
        const diff = diffCalendarDaysFromPstToday(p.bcbaExpiryDate);
        if (diff !== null) {
          items.push({
            id: `bcba-${p.id}`,
            employeeName: staffName,
            employeeEmail: staffEmail,
            discipline: 'ABA',
            credentialType: `BCBA Board Certification #${p.bcbaCertificationNumber || 'Cert'}`,
            entityName,
            expirationDate: formatPstMMDDYYYY(p.bcbaExpiryDate, p.bcbaExpiryDate),
            daysRemaining: diff,
          });
        }
      }

      // 4. RBT Board Certification
      if (p.rbtExpiryDate) {
        const diff = diffCalendarDaysFromPstToday(p.rbtExpiryDate);
        if (diff !== null) {
          items.push({
            id: `rbt-${p.id}`,
            employeeName: staffName,
            employeeEmail: staffEmail,
            discipline: 'ABA',
            credentialType: `RBT Certification #${p.rbtCertificationNumber || 'RBT'}`,
            entityName,
            expirationDate: formatPstMMDDYYYY(p.rbtExpiryDate, p.rbtExpiryDate),
            daysRemaining: diff,
          });
        }
      }

      // 5. CAQH Re-attestation
      if (p.nextAttestationDate) {
        const diff = diffCalendarDaysFromPstToday(p.nextAttestationDate);
        if (diff !== null) {
          items.push({
            id: `caqh-${p.id}`,
            employeeName: staffName,
            employeeEmail: staffEmail,
            discipline: primaryDisc,
            credentialType: `CAQH ProView Re-attestation (CAQH #${p.caqhId || 'CAQH'})`,
            entityName,
            expirationDate: formatPstMMDDYYYY(p.nextAttestationDate, p.nextAttestationDate),
            daysRemaining: diff,
          });
        }
      }

      // 6. Mandatory Documents
      if (Array.isArray(p.documents)) {
        p.documents.forEach((doc: any, dIdx: number) => {
          if (doc.expirationDate) {
            const diff = diffCalendarDaysFromPstToday(doc.expirationDate);
            if (diff !== null) {
              items.push({
                id: `doc-${p.id}-${doc.id || dIdx}`,
                employeeName: staffName,
                employeeEmail: staffEmail,
                discipline: primaryDisc,
                credentialType: doc.name || doc.type || 'Mandatory Credential Document',
                entityName,
                expirationDate: formatPstMMDDYYYY(doc.expirationDate, doc.expirationDate),
                daysRemaining: diff,
              });
            }
          }
        });
      }
    }
  } catch (err) {
    console.warn('[AESAS] Failed to load real clinical staff expirations:', err);
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

const SEED_SYSTEM_ACCOUNT_EMAILS = [
  'admin@ageslearningsolutions.com',
  'dev@proficiotherapy.com',
  'joel.reji@ageslearningsolutions.com',
  'credentialing@ageslearningsolutions.com',
  'specialist@ageslearningsolutions.com',
  'info@proficiotherapy.com',
];

function isNonProviderSystemUser(u: any): boolean {
  if (!u || !u.email || typeof u.email !== 'string' || !u.email.includes('@')) return false;
  if (isFakeEmployeeRecord(u)) return false;
  const email = u.email.toLowerCase().trim();
  if (email.endsWith('@example.com')) return false;
  const status = String(u.status || 'Active').toLowerCase().trim();
  if (status === 'inactive' || status === 'disabled' || status === 'suspended') return false;
  const sysRole = String(u.systemRole || u.system_role || u.role || '').toLowerCase().trim();
  if (sysRole === 'provider' || sysRole === 'clinician' || sysRole === 'clinical staff') return false;
  return true;
}

function isProviderRoleUser(u: any): boolean {
  if (!u || !u.email || typeof u.email !== 'string') return false;
  const sysRole = String(u.systemRole || u.system_role || u.role || '').toLowerCase().trim();
  return sysRole === 'provider' || sysRole === 'clinician' || sysRole === 'clinical staff';
}

export async function loadSystemAccountAndClinicalEmailSets(): Promise<{
  systemAccountEmails: Set<string>;
  clinicalStaffEmails: Set<string>;
}> {
  const systemAccountEmails = new Set<string>(SEED_SYSTEM_ACCOUNT_EMAILS.map((e) => e.toLowerCase().trim()));
  const clinicalStaffEmails = new Set<string>();

  // 1. Read bundled data_export.json as baseline
  try {
    const exportFile = getBundledAssetPath('supabase', 'data_export.json');
    if (fs.existsSync(exportFile)) {
      const raw = JSON.parse(fs.readFileSync(exportFile, 'utf8'));
      if (Array.isArray(raw.users)) {
        raw.users.forEach((u: any) => {
          const email = String(u?.email || '').toLowerCase().trim();
          if (!email || !email.includes('@')) return;
          if (isProviderRoleUser(u)) {
            clinicalStaffEmails.add(email);
          } else if (isNonProviderSystemUser(u)) {
            systemAccountEmails.add(email);
          }
        });
      }
      const addClinicalList = (arr: any[]) => {
        if (!Array.isArray(arr)) return;
        arr.forEach((p: any) => {
          const email = String(p?.email || '').toLowerCase().trim();
          if (email && email.includes('@')) {
            clinicalStaffEmails.add(email);
          }
        });
      };
      addClinicalList(raw.providers);
      addClinicalList(raw.clinical_staff);
      addClinicalList(raw.demo_providers);
      if (Array.isArray(raw.employees)) {
        raw.employees.forEach((e: any) => {
          const email = String(e?.email || '').toLowerCase().trim();
          if (email && email.includes('@') && !systemAccountEmails.has(email)) {
            clinicalStaffEmails.add(email);
          }
        });
      }
    }
  } catch (err) {
    console.warn('[AESAS] Could not read data_export.json for account/clinical sets:', err);
  }

  // 2. Query live Supabase tables (users, providers, clinical_staff, employees)
  try {
    const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://uqaiotacheqjvfbanxtp.supabase.co';
    const cleanUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
    if (cleanUrl && key) {
      const { createClient } = await import('@supabase/supabase-js');
      const sb = createClient(cleanUrl, key);
      const [{ data: usersRows }, { data: provRows }, { data: clinRows }, { data: empRows }] = await Promise.all([
        sb.from('users').select('*').limit(500),
        sb.from('providers').select('*').limit(500),
        sb.from('clinical_staff').select('*').limit(500),
        sb.from('employees').select('*').limit(500),
      ]);
      const unwrap = (arr: any[] | null | undefined) =>
        (arr || []).map((row: any) => (row?.data && typeof row.data === 'object' ? { ...row.data, id: row.id || row.data.id } : row));

      unwrap(usersRows).forEach((u: any) => {
        const email = String(u?.email || '').toLowerCase().trim();
        if (!email || !email.includes('@')) return;
        if (isProviderRoleUser(u)) {
          clinicalStaffEmails.add(email);
        } else if (isNonProviderSystemUser(u)) {
          systemAccountEmails.add(email);
        }
      });
      unwrap(provRows).forEach((p: any) => {
        const email = String(p?.email || '').toLowerCase().trim();
        if (email && email.includes('@')) clinicalStaffEmails.add(email);
      });
      unwrap(clinRows).forEach((c: any) => {
        const email = String(c?.email || '').toLowerCase().trim();
        if (email && email.includes('@')) clinicalStaffEmails.add(email);
      });
      unwrap(empRows).forEach((e: any) => {
        const email = String(e?.email || '').toLowerCase().trim();
        if (email && email.includes('@') && !systemAccountEmails.has(email)) {
          clinicalStaffEmails.add(email);
        }
      });
    }
  } catch {}

  // Ensure zero clinical staff email can ever remain in systemAccountEmails
  clinicalStaffEmails.forEach((clinEmail) => {
    systemAccountEmails.delete(clinEmail);
  });

  return { systemAccountEmails, clinicalStaffEmails };
}

export async function validateSystemAccountRecipients(
  toList: string[],
  ccList: string[],
  options?: { allowNewOnboardingEmail?: boolean }
): Promise<{
  validTo: string[];
  validCc: string[];
  blockedReasons: string[];
  error?: string;
}> {
  const { systemAccountEmails, clinicalStaffEmails } = await loadSystemAccountAndClinicalEmailSets();

  const validTo: string[] = [];
  const blockedReasons: string[] = [];

  for (const raw of toList) {
    const email = raw.trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    if (clinicalStaffEmails.has(email)) {
      blockedReasons.push(`${email} belongs to Clinical Staff added to the system`);
      continue;
    }
    if (!options?.allowNewOnboardingEmail && !systemAccountEmails.has(email)) {
      blockedReasons.push(`${email} does not have an active employee system account`);
      continue;
    }
    if (!validTo.includes(email)) {
      validTo.push(email);
    }
  }

  const validCc: string[] = [];
  for (const raw of ccList) {
    const email = raw.trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    if (clinicalStaffEmails.has(email)) continue;
    if (!systemAccountEmails.has(email)) continue;
    if (!validTo.includes(email) && !validCc.includes(email)) {
      validCc.push(email);
    }
  }

  if (blockedReasons.length > 0 && validTo.length === 0) {
    return {
      validTo: [],
      validCc,
      blockedReasons,
      error: `Mail blocked: ${blockedReasons.join('; ')}. Outbound emails can ONLY be sent to employees with an active system account (never to clinical staff).`,
    };
  }

  if (validTo.length === 0) {
    return {
      validTo: [],
      validCc,
      blockedReasons,
      error: 'No eligible employee system-account recipient specified.',
    };
  }

  return { validTo, validCc, blockedReasons };
}

/**
 * Resolves ONLY employees with active non-Provider system accounts (NEVER clinical staff)
 */
export async function getAllEmployeeEmails(): Promise<string[]> {
  const { systemAccountEmails } = await loadSystemAccountAndClinicalEmailSets();
  return Array.from(systemAccountEmails).filter((e) => {
    if (!e || !e.includes('@') || e.endsWith('@example.com')) return false;
    return !['fake', 'placeholder', 'new.clinical', 'sarah.j', 'sarah.jenkins', 'michael.c', 'amanda.b', 'david.r'].some((f) => e.includes(f));
  });
}

/**
 * Safely invokes Resend email dispatch while intercepting Resend internal console.error logger
 */
async function safeResendSend(resend: Resend, payload: any) {
  const originalConsoleError = console.error;
  const originalStderrWrite = process.stderr.write;
  console.error = (...args: any[]) => {
    const isResendErr = args.some(a => {
      const str = typeof a === 'object' ? JSON.stringify(a) : String(a);
      return str.includes('Resend API Error') || str.includes('validation_error');
    });
    if (isResendErr) return;
    originalConsoleError.apply(console, args);
  };
  (process.stderr as any).write = (chunk: any, encoding?: any, cb?: any) => {
    if (typeof chunk === 'string' && (chunk.includes('[Resend API Error]') || chunk.includes('validation_error'))) {
      if (typeof cb === 'function') cb();
      return true;
    }
    return originalStderrWrite.call(process.stderr, chunk, encoding, cb);
  };
  try {
    return await resend.emails.send(payload);
  } finally {
    console.error = originalConsoleError;
    process.stderr.write = originalStderrWrite;
  }
}

export const sendAesasEmail = async (params: {
  to: string;
  subject: string;
  cc?: string;
  body: string;
  templateCode: string;
  scheduledAt?: string;
  allowNewOnboardingEmail?: boolean;
  metadata?: Record<string, any>;
}): Promise<{ success: boolean; resendId?: string; simulated: boolean; scheduled?: boolean; error?: string }> => {
  const apiKey = getResendApiKey();
  const isResendConfigured = Boolean(apiKey && apiKey.startsWith('re_'));
  const rawFrom = aesasConfig.fromEmail || process.env.RESEND_FROM_EMAIL;

  const rawTo = (params.to || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s.includes('@'));

  const rawCc = (params.cc || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s.includes('@'));

  // Automatically attach Programmed CC Roster to EVERY email EXCEPT employee onboarding
  if (params.templateCode !== 'onboarding' && params.templateCode !== 'onboarding_welcome') {
    const progCc = getProgrammedCcRoster();
    progCc.forEach((ccEmail) => {
      const formatted = ccEmail.trim().toLowerCase();
      if (formatted && !rawCc.includes(formatted) && !rawTo.includes(formatted)) {
        rawCc.push(formatted);
      }
    });
  }

  // Only pass scheduledAt to Resend if it is a valid future UTC ISO timestamp (> 15s ahead)
  let validScheduledAt: string | undefined;
  if (params.scheduledAt) {
    const parsedMs = Date.parse(params.scheduledAt);
    if (Number.isFinite(parsedMs) && parsedMs > Date.now() + 15_000) {
      validScheduledAt = new Date(parsedMs).toISOString();
    }
  }

  // Strict guardrail: ONLY employees with active non-Provider system accounts may receive mail (NEVER clinical staff)
  const recipientCheck = await validateSystemAccountRecipients(rawTo, rawCc, {
    allowNewOnboardingEmail: Boolean(params.allowNewOnboardingEmail),
  });

  if (recipientCheck.error || recipientCheck.validTo.length === 0) {
    const errMsg = recipientCheck.error || 'No valid system-account recipient email address specified.';
    const sentAtPst = formatPstTimestamp();
    const logEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      resendId: undefined,
      to: params.to || '(missing)',
      recipientEmail: params.to || '(missing)',
      cc: '',
      subject: params.subject,
      templateCode: params.templateCode,
      status: 'failed',
      simulated: false,
      note: errMsg,
      details: errMsg,
      error: errMsg,
      sentAt: new Date().toISOString(),
      sentAtPst,
      timestamp: sentAtPst,
      metadata: params.metadata,
    };
    aesasExecutionLogs.unshift(logEntry);
    persistAesasLogs();
    return { success: false, simulated: false, scheduled: Boolean(validScheduledAt), error: errMsg };
  }

  const cleanTo = recipientCheck.validTo;
  const cleanCc = recipientCheck.validCc;

  const formattedHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff; color: #1e293b;">
      <div style="border-bottom: 2px solid #2B4C9D; padding-bottom: 16px; margin-bottom: 20px;">
        <h2 style="color: #2B4C9D; margin: 0; font-size: 20px; font-weight: 700;">Credora System Message</h2>
        <p style="color: #64748b; margin: 4px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Automated Email Sending Alert System (AESAS) &bull; ${formatPstTimestamp()}</p>
      </div>
      <div style="font-size: 14px; line-height: 1.6; color: #334155; white-space: pre-wrap;">${params.body}</div>
      <div style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8;">
        <p style="margin: 0;">Automated alert generated by Credora System Message. If you have questions regarding this notice, please contact your credentialing lead.</p>
        <p style="margin: 4px 0 0;">Confidential healthcare administrative notice.</p>
      </div>
    </div>
  `;

  const fromAddress = normalizeCredoraSender(rawFrom || process.env.RESEND_FROM_EMAIL);

  if (isResendConfigured) {
    try {
      const resend = new Resend(apiKey);
      const basePayload: any = {
        from: fromAddress,
        to: cleanTo,
        cc: cleanCc.length > 0 ? cleanCc : undefined,
        subject: params.subject,
        text: params.body,
        html: formattedHtml,
        ...(validScheduledAt ? { scheduledAt: validScheduledAt } : {}),
      };

      let result = await safeResendSend(resend, basePayload);

      // If the custom domain is not yet verified in Resend, automatically retry with verified sandbox sender
      const errMsgLower = String(result?.error?.message || '').toLowerCase();
      const isSenderDomainError =
        Boolean(result?.error) &&
        !errMsgLower.includes('invalid `to`') &&
        (errMsgLower.includes('domain') ||
          errMsgLower.includes('verify') ||
          errMsgLower.includes('not verified'));

      if (isSenderDomainError) {
        console.log('[AESAS Engine] Sender domain unverified; retrying with onboarding@resend.dev sender...');
        result = await safeResendSend(resend, {
          ...basePayload,
          from: 'Credora System Message <onboarding@resend.dev>',
        });
      }

      if (result?.data && result.data.id) {
        const sentAtPst = formatPstTimestamp();
        const scheduledPstLabel = validScheduledAt ? formatPstTimestamp(new Date(validScheduledAt)) : '';
        const note = validScheduledAt
          ? `Created & scheduled in Resend for ${scheduledPstLabel} -> ${cleanTo.join(', ')}${cleanCc.length > 0 ? ` (CC: ${cleanCc.join(', ')})` : ''}.`
          : `Live Resend dispatch delivered to ${cleanTo.join(', ')}${cleanCc.length > 0 ? ` with CC: ${cleanCc.join(', ')}` : ''}.`;
        const logEntry = {
          id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          resendId: result.data.id,
          to: cleanTo.join(', '),
          recipientEmail: cleanTo.join(', '),
          cc: cleanCc.join(', '),
          subject: params.subject,
          templateCode: params.templateCode,
          status: validScheduledAt ? 'scheduled' : 'sent',
          scheduledAt: validScheduledAt,
          simulated: false,
          note,
          details: note,
          sentAt: new Date().toISOString(),
          sentAtPst,
          timestamp: sentAtPst,
          metadata: params.metadata,
        };
        aesasExecutionLogs.unshift(logEntry);
        persistAesasLogs();
        console.log(`[AESAS Engine] ${validScheduledAt ? 'Scheduled' : 'Sent'} email via Resend to ${cleanTo.join(', ')}. ID: ${result.data.id}`);
        return { success: true, resendId: result.data.id, simulated: false, scheduled: Boolean(validScheduledAt) };
      } else {
        const errMsg = result?.error?.message || 'Resend API rejected email dispatch.';
        const sentAtPst = formatPstTimestamp();
        const note = `Resend API error: ${errMsg}`;
        const logEntry = {
          id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          resendId: undefined,
          to: cleanTo.join(', '),
          recipientEmail: cleanTo.join(', '),
          cc: cleanCc.join(', '),
          subject: params.subject,
          templateCode: params.templateCode,
          status: 'failed',
          simulated: false,
          note,
          details: note,
          error: errMsg,
          sentAt: new Date().toISOString(),
          sentAtPst,
          timestamp: sentAtPst,
          metadata: params.metadata,
        };
        aesasExecutionLogs.unshift(logEntry);
        persistAesasLogs();
        return { success: false, simulated: false, scheduled: Boolean(validScheduledAt), error: errMsg };
      }
    } catch (err: any) {
      const sentAtPst = formatPstTimestamp();
      const note = `Resend request failed: ${err.message}`;
      const logEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        resendId: undefined,
        to: cleanTo.join(', '),
        recipientEmail: cleanTo.join(', '),
        cc: cleanCc.join(', '),
        subject: params.subject,
        templateCode: params.templateCode,
        status: 'failed',
        simulated: false,
        note,
        details: note,
        error: err.message,
        sentAt: new Date().toISOString(),
        sentAtPst,
        timestamp: sentAtPst,
        metadata: params.metadata,
      };
      aesasExecutionLogs.unshift(logEntry);
      persistAesasLogs();
      return { success: false, simulated: false, scheduled: Boolean(validScheduledAt), error: err.message };
    }
  } else {
    const simulatedId = `sim_nokey_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const recipientsDisplay = cleanTo.join(', ');
    const sentAtPst = formatPstTimestamp();
    const note =
      'RESEND_API_KEY not configured on server. Add RESEND_API_KEY in Vercel/server environment variables or AESAS Resend Config to send real emails.';

    const logEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      resendId: simulatedId,
      to: recipientsDisplay,
      recipientEmail: recipientsDisplay,
      cc: cleanCc.join(', '),
      subject: params.subject,
      templateCode: params.templateCode,
      status: 'simulated',
      simulated: true,
      note,
      details: note,
      sentAt: new Date().toISOString(),
      sentAtPst,
      timestamp: sentAtPst,
      metadata: params.metadata,
    };
    aesasExecutionLogs.unshift(logEntry);
    persistAesasLogs();
    return { success: true, resendId: simulatedId, simulated: true, scheduled: Boolean(validScheduledAt), error: note };
  }
};

function renderAesasTemplateTokens(text: string, vars: Record<string, string>): string {
  let out = text || '';
  for (const [key, val] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, val);
  }
  return out;
}

function renderReminderMessage(item: AesasReminderItem): {
  renderedSubject: string;
  renderedBody: string;
  cc: string;
} {
  const template = aesasTemplates.find((t) => t.code === item.templateCode) || aesasTemplates[1];
  const entityLabel =
    item.entityId === 'ent-1'
      ? 'AGES Learning Solutions'
      : item.entityId === 'ent-pstg-inc' || item.entityId === 'ent-2'
      ? 'Proficio Speech Therapy Group, INC.'
      : item.entityId === 'ent-3'
      ? "Child's Play Therapy Services"
      : 'Proficio Therapy Services';

  const portalUrl =
    process.env.APP_URL ||
    process.env.PORTAL_URL ||
    process.env.CUSTOM_PRODUCTION_SSO_DOMAIN ||
    'https://credentialing.ageslearningsolutions.com';

  const vars: Record<string, string> = {
    employee_name: item.employeeName || 'Clinician',
    employee_email: item.recipientEmail || '',
    payer_name: item.payerName || 'Insurance Panel',
    current_timestamp: formatPstTimestamp(),
    system_timestamp: formatPstTimestamp(),
    reminder_datetime: `${formatPstMMDDYYYY(item.scheduledDate, item.scheduledDate)} at ${normalizeHHMM(item.scheduledTime)} PST`,
    responsible_email: item.recipientEmail || '',
    recipient_email: item.recipientEmail || '',
    responsible_person: item.responsiblePerson || 'Credentialing Specialist',
    days_pending: String((item.consecutiveDays || 0) + 1),
    entity_name: entityLabel,
    location_name: 'Primary Center',
    portal_url: portalUrl,
    admin_name: item.responsiblePerson || 'System Administrator',
    admin_email: item.recipientEmail || '',
    expiration_date: formatPstMMDDYYYY(item.scheduledDate, item.scheduledDate),
    npi_number: 'On File',
    recred_cycle_stage: 'Scheduled Reminder',
  };

  return {
    renderedSubject: renderAesasTemplateTokens(item.subject || template.subject, vars),
    renderedBody: renderAesasTemplateTokens(item.customBody || template.body, vars),
    cc: item.cc || template.cc || aesasConfig.globalCcRoster.join(', '),
  };
}

export const triggerAesasReminderNow = async (
  reminderId: string,
  options?: { manual?: boolean }
): Promise<{ success: boolean; resendId?: string; simulated: boolean; error?: string }> => {
  const item = aesasQueue.find((r) => r.id === reminderId);
  if (!item) {
    return { success: false, error: 'Scheduled reminder not found', simulated: false };
  }

  const { renderedSubject, renderedBody, cc } = renderReminderMessage(item);

  const result = await sendAesasEmail({
    to: item.recipientEmail,
    cc,
    subject: renderedSubject,
    body: renderedBody,
    templateCode: item.templateCode,
    metadata: {
      reminderId: item.id,
      employeeId: item.employeeId,
      payerId: item.payerId,
      scheduledDate: item.scheduledDate,
      scheduledTime: item.scheduledTime,
    },
  });

  if (result.success) {
    const todayPst = getPstTodayKey();
    item.sentAt = new Date().toISOString();
    item.lastSentPstDate = todayPst;
    item.resendId = result.resendId;
    item.lastDeliverySimulated = result.simulated;
    item.consecutiveDays = (item.consecutiveDays || 0) + 1;
    item.error = result.simulated ? result.error : undefined;

    // Only repeat daily if explicitly requested
    if (item.templateCode === 'pending_reminder' && item.autoRepeatDaily === true && !options?.manual) {
      item.scheduledDate = addDaysPstMMDDYYYY(item.scheduledDate, 1);
      item.status = 'scheduled';
    } else {
      item.status = 'sent';
    }
  } else {
    item.status = 'failed';
    item.error = result.error;
  }

  persistAesasQueue();
  return result;
};

/**
 * Creates a reminder and schedules delivery strictly for:
 *   1) 2 days before the reminder date at the same PST time (only if strictly in the future)
 *   2) The exact reminder date & time set on the reminder (PST)
 * Never sends any "reminder created" confirmation email.
 * Strictly enforces that recipients are employees with active system accounts (never clinical staff).
 */
export const createAndDispatchAesasReminder = async (
  reminder: Omit<AesasReminderItem, 'id' | 'createdAt' | 'consecutiveDays' | 'status'>
): Promise<{
  success: boolean;
  reminder: AesasReminderItem;
  mode: 'immediate' | 'scheduled' | 'failed';
  simulated: boolean;
  resendId?: string;
  confirmationSent: boolean;
  confirmationResendId?: string;
  resendScheduled: boolean;
  scheduledResendId?: string;
  scheduledAtUtc?: string | null;
  advanceScheduled?: boolean;
  advanceResendId?: string;
  advanceScheduledDate?: string | null;
  advanceScheduledAtUtc?: string | null;
  error?: string;
}> => {
  const rawTo = String(reminder?.recipientEmail || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s.includes('@'));
  const rawCc = String(reminder?.cc || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s.includes('@'));

  const validation = await validateSystemAccountRecipients(rawTo, rawCc);
  if (validation.error || validation.validTo.length === 0) {
    throw new Error(
      validation.error ||
        'Recipient blocked: Mail can ONLY be sent to employees with an active system account (never to clinical staff).'
    );
  }

  const sanitizedReminder = {
    ...reminder,
    recipientEmail: validation.validTo.join(', '),
    cc: validation.validCc.join(', '),
    autoRepeatDaily: reminder?.autoRepeatDaily === true,
  };

  const item = addAesasReminder(sanitizedReminder);
  const targetUtcIso = pstDateTimeToUtcIso(item.scheduledDate, item.scheduledTime);
  const targetMs = targetUtcIso ? Date.parse(targetUtcIso) : NaN;
  const nowMs = Date.now();
  const isDueNow = isPstDateTimeDueNowOrPast(item.scheduledDate, item.scheduledTime, 60);

  if (isDueNow || !Number.isFinite(targetMs)) {
    const imm = await triggerAesasReminderNow(item.id, { manual: true });
    return {
      success: imm.success,
      reminder: item,
      mode: imm.success ? 'immediate' : 'failed',
      simulated: imm.simulated,
      resendId: imm.resendId,
      confirmationSent: false,
      resendScheduled: false,
      scheduledAtUtc: targetUtcIso,
      advanceScheduled: false,
      error: imm.error,
    };
  }

  // Future PST date/time: DO NOT send any creation email.
  // Schedule ONLY:
  //   (A) 2 days before the reminder date at the same PST time (if strictly in the future)
  //   (B) Same day at the exact reminder PST date & time
  const { renderedSubject, renderedBody, cc } = renderReminderMessage(item);
  const maxResendScheduleMs = 30 * 24 * 60 * 60 * 1000;
  const formattedTargetDate = formatPstMMDDYYYY(item.scheduledDate, item.scheduledDate);
  const formattedTime = normalizeHHMM(item.scheduledTime);

  let advanceScheduled = false;
  let advanceResendId: string | undefined;
  let advanceScheduledDate: string | null = null;
  let advanceScheduledAtUtc: string | null = null;

  const twoDaysBeforeDate = addDaysPstMMDDYYYY(item.scheduledDate, -2);
  const twoDaysBeforeUtcIso = pstDateTimeToUtcIso(twoDaysBeforeDate, item.scheduledTime);
  const twoDaysBeforeMs = twoDaysBeforeUtcIso ? Date.parse(twoDaysBeforeUtcIso) : NaN;

  if (twoDaysBeforeUtcIso && Number.isFinite(twoDaysBeforeMs) && twoDaysBeforeMs > nowMs + 15_000) {
    advanceScheduledDate = twoDaysBeforeDate;
    advanceScheduledAtUtc = twoDaysBeforeUtcIso;
    const advanceSubject = `[2-Day Reminder] ${renderedSubject}`;
    const advanceBody = `ADVANCE REMINDER (2 Days Before Scheduled Reminder Date: ${formattedTargetDate} at ${formattedTime} PST)\n\n${renderedBody}`;

    if (twoDaysBeforeMs - nowMs <= maxResendScheduleMs) {
      const advRes = await sendAesasEmail({
        to: item.recipientEmail,
        cc,
        subject: advanceSubject,
        body: advanceBody,
        templateCode: item.templateCode,
        scheduledAt: twoDaysBeforeUtcIso,
        metadata: {
          action: 'ADVANCE_2_DAY_REMINDER',
          reminderId: item.id,
          employeeId: item.employeeId,
          payerId: item.payerId,
          scheduledDate: twoDaysBeforeDate,
          scheduledTime: item.scheduledTime,
          targetReminderDate: formattedTargetDate,
        },
      });
      if (advRes.success && !advRes.simulated) {
        advanceScheduled = true;
        advanceResendId = advRes.resendId;
      }
    } else {
      // > 30 days ahead: queue locally so it dispatches ONLY at 2 days before in PST
      const advItem = addAesasReminder({
        ...sanitizedReminder,
        subject: advanceSubject,
        customBody: advanceBody,
        scheduledDate: twoDaysBeforeDate,
        scheduledTime: item.scheduledTime,
        autoRepeatDaily: false,
      });
      advItem.status = 'scheduled';
      advItem.resendScheduled = false;
      advanceScheduled = true;
      advanceResendId = advItem.id;
    }
  }

  if (targetUtcIso && targetMs - nowMs <= maxResendScheduleMs) {
    const schedRes = await sendAesasEmail({
      to: item.recipientEmail,
      cc,
      subject: renderedSubject,
      body: renderedBody,
      templateCode: item.templateCode,
      scheduledAt: targetUtcIso,
      metadata: {
        action: 'SCHEDULED_REMINDER',
        reminderId: item.id,
        employeeId: item.employeeId,
        payerId: item.payerId,
        scheduledDate: item.scheduledDate,
        scheduledTime: item.scheduledTime,
      },
    });

    if (!schedRes.success) {
      const errMsg = schedRes.error || 'Resend API failed to schedule reminder email.';
      item.status = 'failed';
      item.error = errMsg;
      item.resendScheduled = false;
      persistAesasQueue();
      return {
        success: false,
        reminder: item,
        mode: 'failed',
        simulated: false,
        confirmationSent: false,
        resendScheduled: false,
        scheduledAtUtc: targetUtcIso,
        advanceScheduled,
        advanceResendId,
        advanceScheduledDate,
        advanceScheduledAtUtc,
        error: errMsg,
      };
    }

    const resendScheduled = !schedRes.simulated;
    item.confirmationResendId = undefined;
    item.scheduledResendId = schedRes.resendId;
    item.resendScheduled = resendScheduled;
    item.resendId = schedRes.resendId;
    item.lastDeliverySimulated = schedRes.simulated;
    item.status = 'scheduled';
    item.error = schedRes.simulated ? schedRes.error : undefined;
    persistAesasQueue();

    return {
      success: true,
      reminder: item,
      mode: 'scheduled',
      simulated: schedRes.simulated,
      resendId: schedRes.resendId,
      confirmationSent: false,
      resendScheduled,
      scheduledResendId: schedRes.resendId,
      scheduledAtUtc: targetUtcIso,
      advanceScheduled,
      advanceResendId,
      advanceScheduledDate,
      advanceScheduledAtUtc,
      error: schedRes.simulated ? schedRes.error : undefined,
    };
  }

  // More than 30 days ahead: queued locally until due in PST (zero immediate email sent)
  item.confirmationResendId = undefined;
  item.resendScheduled = false;
  item.status = 'scheduled';
  item.lastDeliverySimulated = false;
  persistAesasQueue();

  return {
    success: true,
    reminder: item,
    mode: 'scheduled',
    simulated: false,
    confirmationSent: false,
    resendScheduled: false,
    scheduledAtUtc: targetUtcIso,
    advanceScheduled,
    advanceResendId,
    advanceScheduledDate,
    advanceScheduledAtUtc,
  };
};

export const getAesasStatus = () => {
  const apiKey = getResendApiKey();
  const isResendConfigured = Boolean(apiKey && apiKey.startsWith('re_'));
  const totalSent = aesasExecutionLogs.filter((l) => l.status === 'sent' || l.status === 'scheduled' || l.status === 'simulated').length;
  const totalFailed = aesasExecutionLogs.filter((l) => l.status === 'failed').length;

  return {
    service: 'AESAS Resend Email Dispatch Engine',
    resendConfigured: isResendConfigured,
    resendApiKeySet: Boolean(apiKey),
    mode: isResendConfigured ? ('live' as const) : ('simulation' as const),
    senderEmail: aesasConfig.fromEmail,
    queueSize: aesasQueue.length,
    totalSent,
    totalFailed,
    timezone: SYSTEM_TIMEZONE,
    lastCheckTimestamp: formatPstTimestamp(),
  };
};

function isAesasReminderDueInPst(item: AesasReminderItem): boolean {
  // Already natively scheduled in Resend Dashboard — do not duplicate from local interval
  if (item.resendScheduled && !item.autoRepeatDaily) return false;
  const todayPst = getPstTodayKey();
  if (item.lastSentPstDate === todayPst) return false;
  const schedDateKey = toPstComparableDateKey(item.scheduledDate);
  if (!schedDateKey) return true; // If no parseable date, dispatch immediately
  if (schedDateKey < todayPst) return true;
  if (schedDateKey > todayPst) return false;
  const schedTime = normalizeHHMM(item.scheduledTime);
  const nowTime = getPstNowTimeHHMM();
  return schedTime <= nowTime;
}

export const processAesasQueue = async (
  options?: { onlyDue?: boolean }
): Promise<{ processedCount: number; sentCount: number; simulatedCount: number; failedCount: number; results: any[] }> => {
  const pendingItems = aesasQueue.filter((item) => {
    if (item.status !== 'scheduled' && item.status !== 'pending') return false;
    if (options?.onlyDue) return isAesasReminderDueInPst(item);
    return true;
  });
  const results: any[] = [];
  let sentCount = 0;
  let simulatedCount = 0;
  let failedCount = 0;

  for (const item of pendingItems) {
    const res = await triggerAesasReminderNow(item.id, { manual: !options?.onlyDue });
    if (res.success) {
      if (res.simulated) simulatedCount++;
      else sentCount++;
    } else {
      failedCount++;
    }
    results.push({ id: item.id, reminderId: item.id, ...res });
  }

  return { processedCount: results.length, sentCount, simulatedCount, failedCount, results };
};

export const sendAesasTest = async (params: {
  templateCode?: string;
  recipientEmail: string;
  employeeName?: string;
  payerName?: string;
  responsiblePerson?: string;
}): Promise<{ success: boolean; messageId?: string; simulated?: boolean; error?: string }> => {
  const code = params.templateCode || 'test';
  const tpl = aesasTemplates.find((t) => t.code === code) || aesasTemplates[3];
  const portalUrl =
    process.env.APP_URL ||
    process.env.PORTAL_URL ||
    process.env.CUSTOM_PRODUCTION_SSO_DOMAIN ||
    'https://credentialing.ageslearningsolutions.com';

  const vars: Record<string, string> = {
    employee_name: params.employeeName || 'Clinician Staff',
    employee_email: params.recipientEmail,
    payer_name: params.payerName || 'Insurance Panel',
    current_timestamp: formatPstTimestamp(),
    system_timestamp: formatPstTimestamp(),
    reminder_datetime: formatPstTimestamp(),
    responsible_email: params.recipientEmail,
    recipient_email: params.recipientEmail,
    responsible_person: params.responsiblePerson || 'Credentialing Specialist',
    admin_name: params.responsiblePerson || 'System Administrator',
    admin_email: params.recipientEmail,
    entity_name: 'AGES Learning Solutions & Proficio Therapy Services',
    location_name: 'Primary Center',
    role_title: 'Credentialing Specialist',
    temporary_password: '[Temporary Password]',
    days_pending: '14',
    portal_url: portalUrl,
    expiration_date: formatPstMMDDYYYY(new Date(Date.now() + 30 * 86400000)),
    npi_number: '1234567890',
    recred_cycle_stage: '30-Day Advance Advisory',
  };

  const renderedSubject = renderAesasTemplateTokens(tpl.subject, vars);
  const renderedBody = renderAesasTemplateTokens(tpl.body, vars);

  const res = await sendAesasEmail({
    to: params.recipientEmail,
    subject: renderedSubject,
    body: renderedBody,
    templateCode: code,
  });

  return {
    success: res.success,
    messageId: res.resendId,
    simulated: res.simulated,
    error: res.error,
  };
};

export const sendAesasOnboardingEmail = async (params: {
  employeeName: string;
  employeeEmail: string;
  roleTitle: string;
  entityName?: string;
  temporaryPassword?: string;
  portalUrl?: string;
}): Promise<{ success: boolean; messageId?: string; simulated?: boolean; error?: string }> => {
  const tpl = aesasTemplates.find((t) => t.code === 'onboarding') || aesasTemplates[0];

  const configuredPortalUrl = process.env.APP_URL || process.env.PORTAL_URL || process.env.CUSTOM_PRODUCTION_SSO_DOMAIN;
  let portalUrl = configuredPortalUrl;
  if (!portalUrl) {
    if (params.portalUrl && !params.portalUrl.includes('ais-dev') && !params.portalUrl.includes('localhost') && !params.portalUrl.includes('127.0.0.1')) {
      portalUrl = params.portalUrl;
    } else {
      portalUrl = 'https://proficiotherapy.com/login';
    }
  }

  const tempPassword = params.temporaryPassword || 'proficio';
  const entity = params.entityName || 'AGES Learning Solutions / Proficio Therapy Services';

  const renderedSubject = tpl.subject
    .replace(/{employee_name}/g, params.employeeName)
    .replace(/{employee_email}/g, params.employeeEmail)
    .replace(/{role_title}/g, params.roleTitle);

  let renderedBody = tpl.body
    .replace(/{employee_name}/g, params.employeeName)
    .replace(/{employee_email}/g, params.employeeEmail)
    .replace(/{role_title}/g, params.roleTitle)
    .replace(/{entity_name}/g, entity)
    .replace(/{temporary_password}/g, tempPassword);

  if (portalUrl) {
    renderedBody = renderedBody
      .replace(/{portal_url}/g, portalUrl)
      .replace(/https:\/\/proficiotherapy\.com\/login/g, portalUrl);
  }

  const isProviderRole = String(params.roleTitle || '').toLowerCase().trim() === 'provider';

  const res = await sendAesasEmail({
    to: params.employeeEmail,
    cc: '', // Onboarding emails are strictly confidential and excluded from CC roster per security governance
    subject: renderedSubject,
    body: renderedBody,
    templateCode: 'onboarding',
    allowNewOnboardingEmail: !isProviderRole,
    metadata: {
      action: 'NEW_EMPLOYEE_ONBOARDING',
      employeeName: params.employeeName,
      employeeEmail: params.employeeEmail,
      roleTitle: params.roleTitle,
      entityName: entity,
    },
  });

  return {
    success: res.success,
    messageId: res.resendId,
    simulated: res.simulated,
    error: res.error,
  };
};

export interface ExpirationAdvisoryItem {
  id: string;
  employeeName: string;
  employeeEmail?: string;
  discipline?: string;
  credentialType: string;
  payerName?: string;
  entityName?: string;
  expirationDate: string;
  daysRemaining: number;
}

/**
 * Automated Monthly Digest has been permanently disabled per policy:
 * Reminders are sent ONLY on the specific scheduled date & time to system-account employees.
 */
export const sendAesasMonthlyExpirationDigest = async (_options?: {
  recipientEmail?: string;
  employeeEmails?: string[];
  items?: ExpirationAdvisoryItem[];
}): Promise<{
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  count: number;
  recipientsCount: number;
  recipientsList: { to: string; cc: string };
  error?: string;
}> => {
  return {
    success: false,
    count: 0,
    recipientsCount: 0,
    recipientsList: { to: '', cc: '' },
    error: 'Automated Monthly Digest has been removed. Reminders are sent only at the scheduled date and time to employees with system accounts.',
  };
};

async function resolveSystemAccountAlertRecipient(): Promise<string> {
  const systemAccounts = await getAllEmployeeEmails();
  const configuredPrimary = String(aesasConfig.globalSentToEmail || '').trim().toLowerCase();
  if (configuredPrimary && systemAccounts.includes(configuredPrimary)) {
    return configuredPrimary;
  }
  const ccRoster = getProgrammedCcRoster()
    .map((e) => e.trim().toLowerCase())
    .filter((e) => systemAccounts.includes(e));
  if (ccRoster.length > 0) {
    return ccRoster[0];
  }
  return (
    systemAccounts.find((e) => e.includes('credentialing@')) ||
    systemAccounts.find((e) => e.includes('admin@')) ||
    systemAccounts[0] ||
    ''
  );
}

/**
 * Dispatches urgent expiration alert strictly to authorized system-account employees (NEVER to clinical staff).
 */
export const sendAesasDailyCountdownAlert = async (item: ExpirationAdvisoryItem): Promise<{
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  recipients?: { to: string; cc: string };
  error?: string;
}> => {
  const primaryRecipient = await resolveSystemAccountAlertRecipient();
  const systemAccounts = await getAllEmployeeEmails();
  const ccRoster = getProgrammedCcRoster()
    .map((e) => e.trim().toLowerCase())
    .filter((e) => systemAccounts.includes(e) && e !== primaryRecipient)
    .join(', ');

  const subject = `[URGENT: ${item.daysRemaining} DAYS REMAINING] Expiration Alert — ${item.employeeName} (${item.credentialType})`;

  const body = `CRITICAL CREDENTIAL EXPIRATION NOTICE:

Attention: Credentialing Lead & System Administrator (Regarding Clinician: ${item.employeeName})

ROUTING NOTICE:
Dispatched strictly to authorized system-account staff:
• Primary System Account Recipient: ${primaryRecipient || '(None configured)'}
• Programmed CC Roster: ${ccRoster || '(None)'}

The following clinical credential expires in ${item.daysRemaining} DAY(S):

• Clinician: ${item.employeeName}
• Credential / License: ${item.credentialType}
• Operating Entity: ${item.entityName || 'AGES Learning Solutions / Proficio Therapy Services'}
• Effective Expiration Date: ${item.expirationDate}
• Days Left: ${item.daysRemaining} day(s)

CRITICAL ACTION REQUIRED:
Please follow up internally to collect and upload the renewed license, attestation, or submission receipt in the Credentialing Portal.

Proficio Therapy Services & AGES Learning Solutions`;

  const result = await sendAesasEmail({
    to: primaryRecipient,
    cc: ccRoster,
    subject,
    body,
    templateCode: 'recredentialing',
    metadata: {
      action: 'DAILY_7_DAY_COUNTDOWN',
      clinicianName: item.employeeName,
      daysRemaining: item.daysRemaining,
      expirationDate: item.expirationDate,
    },
  });

  return {
    success: result.success,
    messageId: result.resendId,
    simulated: result.simulated,
    recipients: {
      to: primaryRecipient,
      cc: ccRoster,
    },
    error: result.error,
  };
};

/**
 * Dispatches an individual on-demand expiration alert strictly to authorized system-account employees
 * (NEVER to clinical staff).
 */
export const sendAesasIndividualExpirationAlert = async (item: ExpirationAdvisoryItem): Promise<{
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  recipients?: { to: string; cc: string };
  error?: string;
}> => {
  const primaryRecipient = await resolveSystemAccountAlertRecipient();
  const systemAccounts = await getAllEmployeeEmails();
  const ccRoster = getProgrammedCcRoster()
    .map((e) => e.trim().toLowerCase())
    .filter((e) => systemAccounts.includes(e) && e !== primaryRecipient)
    .join(', ');

  const subject = `[AESAS EXPIRATION ALERT: ${item.daysRemaining} DAYS LEFT] ${item.employeeName} — ${item.credentialType}`;

  const body = `CREDENTIAL EXPIRATION ADVISORY NOTICE:

Attention: Credentialing Operations & System Administrator (Regarding Clinician: ${item.employeeName})

ROUTING NOTICE:
Dispatched strictly to authorized system-account staff:
• Primary System Account Recipient: ${primaryRecipient || '(None configured)'}
• Programmed CC Roster: ${ccRoster || '(None)'}

Credential Details:
• Clinician: ${item.employeeName}
• Credential / License: ${item.credentialType}
• Payer / Licensing Board: ${item.payerName || 'State Licensing Board / Insurance Panel'}
• Entity Affiliation: ${item.entityName || 'AGES Learning Solutions / Proficio Therapy Services'}
• Effective Expiration Date: ${item.expirationDate}
• Days Remaining: ${item.daysRemaining} day(s)

ACTION REQUIRED:
Please ensure renewal applications, license attestations, or updated COI certificates are uploaded to the Credentialing Portal.

Automated Email Sending Alert System (AESAS)
Proficio Therapy Services & AGES Learning Solutions`;

  const result = await sendAesasEmail({
    to: primaryRecipient,
    cc: ccRoster,
    subject,
    body,
    templateCode: 'recredentialing',
    metadata: {
      action: 'INDIVIDUAL_EXPIRATION_ALERT',
      clinicianName: item.employeeName,
      daysRemaining: item.daysRemaining,
      expirationDate: item.expirationDate,
      credentialType: item.credentialType,
    },
  });

  return {
    success: result.success,
    messageId: result.resendId,
    simulated: result.simulated,
    recipients: {
      to: primaryRecipient,
      cc: ccRoster,
    },
    error: result.error,
  };
};

/**
 * Expiration Cycles Evaluator (Monthly digest permanently removed; only evaluates <=7d critical alerts when explicitly invoked)
 */
export const runAesasExpirationCycles = async (options?: {
  forceMonthlyDigest?: boolean;
  employeeEmails?: string[];
  items?: ExpirationAdvisoryItem[];
}): Promise<{
  monthlyDigestSent: boolean;
  dailyAlertsSent: number;
  results: any[];
}> => {
  const results: any[] = [];
  let dailyAlertsSent = 0;

  const rawItems = options?.items && options.items.length > 0
    ? options.items
    : await getRealClinicalStaffExpirations();

  const items = rawItems
    .map((i: any) => ({
      ...i,
      employeeName: i.employeeName || i.clinicianName || `${i.firstName || ''} ${i.lastName || ''}`.trim() || 'Clinical Staff Member',
      credentialType: i.credentialType || i.itemType || 'Credential / Insurance Panel',
      employeeEmail: '',
    }))
    .filter((i: any) => !isFakeEmployeeRecord(i));

  const criticalItems = items.filter((i) => i.daysRemaining >= 0 && i.daysRemaining <= 7);

  for (const crit of criticalItems) {
    const res = await sendAesasDailyCountdownAlert(crit);
    if (res.success) dailyAlertsSent++;
    results.push({ type: 'DAILY_7_DAY_ALERT', staff: crit.employeeName, ...res });
  }

  return {
    monthlyDigestSent: false,
    dailyAlertsSent,
    results,
  };
};


