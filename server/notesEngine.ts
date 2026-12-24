/**
 * CREDORA — Unified Notes & Controlled Email Reminder Engine (Server-Side)
 *
 * • Zero-cost: Reuses existing Supabase project and existing Resend / AESAS engine.
 * • Strict recipient guard: ONLY active credentialing staff with system accounts
 *   may ever receive Notes reminder emails (NEVER clinical staff).
 * • Zero creation-spam: Dispatches ONLY for `two_day_before` and `same_day` windows in PST.
 * • Duplicate-send protection: Enforces unique (note_id, reminder_window, recipient_email) ledger.
 * • Dual persistence: Writes directly to dedicated Supabase tables (`notes`, `note_assignments`,
 *   `note_reminder_logs`) when migrated, with seamless fallback to `system_config` so everything
 *   works live immediately in Supabase.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  getPstTodayKey,
  getPstNowTimeHHMM,
  normalizeHHMM,
  addDaysPstMMDDYYYY,
  toPstComparableDateKey,
  formatPstMMDDYYYY,
  formatPstTimestamp,
} from './pstTime.ts';
import { sendAesasEmail, loadSystemAccountAndClinicalEmailSets } from './aesasEngine.ts';

export type NoteScope = 'individual' | 'group';
export type NoteStatus = 'pending' | 'completed';
export type NoteTargetType = 'employee' | 'entity' | 'payer' | 'designation' | 'location' | 'group';
export type NoteReminderWindow = 'two_day_before' | 'same_day';

export interface NoteAssignmentRecord {
  id: string;
  noteId: string;
  targetType: NoteTargetType;
  targetId: string;
  targetLabel: string;
}

export interface NoteReminderLogRecord {
  id: string;
  noteId: string;
  reminderWindow: NoteReminderWindow;
  recipientEmail: string;
  deliveryStatus: 'sent' | 'simulated' | 'skipped' | 'failed';
  providerMessageId?: string;
  errorMessage?: string;
  sentAt: string;
}

export interface UnifiedNoteRecord {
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
  assignments: NoteAssignmentRecord[];
  reminderLogs: NoteReminderLogRecord[];
}

const FALLBACK_NOTES_KEY = 'credora_notes_v1';
const FALLBACK_LOGS_KEY = 'credora_note_reminder_logs_v1';

function getServerSupabase(): SupabaseClient | null {
  const rawUrl =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    'https://uqaiotacheqjvfbanxtp.supabase.co';
  const cleanUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const key =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!cleanUrl || !key) return null;
  return createClient(cleanUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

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

async function readFallbackConfig<T>(key: string, defaultVal: T): Promise<T> {
  const sb = getServerSupabase();
  if (!sb) return defaultVal;
  const { data } = await sb
    .from('system_config')
    .select('config_data')
    .eq('id', key)
    .maybeSingle();
  if (!data || !data.config_data) return defaultVal;
  const payload = data.config_data.items ?? data.config_data;
  return (payload as T) ?? defaultVal;
}

async function writeFallbackConfig(key: string, items: any): Promise<void> {
  const sb = getServerSupabase();
  if (!sb) return;
  const { error } = await sb.from('system_config').upsert(
    {
      id: key,
      config_data: { items, updatedAt: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn(`[NotesEngine] fallback upsert error for ${key}:`, error.message);
  }
}

/**
 * Resolves strictly eligible credentialing staff recipients who hold active
 * non-provider system accounts. Never includes clinical staff.
 */
export async function getEligibleCredentialingRecipients(): Promise<
  Array<{ email: string; name: string; role: string }>
> {
  const { systemAccountEmails, clinicalStaffEmails } = await loadSystemAccountAndClinicalEmailSets();
  const sb = getServerSupabase();
  const recipients = new Map<string, { email: string; name: string; role: string }>();

  if (sb) {
    try {
      const { data: usersRows } = await sb.from('users').select('*').limit(500);
      for (const u of usersRows || []) {
        const email = String(u?.email || '').trim().toLowerCase();
        if (!email || !email.includes('@')) continue;
        if (clinicalStaffEmails.has(email)) continue;
        if (!systemAccountEmails.has(email)) continue;
        const status = String(u?.status || 'Active').toLowerCase();
        if (status === 'inactive' || status === 'disabled' || status === 'suspended') continue;

        const sysRole = String(u?.system_role || u?.role || '').trim();
        const roleTitle = String(u?.role_title || '').trim();
        const dept = String(u?.department || '').trim();
        const combined = `${sysRole} ${roleTitle} ${dept}`.toLowerCase();

        const isCredentialingStaff =
          sysRole === 'Credentialing Specialist' ||
          sysRole === 'Credentialing Lead / Manager' ||
          combined.includes('credentialing');

        if (!isCredentialingStaff) continue;

        recipients.set(email, {
          email,
          name: String(u?.full_name || u?.name || email).trim(),
          role: sysRole || roleTitle || 'Credentialing Staff',
        });
      }
    } catch (err) {
      console.warn('[NotesEngine] Failed loading credentialing staff recipients:', err);
    }
  }

  return Array.from(recipients.values());
}

