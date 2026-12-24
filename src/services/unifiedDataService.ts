/**
 * CREDORA — Unified Data Aggregation & Persistence Service
 *
 * Centralizes:
 *   • Unified Notes CRUD (Individual & Group) with Supabase dual persistence
 *   • Saved Infographic / AI Report metadata persistence
 *   • Automatic Activity Event tracking (create / edit / delete history)
 *   • Zero-duplication aggregation of ALL live comment sources into:
 *       1) Activity Log (chronological events)
 *       2) Comments Roster (actual comment records)
 */

import { supabase } from '../lib/supabase';
import {
  Provider,
  CredentialingRecord,
  LegalEntity,
  Payer,
  Location,
} from '../types';
import { toComparableDateKey, formatDateTimeMMDDYYYY } from '../utils/dateFormat';
import { getCanonicalDesignation } from './aiAnalyticsEngine';

export type NoteScope = 'individual' | 'group';
export type NoteStatus = 'pending' | 'completed';
export type NoteTargetType = 'employee' | 'entity' | 'payer' | 'designation' | 'location' | 'group';

export interface NoteAssignmentItem {
  id: string;
  noteId: string;
  targetType: NoteTargetType;
  targetId: string;
  targetLabel: string;
}

export interface NoteReminderLogItem {
  id: string;
  noteId: string;
  reminderWindow: 'two_day_before' | 'same_day';
  recipientEmail: string;
  deliveryStatus: 'sent' | 'simulated' | 'skipped' | 'failed';
  providerMessageId?: string;
  errorMessage?: string;
  sentAt: string;
}

export interface UnifiedNoteItem {
  id: string;
  scope: NoteScope;
  title: string;
  description: string;
  status: NoteStatus;
  reminderDate?: string | null; // YYYY-MM-DD
  reminderTime?: string | null; // HH:MM (PST, default '09:00')
  reminderRecipients?: string[]; // Emails to notify (defaults to creator)
  emailReminderEnabled: boolean;
  createdByUserId?: string;
  createdByName?: string;
  createdByEmail?: string;
  completedAt?: string | null;
  completedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: NoteAssignmentItem[];
  reminderLogs: NoteReminderLogItem[];
}

export interface SavedAnalyticsMetadata {
  id: string;
  kind: 'infographic' | 'ai_report';
  periodMode: 'day' | 'week' | 'month' | 'year' | 'custom';
  startDate: string;
  endDate: string;
  title: string;
  summarySnapshot: string;
  metricsJson: Record<string, any>;
  createdBy?: string;
  createdByEmail?: string;
  createdAt: string;
}

export interface ActivityEventRecord {
  id: string;
  activityType: string;
  moduleSource: string;
  description: string;
  authorName: string;
  authorEmail?: string;
  employeeId?: string;
  employeeName?: string;
  entityId?: string;
  entityName?: string;
  payerId?: string;
  payerName?: string;
  recordRefType?: 'provider' | 'record' | 'payer' | 'entity' | 'location' | 'note';
  recordRefId?: string;
  timestampIso: string;
}

export interface UnifiedCommentItem {
  id: string;
  originalId: string;
  sourceModule: string;
  content: string;
  authorName: string;
  authorRole?: string;
  employeeId?: string;
  employeeName?: string;
  designation?: string;
  entityId?: string;
  entityName?: string;
  payerId?: string;
  payerName?: string;
  status: string;
  category?: string;
  timestampIso: string;
  timestampDisplay: string;
  recordRefType: 'provider' | 'record' | 'payer' | 'entity' | 'location' | 'note';
  recordRefId: string;
  canEditInline?: boolean;
}

export interface UnifiedActivityItem {
  id: string;
  activityType: string;
  moduleSource: string;
  description: string;
  authorName: string;
  employeeId?: string;
  employeeName?: string;
  entityId?: string;
  entityName?: string;
  payerId?: string;
  payerName?: string;
  recordRefType?: 'provider' | 'record' | 'payer' | 'entity' | 'location' | 'note';
  recordRefId?: string;
  timestampIso: string;
  timestampDisplay: string;
}

const FALLBACK_NOTES_KEY = 'credora_notes_v1';
const FALLBACK_LOGS_KEY = 'credora_note_reminder_logs_v1';
const FALLBACK_REPORTS_KEY = 'credora_saved_reports_v1';
const FALLBACK_ACTIVITY_KEY = 'credora_activity_events_v1';

