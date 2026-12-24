/**
 * CREDORA — Internal Messenger Engine (Server-Authoritative, Supabase-Persisted)
 *
 * Supports:
 *   • 1-on-1 Direct Messages & multi-member Group Conversations
 *   • Real-time WebSocket delivery (`wsHub.ts`)
 *   • Targeted per-user Push Notifications persisted to Supabase
 *   • Optional email notification dispatch via existing zero-cost `sendAesasEmail`
 *     stating: "You got a new message — log in to CREDORA."
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { sendAesasEmail } from './aesasEngine.ts';
import { normalizeEmail, sendToUsers, emitTelemetryPulse } from './wsHub.ts';

export interface MessengerMember {
  email: string;
  name: string;
  role?: string;
}

export interface MessengerConversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  participants: MessengerMember[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAt?: string;
}

export interface MessengerMessage {
  id: string;
  conversationId: string;
  senderEmail: string;
  senderName: string;
  text: string;
  timestamp: string;
  readBy: string[];
  emailNotified?: boolean;
}

export interface MessengerNotification {
  id: string;
  recipientEmail: string;
  conversationId: string;
  conversationName: string;
  conversationType: 'direct' | 'group';
  senderEmail: string;
  senderName: string;
  preview: string;
  timestamp: string;
  read: boolean;
}

const KEY_CONVERSATIONS = 'credora_messenger_conversations_v1';
const KEY_MESSAGES = 'credora_messenger_messages_v1';
const KEY_NOTIFICATIONS = 'credora_messenger_notifications_v1';

const MAX_MESSAGES = 1200;
const MAX_NOTIFICATIONS = 500;

let hydrated = false;
let conversations: MessengerConversation[] = [];
let messages: MessengerMessage[] = [];
let msgNotifications: MessengerNotification[] = [];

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

async function readConfigKey<T>(sb: SupabaseClient, key: string): Promise<T | null> {
  try {
    const { data, error } = await sb
      .from('system_config')
      .select('config_data')
      .eq('id', key)
      .maybeSingle();
    if (error || !data) return null;
    const payload = data.config_data?.items ?? data.config_data;
    if (payload === undefined || payload === null) return null;
    return payload as T;
  } catch {
    return null;
  }
}

async function writeConfigKey(sb: SupabaseClient, key: string, value: unknown): Promise<void> {
  try {
    await sb.from('system_config').upsert(
      {
        id: key,
        config_data: { items: value, updatedAt: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // Keep in-memory state safe
  }
}

export async function ensureMessengerHydrated(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  const sb = getServerSupabase();
  if (!sb) return;
  const [c, m, n] = await Promise.all([
    readConfigKey<MessengerConversation[]>(sb, KEY_CONVERSATIONS),
    readConfigKey<MessengerMessage[]>(sb, KEY_MESSAGES),
    readConfigKey<MessengerNotification[]>(sb, KEY_NOTIFICATIONS),
  ]);
  if (Array.isArray(c)) conversations = c;
  if (Array.isArray(m)) messages = m;
  if (Array.isArray(n)) msgNotifications = n;
}

async function persistConversations(): Promise<void> {
  const sb = getServerSupabase();
  if (sb) await writeConfigKey(sb, KEY_CONVERSATIONS, conversations.slice(0, 300));
}

async function persistMessages(): Promise<void> {
  const sb = getServerSupabase();
  if (sb) await writeConfigKey(sb, KEY_MESSAGES, messages.slice(-MAX_MESSAGES));
}

async function persistNotifications(): Promise<void> {
  const sb = getServerSupabase();
  if (sb) await writeConfigKey(sb, KEY_NOTIFICATIONS, msgNotifications.slice(0, MAX_NOTIFICATIONS));
}

export async function listEmployees(): Promise<MessengerMember[]> {
  const sb = getServerSupabase();
  const byEmail = new Map<string, MessengerMember>();
  if (sb) {
    try {
      const { data, error } = await sb.from('users').select('*').limit(500);
      if (!error && Array.isArray(data) && data.length > 0) {
        for (const row of data as any[]) {
          const email = normalizeEmail(row.email || row.user_email);
          if (!email || !email.includes('@')) continue;
          if (String(row.status || '').toUpperCase() === 'DISABLED') continue;
          if (!byEmail.has(email)) {
            byEmail.set(email, {
              email,
              name: String(row.name || row.full_name || email.split('@')[0]),
              role: String(row.system_role || row.role || row.access_level || 'Staff'),
            });
          }
        }
      }
    } catch {
      // ignore read failure
    }
  }
  return Array.from(byEmail.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getUserConversations(rawEmail: string): Promise<Array<MessengerConversation & { unreadCount: number }>> {
  await ensureMessengerHydrated();
  const email = normalizeEmail(rawEmail);
  return conversations
    .filter((c) => c.participants.some((p) => normalizeEmail(p.email) === email))
    .map((c) => {
      const unreadCount = messages.filter(
        (m) =>
          m.conversationId === c.id &&
          normalizeEmail(m.senderEmail) !== email &&
          !(m.readBy || []).map(normalizeEmail).includes(email)
      ).length;
      return { ...c, unreadCount };
    })
    .sort((a, b) => (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt));
}

export async function createOrGetDirectConversation(params: {
  creator: MessengerMember;
  target: MessengerMember;
}): Promise<MessengerConversation> {
  await ensureMessengerHydrated();
  const e1 = normalizeEmail(params.creator.email);
  const e2 = normalizeEmail(params.target.email);
  if (!e1 || !e2) throw new Error('Both participant emails are required.');

  const existing = conversations.find((c) => {
    if (c.type !== 'direct' || c.participants.length !== 2) return false;
    const set = new Set(c.participants.map((p) => normalizeEmail(p.email)));
    return set.has(e1) && set.has(e2);
  });
  if (existing) return existing;

  const now = new Date().toISOString();
  const conv: MessengerConversation = {
    id: `conv-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'direct',
    name: params.target.name || e2,
    participants: [
      { email: e1, name: params.creator.name || e1, role: params.creator.role },
      { email: e2, name: params.target.name || e2, role: params.target.role },
    ],
    createdBy: e1,
    createdAt: now,
    updatedAt: now,
  };
  conversations.unshift(conv);
  await persistConversations();
  sendToUsers([e1, e2], 'conversation:created', conv);
  emitTelemetryPulse('messenger_conv');
  return conv;
}

export async function createGroupConversation(params: {
  creator: MessengerMember;
  name: string;
  members: MessengerMember[];
}): Promise<MessengerConversation> {
  await ensureMessengerHydrated();
  const cleanName = String(params.name || '').trim();
  if (!cleanName) throw new Error('Group name is required.');

  const creatorEmail = normalizeEmail(params.creator.email);
  const uniqueMap = new Map<string, MessengerMember>();
  uniqueMap.set(creatorEmail, {
    email: creatorEmail,
    name: params.creator.name || creatorEmail,
    role: params.creator.role,
  });
  for (const m of params.members || []) {
    const em = normalizeEmail(m.email);
    if (!em || !em.includes('@')) continue;
    uniqueMap.set(em, { email: em, name: m.name || em, role: m.role });
  }
  if (uniqueMap.size < 2) {
    throw new Error('Select at least one colleague to create a group.');
  }

  const now = new Date().toISOString();
  const participants = Array.from(uniqueMap.values());
  const conv: MessengerConversation = {
    id: `conv-grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'group',
    name: cleanName,
    participants,
    createdBy: creatorEmail,
    createdAt: now,
    updatedAt: now,
  };
  conversations.unshift(conv);
  await persistConversations();
  sendToUsers(
    participants.map((p) => p.email),
    'conversation:created',
    conv
  );
  emitTelemetryPulse('messenger_group');
  return conv;
}

export async function addMembersToGroup(params: {
  conversationId: string;
  requesterEmail: string;
  members: MessengerMember[];
}): Promise<MessengerConversation> {
  await ensureMessengerHydrated();
  const conv = conversations.find((c) => c.id === params.conversationId);
  if (!conv) throw new Error('Conversation not found.');
  if (conv.type !== 'group') throw new Error('Members can only be added to group chats.');
  const reqEmail = normalizeEmail(params.requesterEmail);
  if (!conv.participants.some((p) => normalizeEmail(p.email) === reqEmail)) {
    throw new Error('You are not a member of this group.');
  }

  const existing = new Set(conv.participants.map((p) => normalizeEmail(p.email)));
  for (const m of params.members || []) {
    const em = normalizeEmail(m.email);
    if (em && em.includes('@') && !existing.has(em)) {
      conv.participants.push({ email: em, name: m.name || em, role: m.role });
      existing.add(em);
    }
  }
  conv.updatedAt = new Date().toISOString();
  await persistConversations();
  sendToUsers(
    conv.participants.map((p) => p.email),
    'conversation:updated',
    conv
  );
  return conv;
}

export async function getConversationMessages(conversationId: string, requesterEmail: string): Promise<MessengerMessage[]> {
  await ensureMessengerHydrated();
  const conv = conversations.find((c) => c.id === conversationId);
  if (!conv) return [];
  const email = normalizeEmail(requesterEmail);
  if (!conv.participants.some((p) => normalizeEmail(p.email) === email)) {
    throw new Error('Access denied to this conversation.');
  }
  return messages.filter((m) => m.conversationId === conversationId);
}

export async function sendMessage(params: {
  conversationId: string;
  senderEmail: string;
  senderName: string;
  text: string;
  clientMessageId?: string;
}): Promise<{ message: MessengerMessage; conversation: MessengerConversation; recipients: MessengerMember[] }> {
  await ensureMessengerHydrated();
  const text = String(params.text || '').trim();
  if (!text) throw new Error('Message cannot be empty.');
  const senderEmail = normalizeEmail(params.senderEmail);
  const conv = conversations.find((c) => c.id === params.conversationId);
  if (!conv) throw new Error('Conversation not found.');
  if (!conv.participants.some((p) => normalizeEmail(p.email) === senderEmail)) {
    throw new Error('You are not a member of this conversation.');
  }

  // Idempotency guard against duplicate sends / retries
  const msgId = params.clientMessageId?.trim() || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const dup = messages.find((m) => m.id === msgId);
  if (dup) {
    return {
      message: dup,
      conversation: conv,
      recipients: conv.participants.filter((p) => normalizeEmail(p.email) !== senderEmail),
    };
  }

  const now = new Date().toISOString();
  const message: MessengerMessage = {
    id: msgId,
    conversationId: conv.id,
    senderEmail,
    senderName: String(params.senderName || senderEmail),
    text: text.slice(0, 4000),
    timestamp: now,
    readBy: [senderEmail],
  };

  messages.push(message);
  if (messages.length > MAX_MESSAGES) messages = messages.slice(-MAX_MESSAGES);

  conv.lastMessageText = message.text.slice(0, 140);
  conv.lastMessageSender = message.senderName;
  conv.lastMessageAt = now;
  conv.updatedAt = now;

  // Create targeted push notification for EACH recipient (excluding sender)
  const recipients = conv.participants.filter((p) => normalizeEmail(p.email) !== senderEmail);
  const createdNotifs: MessengerNotification[] = [];
  for (const r of recipients) {
    const notif: MessengerNotification = {
      id: `mnotif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipientEmail: normalizeEmail(r.email),
      conversationId: conv.id,
      conversationName: conv.type === 'group' ? conv.name : message.senderName,
      conversationType: conv.type,
      senderEmail,
      senderName: message.senderName,
      preview: message.text.slice(0, 120),
      timestamp: now,
      read: false,
    };
    msgNotifications.unshift(notif);
    createdNotifs.push(notif);
    // Push real-time notification ONLY to that specific person
    sendToUsers([notif.recipientEmail], 'notification:created', notif);
  }
  if (msgNotifications.length > MAX_NOTIFICATIONS) {
    msgNotifications = msgNotifications.slice(0, MAX_NOTIFICATIONS);
  }

  await Promise.all([persistMessages(), persistConversations(), persistNotifications()]);

  // Broadcast message + conversation update strictly to participants
  const allEmails = conv.participants.map((p) => p.email);
  sendToUsers(allEmails, 'message:created', message);
  sendToUsers(allEmails, 'conversation:updated', conv);
  emitTelemetryPulse('messenger_msg');

  return { message, conversation: conv, recipients };
}

export async function markConversationRead(conversationId: string, rawEmail: string): Promise<void> {
  await ensureMessengerHydrated();
  const email = normalizeEmail(rawEmail);
  let changedMsg = false;
  for (const m of messages) {
    if (m.conversationId === conversationId && !(m.readBy || []).map(normalizeEmail).includes(email)) {
      m.readBy = [...(m.readBy || []), email];
      changedMsg = true;
    }
  }
  let changedNotif = false;
  for (const n of msgNotifications) {
    if (n.conversationId === conversationId && normalizeEmail(n.recipientEmail) === email && !n.read) {
      n.read = true;
      changedNotif = true;
    }
  }
  await Promise.all([
    changedMsg ? persistMessages() : Promise.resolve(),
    changedNotif ? persistNotifications() : Promise.resolve(),
  ]);
}

export async function getUserNotifications(rawEmail: string): Promise<MessengerNotification[]> {
  await ensureMessengerHydrated();
  const email = normalizeEmail(rawEmail);
  return msgNotifications.filter((n) => normalizeEmail(n.recipientEmail) === email).slice(0, 80);
}

export async function markNotificationsRead(rawEmail: string, notificationId?: string): Promise<void> {
  await ensureMessengerHydrated();
  const email = normalizeEmail(rawEmail);
  let changed = false;
  for (const n of msgNotifications) {
    if (normalizeEmail(n.recipientEmail) !== email) continue;
    if (!notificationId || n.id === notificationId) {
      if (!n.read) {
        n.read = true;
        changed = true;
      }
    }
  }
  if (changed) await persistNotifications();
}

export async function sendMessengerEmailNotification(params: {
  conversationId: string;
  messageId?: string;
  senderEmail: string;
  senderName: string;
  appUrl?: string;
}): Promise<{ sentCount: number; simulatedCount: number; failedCount: number; recipients: string[]; status: string }> {
  await ensureMessengerHydrated();
  const senderEmail = normalizeEmail(params.senderEmail);
  const conv = conversations.find((c) => c.id === params.conversationId);
  if (!conv) throw new Error('Conversation not found.');

  const recipients = conv.participants
    .filter((p) => normalizeEmail(p.email) !== senderEmail)
    .map((p) => normalizeEmail(p.email));

  if (recipients.length === 0) {
    return { sentCount: 0, simulatedCount: 0, failedCount: 0, recipients: [], status: 'no_recipients' };
  }

  const loginUrl =
    params.appUrl ||
    process.env.APP_URL ||
    'https://ais-pre-tchqsazn5cr5wxbvgv7mgf-568047474488.asia-southeast1.run.app';

  const groupNote = conv.type === 'group' ? ` in group "${conv.name}"` : '';
  const subject = 'You got a new message — log in to CREDORA';
  const bodyText = `You got a new message from ${params.senderName || senderEmail}${groupNote}.\n\nPlease log in to CREDORA to read and reply:\n${loginUrl}`;
  const html = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0f172a; color: #ffffff; padding: 18px 22px;">
        <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #38bdf8; font-weight: bold;">CREDORA Internal Messenger</div>
        <h2 style="margin: 6px 0 0; font-size: 18px;">You got a new message</h2>
      </div>
      <div style="padding: 22px;">
        <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.5;">
          <strong>${params.senderName || senderEmail}</strong> sent you a new message${groupNote}.
        </p>
        <p style="margin: 0 0 20px; font-size: 14px; color: #334155;">
          Log in to <strong>CREDORA</strong> to view the message and reply.
        </p>
        <a href="${loginUrl}" style="display: inline-block; background: #2B4C9D; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; padding: 10px 18px; border-radius: 8px;">
          Log in to CREDORA
        </a>
      </div>
    </div>
  `;

  let sentCount = 0;
  let simulatedCount = 0;
  let failedCount = 0;

  for (const to of recipients) {
    try {
      const res = await sendAesasEmail({
        to,
        subject,
        body: bodyText,
        templateCode: 'MESSENGER_NEW_MESSAGE',
        metadata: {
          conversationId: conv.id,
          conversationType: conv.type,
          senderEmail,
          senderName: params.senderName || senderEmail,
        },
      });
      if ((res as any)?.simulated || (res as any)?.status === 'simulated') {
        simulatedCount++;
      } else if ((res as any)?.success !== false) {
        sentCount++;
      } else {
        failedCount++;
      }
    } catch {
      failedCount++;
    }
  }

  if (params.messageId) {
    const msg = messages.find((m) => m.id === params.messageId);
    if (msg) {
      msg.emailNotified = true;
      await persistMessages();
    }
  }

  const status = failedCount > 0 && sentCount === 0 && simulatedCount === 0 ? 'failed' : sentCount > 0 ? 'sent' : 'simulated';
  return { sentCount, simulatedCount, failedCount, recipients, status };
}