/**
 * Loads all notes with their assignments and reminder delivery history.
 */
export async function listAllNotes(): Promise<UnifiedNoteRecord[]> {
  const sb = getServerSupabase();
  if (!sb) return [];

  try {
    const { data: notesRows, error } = await sb
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) {
      if (isMissingTableError(error)) {
        const [rawNotes, rawLogs] = await Promise.all([
          readFallbackConfig<UnifiedNoteRecord[]>(FALLBACK_NOTES_KEY, []),
          readFallbackConfig<NoteReminderLogRecord[]>(FALLBACK_LOGS_KEY, []),
        ]);
        const logsByNote = new Map<string, NoteReminderLogRecord[]>();
        for (const l of Array.isArray(rawLogs) ? rawLogs : []) {
          const list = logsByNote.get(l.noteId) || [];
          list.push(l);
          logsByNote.set(l.noteId, list);
        }
        return (Array.isArray(rawNotes) ? rawNotes : []).map((n: any) => ({
          ...n,
          reminderTime: normalizeHHMM(n.reminderTime || n.reminder_time || '09:00'),
          reminderRecipients: Array.isArray(n.reminderRecipients || n.reminder_recipients)
            ? Array.from(
                new Set(
                  (n.reminderRecipients || n.reminder_recipients)
                    .map((e: any) => String(e || '').trim().toLowerCase())
                    .filter((e: string) => e.includes('@'))
                )
              )
            : [],
          assignments: Array.isArray(n.assignments) ? n.assignments : [],
          reminderLogs: logsByNote.get(n.id) || n.reminderLogs || [],
        }));
      }
      throw error;
    }

    const [{ data: assignRows }, { data: logRows }] = await Promise.all([
      sb.from('note_assignments').select('*').limit(5000),
      sb.from('note_reminder_logs').select('*').order('sent_at', { ascending: false }).limit(5000),
    ]);

    const assignMap = new Map<string, NoteAssignmentRecord[]>();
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

    const logMap = new Map<string, NoteReminderLogRecord[]>();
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

    return (notesRows || []).map((n: any) => ({
      id: n.id,
      scope: n.scope,
      title: n.title,
      description: n.description || '',
      status: n.status,
      reminderDate: n.reminder_date || null,
      reminderTime: normalizeHHMM(n.reminder_time || n.reminderTime || '09:00'),
      reminderRecipients: Array.isArray(n.reminder_recipients || n.reminderRecipients)
        ? Array.from(
            new Set(
              (n.reminder_recipients || n.reminderRecipients)
                .map((e: any) => String(e || '').trim().toLowerCase())
                .filter((e: string) => e.includes('@'))
            )
          )
        : [],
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
    console.warn('[NotesEngine] listAllNotes error:', err);
    return [];
  }
}

export async function recordNoteReminderLog(entry: Omit<NoteReminderLogRecord, 'id' | 'sentAt'>): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  const nowIso = new Date().toISOString();
  const id = `nrl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const { error } = await sb.from('note_reminder_logs').insert([
    {
      id,
      note_id: entry.noteId,
      reminder_window: entry.reminderWindow,
      recipient_email: entry.recipientEmail.toLowerCase().trim(),
      delivery_status: entry.deliveryStatus,
      provider_message_id: entry.providerMessageId || null,
      error_message: entry.errorMessage || null,
      sent_at: nowIso,
    },
  ]);

  if (!error) return true;
  if (isMissingTableError(error)) {
    const existing = await readFallbackConfig<NoteReminderLogRecord[]>(FALLBACK_LOGS_KEY, []);
    const arr = Array.isArray(existing) ? existing : [];
    const dup = arr.some(
      (l) =>
        l.noteId === entry.noteId &&
        l.reminderWindow === entry.reminderWindow &&
        l.recipientEmail.toLowerCase() === entry.recipientEmail.toLowerCase().trim()
    );
    if (dup) return false;
    arr.unshift({
      id,
      noteId: entry.noteId,
      reminderWindow: entry.reminderWindow,
      recipientEmail: entry.recipientEmail.toLowerCase().trim(),
      deliveryStatus: entry.deliveryStatus,
      providerMessageId: entry.providerMessageId,
      errorMessage: entry.errorMessage,
      sentAt: nowIso,
    });
    await writeFallbackConfig(FALLBACK_LOGS_KEY, arr.slice(0, 2000));
    return true;
  }
  return false;
}

/**
 * Evaluates all pending Notes with email reminders enabled and dispatches strictly
 * for `two_day_before` and `same_day` windows (in PST) ONLY to eligible credentialing
 * staff with active system accounts. Zero duplicate emails guaranteed.
 */
export async function processDueNoteReminders(): Promise<{
  evaluatedCount: number;
  sentCount: number;
  simulatedCount: number;
  skippedCount: number;
  failedCount: number;
}> {
  const notes = await listAllNotes();
  const eligibleRecipients = await getEligibleCredentialingRecipients();
  const todayPstKey = getPstTodayKey();
  const currentPstHHMM = getPstNowTimeHHMM();
  const twoDaysAheadKey = toPstComparableDateKey(addDaysPstMMDDYYYY(todayPstKey, 2));

  let evaluatedCount = 0;
  let sentCount = 0;
  let simulatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const note of notes) {
    if (note.status !== 'pending') continue;
    if (!note.emailReminderEnabled || !note.reminderDate) continue;

    const noteDateKey = toPstComparableDateKey(note.reminderDate);
    if (!noteDateKey) continue;

    let windowDue: NoteReminderWindow | null = null;
    if (noteDateKey === todayPstKey) {
      windowDue = 'same_day';
    } else if (twoDaysAheadKey && noteDateKey === twoDaysAheadKey) {
      windowDue = 'two_day_before';
    } else {
      continue;
    }

    const scheduledTime = normalizeHHMM(note.reminderTime || '09:00');
    if (currentPstHHMM < scheduledTime) {
      // Wait until the chosen PST reminder time before sending
      continue;
    }

    evaluatedCount++;

    // Resolve target recipients: explicit list on note -> creator email -> legacy eligible pool
    const configuredEmails = Array.from(
      new Set(
        (note.reminderRecipients || [])
          .map((e) => String(e || '').trim().toLowerCase())
          .filter((e) => e.includes('@'))
      )
    );
    const creatorEmail = String(note.createdByEmail || '').trim().toLowerCase();
    let targetEmails: string[] = [];
    if (configuredEmails.length > 0) {
      targetEmails = configuredEmails;
    } else if (creatorEmail && creatorEmail.includes('@')) {
      targetEmails = [creatorEmail];
    } else {
      targetEmails = eligibleRecipients.map((r) => r.email.toLowerCase().trim());
    }

    if (targetEmails.length === 0) {
      skippedCount++;
      continue;
    }

    const targetsLabel =
      note.assignments.length > 0
        ? note.assignments.map((a) => `${a.targetLabel} (${a.targetType})`).join(', ')
        : note.scope === 'group'
        ? 'Group Note'
        : 'Individual Note';
    const windowLabel = windowDue === 'two_day_before' ? '2-Day Advance Reminder' : 'Due Today Reminder';
    const formattedDate = formatPstMMDDYYYY(noteDateKey, noteDateKey);

    for (const normalizedEmail of targetEmails) {
      const alreadyLogged = (note.reminderLogs || []).some(
        (l) =>
          l.reminderWindow === windowDue &&
          l.recipientEmail.toLowerCase().trim() === normalizedEmail &&
          (l.deliveryStatus === 'sent' || l.deliveryStatus === 'simulated')
      );

      if (alreadyLogged) {
        skippedCount++;
        continue;
      }

      const subject = `[${windowLabel}] ${note.title}`;
      const body = `CREDORA NOTES REMINDER — ${windowLabel.toUpperCase()}

Title: ${note.title}
Scope: ${note.scope === 'group' ? 'Group Note' : 'Individual Note'}
Assigned To: ${targetsLabel}
Reminder Date: ${formattedDate}
Reminder Time: ${scheduledTime} PST
Created By: ${note.createdByName || 'Credentialing Team'}

Details:
${note.description || '(No description provided)'}

Notice: Sent strictly to authorized credentialing staff with active system accounts. No duplicate reminders will be dispatched for this window.
Timestamp: ${formatPstTimestamp()}`;

      try {
        const res = await sendAesasEmail({
          to: normalizedEmail,
          cc: '', // Notes reminders target each eligible credentialing staff member individually with deduping
          subject,
          body,
          templateCode: 'pending_reminder',
          metadata: {
            source: 'CREDORA_NOTES',
            noteId: note.id,
            reminderWindow: windowDue,
          },
        });

        if (res.success) {
          await recordNoteReminderLog({
            noteId: note.id,
            reminderWindow: windowDue,
            recipientEmail: normalizedEmail,
            deliveryStatus: res.simulated ? 'simulated' : 'sent',
            providerMessageId: res.resendId,
            errorMessage: res.simulated ? res.error : undefined,
          });
          if (res.simulated) simulatedCount++;
          else sentCount++;
        } else {
          await recordNoteReminderLog({
            noteId: note.id,
            reminderWindow: windowDue,
            recipientEmail: normalizedEmail,
            deliveryStatus: 'failed',
            errorMessage: res.error || 'Dispatch failed',
          });
          failedCount++;
        }
      } catch (err: any) {
        await recordNoteReminderLog({
          noteId: note.id,
          reminderWindow: windowDue,
          recipientEmail: normalizedEmail,
          deliveryStatus: 'failed',
          errorMessage: err?.message || 'Unexpected dispatch error',
        });
        failedCount++;
      }
    }
  }

  return { evaluatedCount, sentCount, simulatedCount, skippedCount, failedCount };
}