function isMissingTableError(err: any): boolean {
  const msg = String(err?.message || err?.details || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function isMissingOptionalNotesColumnError(err: any): boolean {
  const msg = String(err?.message || err?.details || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    (code === '42703' || code === 'PGRST204') &&
    (msg.includes('reminder_time') || msg.includes('reminder_recipients'))
  );
}

export function normalizeReminderRecipients(list?: string[] | null, fallbackCreatorEmail?: string | null): string[] {
  const out = new Set<string>();
  for (const raw of list || []) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean && clean.includes('@') && clean.includes('.')) out.add(clean);
  }
  if (out.size === 0 && fallbackCreatorEmail) {
    const c = String(fallbackCreatorEmail).trim().toLowerCase();
    if (c && c.includes('@') && c.includes('.')) out.add(c);
  }
  return Array.from(out);
}

export function normalizeReminderTimeHHMM(raw?: string | null): string {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '09:00';
  const h = Math.max(0, Math.min(23, parseInt(m[1], 10)));
  const min = Math.max(0, Math.min(59, parseInt(m[2], 10)));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function safeTimestampIso(val?: string | null): string {
  if (!val) return new Date().toISOString();
  const parsed = Date.parse(val);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  const key = toComparableDateKey(val);
  if (key) return `${key}T12:00:00.000Z`;
  return new Date().toISOString();
}

function displayTimestamp(iso: string): string {
  try {
    return formatDateTimeMMDDYYYY(iso);
  } catch {
    return iso;
  }
}

async function readSystemConfigArray<T>(key: string): Promise<T[]> {
  if (!supabase) return [];
  try {
    const { data } = await supabase
      .from('system_config')
      .select('config_data')
      .eq('id', key)
      .maybeSingle();
    const items = data?.config_data?.items ?? data?.config_data;
    return Array.isArray(items) ? (items as T[]) : [];
  } catch {
    return [];
  }
}

async function writeSystemConfigArray<T>(key: string, items: T[]): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('system_config').upsert(
    {
      id: key,
      config_data: { items, updatedAt: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    throw error;
  }
}

// =============================================================================
// NOTES CRUD (Dual Persistence: dedicated tables -> system_config fallback)
// =============================================================================

export async function fetchNotes(): Promise<UnifiedNoteItem[]> {
  if (!supabase) return [];
  try {
    const { data: rows, error } = await supabase
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) {
      if (isMissingTableError(error)) {
        const [notes, logs] = await Promise.all([
          readSystemConfigArray<UnifiedNoteItem>(FALLBACK_NOTES_KEY),
          readSystemConfigArray<NoteReminderLogItem>(FALLBACK_LOGS_KEY),
        ]);
        const logsByNote = new Map<string, NoteReminderLogItem[]>();
        for (const l of logs) {
          const list = logsByNote.get(l.noteId) || [];
          list.push(l);
          logsByNote.set(l.noteId, list);
        }
        return notes
          .map((n: any) => ({
            ...n,
            reminderTime: normalizeReminderTimeHHMM(n.reminderTime || n.reminder_time || '09:00'),
            reminderRecipients: normalizeReminderRecipients(
              n.reminderRecipients || n.reminder_recipients,
              n.createdByEmail || n.created_by_email
            ),
            assignments: Array.isArray(n.assignments) ? n.assignments : [],
            reminderLogs: logsByNote.get(n.id) || n.reminderLogs || [],
          }))
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      }
      throw error;
    }

    const [{ data: assignRows }, { data: logRows }] = await Promise.all([
      supabase.from('note_assignments').select('*').limit(5000),
      supabase.from('note_reminder_logs').select('*').order('sent_at', { ascending: false }).limit(5000),
    ]);

    const assignMap = new Map<string, NoteAssignmentItem[]>();
    for (const a of assignRows || []) {
      const list = assignMap.get(a.note_id) || [];
      list.push({
        id: a.id,
        noteId: a.note_id,
        targetType: a.target_type,
        targetId: a.target_id,
        targetLabel: a.target_label,
      });
      assignMap.set(a.note_id, list);
    }

    const logMap = new Map<string, NoteReminderLogItem[]>();
    for (const l of logRows || []) {
      const list = logMap.get(l.note_id) || [];
      list.push({
        id: l.id,
        noteId: l.note_id,
        reminderWindow: l.reminder_window,
        recipientEmail: l.recipient_email,
        deliveryStatus: l.delivery_status,
        providerMessageId: l.provider_message_id || undefined,
        errorMessage: l.error_message || undefined,
        sentAt: l.sent_at,
      });
      logMap.set(l.note_id, list);
    }

    return (rows || []).map((n: any) => ({
      id: n.id,
      scope: n.scope,
      title: n.title,
      description: n.description || '',
      status: n.status,
      reminderDate: n.reminder_date || null,
      reminderTime: normalizeReminderTimeHHMM(n.reminder_time || n.reminderTime || '09:00'),
      reminderRecipients: normalizeReminderRecipients(
        n.reminder_recipients || n.reminderRecipients,
        n.created_by_email || n.createdByEmail
      ),
      emailReminderEnabled: Boolean(n.email_reminder_enabled),
      createdByUserId: n.created_by_user_id || undefined,
      createdByName: n.created_by_name || undefined,
      createdByEmail: n.created_by_email || undefined,
      completedAt: n.completed_at || null,
      completedBy: n.completed_by || null,
      createdAt: n.created_at,
      updatedAt: n.updated_at,
      assignments: assignMap.get(n.id) || [],
      reminderLogs: logMap.get(n.id) || [],
    }));
  } catch (err) {
    console.warn('[UnifiedData] fetchNotes error:', err);
    return [];
  }
}

export async function saveNote(
  note: Omit<UnifiedNoteItem, 'id' | 'createdAt' | 'updatedAt' | 'reminderLogs'> & {
    id?: string;
    createdAt?: string;
  }
): Promise<UnifiedNoteItem> {
  const nowIso = new Date().toISOString();
  const isNew = !note.id;
  const noteId = note.id || `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const normalizedTime = normalizeReminderTimeHHMM(note.reminderTime || '09:00');
  const normalizedRecipients = normalizeReminderRecipients(note.reminderRecipients, note.createdByEmail);
  const fullNote: UnifiedNoteItem = {
    ...note,
    id: noteId,
    reminderDate: note.reminderDate ? toComparableDateKey(note.reminderDate) || null : null,
    reminderTime: normalizedTime,
    reminderRecipients: normalizedRecipients,
    createdAt: note.createdAt || nowIso,
    updatedAt: nowIso,
    assignments: (note.assignments || []).map((a, idx) => ({
      ...a,
      id: a.id || `na-${noteId}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      noteId,
    })),
    reminderLogs: [],
  };

  if (supabase) {
    const baseRow: Record<string, any> = {
      id: fullNote.id,
      scope: fullNote.scope,
      title: fullNote.title,
      description: fullNote.description,
      status: fullNote.status,
      reminder_date: fullNote.reminderDate || null,
      email_reminder_enabled: fullNote.emailReminderEnabled,
      created_by_user_id: fullNote.createdByUserId || null,
      created_by_name: fullNote.createdByName || null,
      created_by_email: fullNote.createdByEmail || null,
      completed_at: fullNote.completedAt || null,
      completed_by: fullNote.completedBy || null,
      created_at: fullNote.createdAt,
      updated_at: fullNote.updatedAt,
    };

    let { error } = await supabase
      .from('notes')
      .upsert(
        {
          ...baseRow,
          reminder_time: normalizedTime,
          reminder_recipients: normalizedRecipients,
        },
        { onConflict: 'id' }
      );

    if (error && isMissingOptionalNotesColumnError(error)) {
      const retry = await supabase.from('notes').upsert(baseRow, { onConflict: 'id' });
      error = retry.error;
    }

    if (error && isMissingTableError(error)) {
      const existing = await readSystemConfigArray<UnifiedNoteItem>(FALLBACK_NOTES_KEY);
      const idx = existing.findIndex((n) => n.id === fullNote.id);
      if (idx >= 0) {
        fullNote.reminderLogs = existing[idx].reminderLogs || [];
        existing[idx] = fullNote;
      } else {
        existing.unshift(fullNote);
      }
      await writeSystemConfigArray(FALLBACK_NOTES_KEY, existing);
    } else if (error) {
      throw error;
    } else {
      await supabase.from('note_assignments').delete().eq('note_id', fullNote.id);
      if (fullNote.assignments.length > 0) {
        await supabase.from('note_assignments').insert(
          fullNote.assignments.map((a) => ({
            id: a.id,
            note_id: fullNote.id,
            target_type: a.targetType,
            target_id: a.targetId,
            target_label: a.targetLabel,
          }))
        );
      }
    }
  }

  // Automatic Activity Log sync
  await recordActivityEvent({
    activityType: isNew ? 'NOTE_CREATED' : 'NOTE_UPDATED',
    moduleSource: 'Notes',
    description: `${isNew ? 'Created' : 'Updated'} ${fullNote.scope} note: "${fullNote.title}"${fullNote.reminderDate ? ` (Reminder: ${fullNote.reminderDate} at ${normalizedTime} PST)` : ''}`,
    authorName: fullNote.createdByName || 'Credentialing Staff',
    authorEmail: fullNote.createdByEmail,
    recordRefType: 'note',
    recordRefId: fullNote.id,
    employeeId: fullNote.assignments.find((a) => a.targetType === 'employee')?.targetId,
    employeeName: fullNote.assignments.find((a) => a.targetType === 'employee')?.targetLabel,
    entityId: fullNote.assignments.find((a) => a.targetType === 'entity')?.targetId,
    entityName: fullNote.assignments.find((a) => a.targetType === 'entity')?.targetLabel,
    payerId: fullNote.assignments.find((a) => a.targetType === 'payer')?.targetId,
    payerName: fullNote.assignments.find((a) => a.targetType === 'payer')?.targetLabel,
  });

  return fullNote;
}

export async function toggleNoteStatus(
  note: UnifiedNoteItem,
  nextStatus: NoteStatus,
  actorName: string,
  actorEmail?: string
): Promise<UnifiedNoteItem> {
  const nowIso = new Date().toISOString();
  const updated: UnifiedNoteItem = {
    ...note,
    status: nextStatus,
    completedAt: nextStatus === 'completed' ? nowIso : null,
    completedBy: nextStatus === 'completed' ? actorName : null,
    updatedAt: nowIso,
  };

  if (supabase) {
    const { error } = await supabase
      .from('notes')
      .update({
        status: updated.status,
        completed_at: updated.completedAt,
        completed_by: updated.completedBy,
        updated_at: updated.updatedAt,
      })
      .eq('id', note.id);

    if (error && isMissingTableError(error)) {
      const existing = await readSystemConfigArray<UnifiedNoteItem>(FALLBACK_NOTES_KEY);
      const nextList = existing.map((n) => (n.id === note.id ? updated : n));
      await writeSystemConfigArray(FALLBACK_NOTES_KEY, nextList);
    } else if (error) {
      throw error;
    }
  }

  await recordActivityEvent({
    activityType: nextStatus === 'completed' ? 'NOTE_COMPLETED' : 'NOTE_REOPENED',
    moduleSource: 'Notes',
    description: `${nextStatus === 'completed' ? 'Completed' : 'Reopened'} note: "${note.title}"`,
    authorName: actorName,
    authorEmail: actorEmail,
    recordRefType: 'note',
    recordRefId: note.id,
  });

  return updated;
}

export async function deleteNote(
  note: UnifiedNoteItem,
  actorName: string,
  actorEmail?: string
): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('notes').delete().eq('id', note.id);
    if (error && isMissingTableError(error)) {
      const existing = await readSystemConfigArray<UnifiedNoteItem>(FALLBACK_NOTES_KEY);
      await writeSystemConfigArray(
        FALLBACK_NOTES_KEY,
        existing.filter((n) => n.id !== note.id)
      );
    } else if (error) {
      throw error;
    }
  }

  await recordActivityEvent({
    activityType: 'NOTE_DELETED',
    moduleSource: 'Notes',
    description: `Deleted ${note.scope} note: "${note.title}"`,
    authorName: actorName,
    authorEmail: actorEmail,
    recordRefType: 'note',
    recordRefId: note.id,
  });
}

// =============================================================================
// ACTIVITY EVENTS (Centralized Synced Log)
// =============================================================================

export async function fetchActivityEvents(): Promise<ActivityEventRecord[]> {
  if (!supabase) return [];
  try {
    const [configEvents, auditRes] = await Promise.all([
      readSystemConfigArray<ActivityEventRecord>(FALLBACK_ACTIVITY_KEY),
      supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300),
    ]);

    const mappedAudit: ActivityEventRecord[] = (auditRes?.data || []).map((row: any) => ({
      id: `audit-${row.id}`,
      activityType: row.activity_type || row.action || 'SYSTEM_EVENT',
      moduleSource: row.module_source || row.table_name || 'System',
      description:
        row.new_values?.description ||
        row.new_values?.comment ||
        `${row.action || 'Updated'} record on ${row.table_name || 'system'}${row.record_id ? ` (${row.record_id})` : ''}`,
      authorName: row.new_values?.authorName || row.actor_email || 'System',
      authorEmail: row.actor_email || undefined,
      employeeId: row.employee_id || undefined,
      entityId: row.entity_id || undefined,
      payerId: row.payer_id || undefined,
      recordRefType: row.record_ref_type || (row.table_name === 'providers' ? 'provider' : row.table_name === 'credentialing_records' ? 'record' : undefined),
      recordRefId: row.record_ref_id || row.record_id || undefined,
      timestampIso: safeTimestampIso(row.created_at),
    }));

    const seen = new Set<string>();
    const combined: ActivityEventRecord[] = [];
    for (const item of [...configEvents, ...mappedAudit]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      combined.push(item);
    }
    return combined.sort((a, b) => Date.parse(b.timestampIso) - Date.parse(a.timestampIso));
  } catch {
    return [];
  }
}

export async function recordActivityEvent(
  event: Omit<ActivityEventRecord, 'id' | 'timestampIso'>
): Promise<ActivityEventRecord> {
  const fullEvent: ActivityEventRecord = {
    ...event,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: new Date().toISOString(),
  };

  if (supabase) {
    try {
      const existing = await readSystemConfigArray<ActivityEventRecord>(FALLBACK_ACTIVITY_KEY);
      await writeSystemConfigArray(FALLBACK_ACTIVITY_KEY, [fullEvent, ...existing].slice(0, 1000));
    } catch {}
  }

  return fullEvent;
}

// =============================================================================
// SAVED ANALYTICS / REPORTS METADATA
// =============================================================================

export async function fetchSavedAnalyticsMetadata(
  kind?: 'infographic' | 'ai_report'
): Promise<SavedAnalyticsMetadata[]> {
  if (!supabase) return [];
  try {
    let query = supabase
      .from('saved_analytics_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (kind) query = query.eq('kind', kind);
    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        const list = await readSystemConfigArray<SavedAnalyticsMetadata>(FALLBACK_REPORTS_KEY);
        return kind ? list.filter((x) => x.kind === kind) : list;
      }
      throw error;
    }

    return (data || []).map((r: any) => ({
      id: r.id,
      kind: r.kind,
      periodMode: r.period_mode,
      startDate: r.start_date,
      endDate: r.end_date,
      title: r.title,
      summarySnapshot: r.summary_snapshot || '',
      metricsJson: r.metrics_json || {},
      createdBy: r.created_by || undefined,
      createdByEmail: r.created_by_email || undefined,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export async function saveAnalyticsMetadata(
  meta: Omit<SavedAnalyticsMetadata, 'id' | 'createdAt'>
): Promise<SavedAnalyticsMetadata> {
  const fullMeta: SavedAnalyticsMetadata = {
    ...meta,
    id: `sar-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  if (supabase) {
    const { error } = await supabase.from('saved_analytics_reports').insert([
      {
        id: fullMeta.id,
        kind: fullMeta.kind,
        period_mode: fullMeta.periodMode,
        start_date: fullMeta.startDate,
        end_date: fullMeta.endDate,
        title: fullMeta.title,
        summary_snapshot: fullMeta.summarySnapshot,
        metrics_json: fullMeta.metricsJson,
        created_by: fullMeta.createdBy || null,
        created_by_email: fullMeta.createdByEmail || null,
        created_at: fullMeta.createdAt,
      },
    ]);

    if (error && isMissingTableError(error)) {
      const existing = await readSystemConfigArray<SavedAnalyticsMetadata>(FALLBACK_REPORTS_KEY);
      await writeSystemConfigArray(FALLBACK_REPORTS_KEY, [fullMeta, ...existing].slice(0, 200));
    } else if (error) {
      throw error;
    }
  }

  return fullMeta;
}

// =============================================================================
// ZERO-DUPLICATION AGGREGATION (Feeds Comments Roster & Activity Log)
// =============================================================================

const normEntityId = (id?: string) => (!id ? '' : id === 'ent-2' ? 'ent-pstg-inc' : id);

/**
 * Excludes auto-generated matrix status toggles (e.g., "Manage Insurances: Yes",
 * "Manage Insurances: Not Initiated") and bare status-only tokens so that
 * Comments Roster, Activity Log, Infographic, and AI Report Maker strictly reflect
 * real comments written by credentialing staff.
 */
const AUTO_STATUS_MATRIX_RE =
  /^manage\s*insurances?\s*:\s*(yes|no|pending|approved|closed|submitted|not\s*initiated|non\s*initiated|not\s*started|not\s*applicable|n\/?a|in\s*progress|complete|completed|none|active|inactive|linked|effective|overdue|custom|-+)\.?$/i;

const BARE_STATUS_TOKEN_RE =
  /^(yes|no|n\/?a|na|none|null|nil|undefined|-+|—+|pending|approved|submitted|closed|active|inactive|initiated|not\s*initiated|non\s*initiated|not\s*started|not\s*applicable|in\s*progress|completed|complete|overdue|linked|effective|open|draft|yes\/no|tbd|todo|custom)$/i;

const AUTO_TOGGLE_COMMENT_RE =
  /^(status\s*(set|changed|updated)\s*(to|:)\s*(yes|no|pending|approved|closed|submitted|not\s*initiated|non\s*initiated|not\s*applicable|n\/?a|active|inactive|linked|effective)\.?)$/i;

const AUTO_ACTIVITY_LOG_RE =
  /^(linked\s+(staff\s+member\s+with|with\s+payer)|application\s+(created|submitted|approved|updated|deleted)|record\s+(created|updated|deleted)|provider\s+(created|updated|added|deleted|linked)|stage\s+(changed|updated|moved)|reminder\s+(set|scheduled|sent|dispatched)|email\s+reminder|updated\s+profile|created\s+(individual|group)\s+note|deleted\s+(individual|group)\s+note|completed\s+note|reopened\s+note|\[docx\s)/i;

const NON_HUMAN_AUTHOR_RE =
  /^(system|aesas|aesas\s+scheduler|automation|automated|auto|bot|scheduler|migration|import|docx\s+import|supabase|admin\s+bot|workflow)$/i;

export function isRealStaffComment(raw?: string | null, authorName?: string | null): boolean {
  if (authorName && NON_HUMAN_AUTHOR_RE.test(String(authorName).trim())) return false;
  if (!raw) return false;
  const trimmed = String(raw).trim();
  if (!trimmed) return false;
  if (AUTO_STATUS_MATRIX_RE.test(trimmed)) return false;
  if (BARE_STATUS_TOKEN_RE.test(trimmed)) return false;
  if (AUTO_TOGGLE_COMMENT_RE.test(trimmed)) return false;
  if (AUTO_ACTIVITY_LOG_RE.test(trimmed)) return false;
  return true;
}

/**
 * Deterministic zero-cost summarizer that condenses verbose credentialing staff
 * comments into a concise, readable summary line for the Notes tab.
 */
export function summarizeCommentConcise(raw?: string | null, maxLen = 115): string {
  const cleaned = String(raw || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/^\[(DOCX|NOTE|AUTO)[^\]]*\]:?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;

  // Prefer the first meaningful sentence if concise enough
  const firstSentenceMatch = cleaned.match(/^(.{25,115}?[.!?])(\s|$)/);
  if (firstSentenceMatch && firstSentenceMatch[1].length <= maxLen) {
    return firstSentenceMatch[1].trim();
  }

  // Otherwise truncate cleanly at a word boundary
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 40 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\s—-]+$/, '')}…`;
}

/**
 * Returns ONLY real written comments authored by credentialing/clinical staff
 * inside comments tabs across the system (Employee Directory 360 commentLogs,
 * Credentialing Tracker comments, and Follow-Up logs). Does NOT include
 * payer/location/enrollment notes, matrix status toggles, or audit changes.
 */
export function buildSystemWrittenCommentsOnly(params: {
  providers: Provider[];
  records: CredentialingRecord[];
  entities: LegalEntity[];
  payers: Payer[];
}): UnifiedCommentItem[] {
  const { providers, records, entities, payers } = params;
  const list: UnifiedCommentItem[] = [];

  const entityNameById = (id?: string) => {
    const n = normEntityId(id);
    if (!n) return undefined;
    const found = entities.find((e) => normEntityId(e.id) === n);
    return found?.dba || found?.legalName || id;
  };
  const payerNameById = (id?: string) => {
    if (!id) return undefined;
    return payers.find((p) => p.id === id)?.name || id;
  };
  const providerById = (id?: string) => (id ? providers.find((p) => p.id === id) : undefined);

  // 1. Employee Directory 360 / Clinician comments tab
  for (const p of providers || []) {
    const pName = p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Clinician';
    const eId = normEntityId(p.primaryEntityId || p.entityIds?.[0]);
    const eName = entityNameById(eId);
    const desig = getCanonicalDesignation(p);

    for (const c of p.commentLogs || []) {
      const content = String(c.comment || c.notes || '').trim();
      if (!isRealStaffComment(content, c.authorName)) continue;
      const iso = safeTimestampIso(c.timestamp);
      list.push({
        id: `prov-cmt-${p.id}-${c.id}`,
        originalId: c.id,
        sourceModule: 'Employee Directory 360',
        content,
        authorName: c.authorName || 'Credentialing Team',
        authorRole: c.authorRole,
        employeeId: p.id,
        employeeName: pName,
        designation: desig,
        entityId: eId || undefined,
        entityName: eName,
        status: c.statusTo || p.currentStatus || 'Active',
        category: c.category || 'General',
        timestampIso: iso,
        timestampDisplay: displayTimestamp(iso),
        recordRefType: 'provider',
        recordRefId: p.id,
        canEditInline: true,
      });
    }
  }

  // 2. Credentialing Tracker written comments tab entries ONLY (exclude auto follow-up logs)
  for (const r of records || []) {
    const prov = providerById(r.providerId);
    const pName = prov ? prov.fullName || `${prov.firstName || ''} ${prov.lastName || ''}`.trim() : undefined;
    const eId = normEntityId(r.entityId);
    const eName = entityNameById(eId);
    const payName = payerNameById(r.payerId);
    const desig = prov ? getCanonicalDesignation(prov) : r.discipline;

    for (const c of r.comments || []) {
      const commentText = String(c.commentText || '').trim();
      if (!isRealStaffComment(commentText, c.authorName)) continue;
      const iso = safeTimestampIso(c.timestamp || c.dateCreated);
      list.push({
        id: `rec-cmt-${r.id}-${c.id}`,
        originalId: c.id,
        sourceModule: 'Credentialing Tracker',
        content: commentText,
        authorName: c.authorName || 'Credentialing Team',
        authorRole: c.authorRole,
        employeeId: r.providerId,
        employeeName: pName,
        designation: desig,
        entityId: eId || undefined,
        entityName: eName,
        payerId: r.payerId,
        payerName: payName,
        status: r.stage,
        category: 'Credentialing Comment',
        timestampIso: iso,
        timestampDisplay: displayTimestamp(iso),
        recordRefType: 'record',
        recordRefId: r.id,
      });
    }
  }

  return list.sort((a, b) => Date.parse(b.timestampIso) - Date.parse(a.timestampIso));
}

/**
 * Comments Roster = ONLY written comments from comments tabs across the system
 * + entries from the Notes tab. No enrollment/payer/location notes or audit changes.
 */
export function buildUnifiedComments(params: {
  providers: Provider[];
  records: CredentialingRecord[];
  entities: LegalEntity[];
  payers: Payer[];
  locations: Location[];
  notes: UnifiedNoteItem[];
}): UnifiedCommentItem[] {
  const { providers, records, entities, payers, notes } = params;
  const entityNameById = (id?: string) => {
    const n = normEntityId(id);
    if (!n) return undefined;
    const found = entities.find((e) => normEntityId(e.id) === n);
    return found?.dba || found?.legalName || id;
  };
  const providerById = (id?: string) => (id ? providers.find((p) => p.id === id) : undefined);

  const list: UnifiedCommentItem[] = [
    ...buildSystemWrittenCommentsOnly({ providers, records, entities, payers }),
  ];

  // Unified Notes tab entries
  for (const n of notes || []) {
    const empAssign = n.assignments.find((a) => a.targetType === 'employee');
    const entAssign = n.assignments.find((a) => a.targetType === 'entity');
    const payAssign = n.assignments.find((a) => a.targetType === 'payer');
    const prov = empAssign ? providerById(empAssign.targetId) : undefined;
    const iso = safeTimestampIso(n.updatedAt || n.createdAt);
    list.push({
      id: `note-row-${n.id}`,
      originalId: n.id,
      sourceModule: `Notes (${n.scope === 'group' ? 'Group' : 'Individual'})`,
      content: `${n.title}${n.description ? ` — ${n.description}` : ''}`,
      authorName: n.createdByName || 'Credentialing Team',
      employeeId: empAssign?.targetId,
      employeeName: empAssign?.targetLabel,
      designation: prov ? getCanonicalDesignation(prov) : undefined,
      entityId: entAssign ? normEntityId(entAssign.targetId) : undefined,
      entityName: entAssign?.targetLabel,
      payerId: payAssign?.targetId,
      payerName: payAssign?.targetLabel,
      status: n.status === 'completed' ? 'Completed' : 'Pending',
      category: n.scope === 'group' ? 'Group Note' : 'Individual Note',
      timestampIso: iso,
      timestampDisplay: displayTimestamp(iso),
      recordRefType: 'note',
      recordRefId: n.id,
    });
  }

  return list.sort((a, b) => Date.parse(b.timestampIso) - Date.parse(a.timestampIso));
}

export function buildUnifiedActivities(params: {
  providers: Provider[];
  records: CredentialingRecord[];
  entities: LegalEntity[];
  payers: Payer[];
  locations: Location[];
  notes: UnifiedNoteItem[];
  persistedEvents: ActivityEventRecord[];
  comments?: UnifiedCommentItem[];
}): UnifiedActivityItem[] {
  const { providers, records, entities, payers, locations, notes, persistedEvents } = params;
  const comments =
    params.comments || buildUnifiedComments({ providers, records, entities, payers, locations, notes });

  const entityNameById = (id?: string) => {
    const n = normEntityId(id);
    if (!n) return undefined;
    const found = entities.find((e) => normEntityId(e.id) === n);
    return found?.dba || found?.legalName || id;
  };
  const payerNameById = (id?: string) => (id ? payers.find((p) => p.id === id)?.name || id : undefined);
  const providerNameById = (id?: string) => {
    const p = id ? providers.find((x) => x.id === id) : undefined;
    return p ? p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() : undefined;
  };

  const activities: UnifiedActivityItem[] = [];

  // 1. Backfilled & live comment activities
  for (const c of comments) {
    activities.push({
      id: `act-cmt-${c.id}`,
      activityType: c.sourceModule.startsWith('Notes') ? 'Note Record' : 'Comment Added',
      moduleSource: c.sourceModule,
      description: c.content,
      authorName: c.authorName,
      employeeId: c.employeeId,
      employeeName: c.employeeName,
      entityId: c.entityId,
      entityName: c.entityName,
      payerId: c.payerId,
      payerName: c.payerName,
      recordRefType: c.recordRefType,
      recordRefId: c.recordRefId,
      timestampIso: c.timestampIso,
      timestampDisplay: c.timestampDisplay,
    });
  }

  // 2. Credentialing record auditTrail events
  for (const r of records || []) {
    const pName = providerNameById(r.providerId);
    const eId = normEntityId(r.entityId);
    const eName = entityNameById(eId);
    const pyName = payerNameById(r.payerId);

    for (const a of r.auditTrail || []) {
      const iso = safeTimestampIso(a.timestamp);
      const desc = a.notes
        ? `${a.action}: ${a.notes}`
        : a.fieldChanged
        ? `${a.action} (${a.fieldChanged}: ${a.previousValue || '—'} → ${a.newValue || '—'})`
        : a.action;
      activities.push({
        id: `act-tr-${r.id}-${a.id}`,
        activityType: a.action || 'Record Updated',
        moduleSource: 'Credentialing Tracker',
        description: desc,
        authorName: a.userName || 'System',
        employeeId: r.providerId,
        employeeName: pName,
        entityId: eId || undefined,
        entityName: eName,
        payerId: r.payerId,
        payerName: pyName,
        recordRefType: 'record',
        recordRefId: r.id,
        timestampIso: iso,
        timestampDisplay: displayTimestamp(iso),
      });
    }
  }

  // 3. Reminder delivery logs from Notes
  for (const n of notes || []) {
    for (const l of n.reminderLogs || []) {
      const iso = safeTimestampIso(l.sentAt);
      activities.push({
        id: `act-nrl-${l.id}`,
        activityType: 'Reminder Dispatch',
        moduleSource: 'Notes Reminders',
        description: `Email reminder (${l.reminderWindow === 'two_day_before' ? '2-day advance' : 'same-day'}) for "${n.title}" to ${l.recipientEmail} — ${l.deliveryStatus.toUpperCase()}`,
        authorName: 'AESAS Scheduler',
        recordRefType: 'note',
        recordRefId: n.id,
        timestampIso: iso,
        timestampDisplay: displayTimestamp(iso),
      });
    }
  }

  // 4. Persisted activity events (including edits, deletes, status transitions)
  for (const ev of persistedEvents || []) {
    if (!isRealStaffComment(ev.description)) continue;
    const iso = safeTimestampIso(ev.timestampIso);
    activities.push({
      id: `act-ev-${ev.id}`,
      activityType: ev.activityType,
      moduleSource: ev.moduleSource,
      description: ev.description,
      authorName: ev.authorName,
      employeeId: ev.employeeId,
      employeeName: ev.employeeName || providerNameById(ev.employeeId),
      entityId: ev.entityId ? normEntityId(ev.entityId) : undefined,
      entityName: ev.entityName || entityNameById(ev.entityId),
      payerId: ev.payerId,
      payerName: ev.payerName || payerNameById(ev.payerId),
      recordRefType: ev.recordRefType,
      recordRefId: ev.recordRefId,
      timestampIso: iso,
      timestampDisplay: displayTimestamp(iso),
    });
  }

  return activities.sort((a, b) => Date.parse(b.timestampIso) - Date.parse(a.timestampIso));
}
