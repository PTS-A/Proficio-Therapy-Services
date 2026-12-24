/**
 * CREDORA — Developer System Observability & Major-Change Alert Engine (Server-Side)
 *
 * Zero-additional-cost engineering telemetry built strictly on existing Supabase +
 * existing Resend/AESAS engine. Eliminates fake static latencies and volatile-only logs:
 *   • Live API endpoint metrics (p50 / p95 / max latency, 4xx/5xx rates, slow-route samples)
 *   • Fingerprinted error grouping with stack traces persisted to Supabase
 *   • Login & user-action timeline persisted to Supabase (powers Activity Graphs)
 *   • Real Supabase table row counts & schema-drift detection with copyable SQL fixes
 *   • Background job run ledger (Notes reminders, AESAS cycles, schema checks, retries)
 *   • Rolling redacted server log buffer
 *   • Automatic cooldown-protected Developer Email Alerts on major system changes
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getPstNowParts, formatPstTimestamp } from './pstTime.ts';
import { sendAesasEmail } from './aesasEngine.ts';

export type DevAlertCategory =
  | 'CRITICAL_ERROR'
  | 'AUTH_SECURITY'
  | 'SCHEMA_DRIFT'
  | 'ACCESS_ROLE_CHANGE'
  | 'SYSTEM_MUTATION'
  | 'JOB_FAILURE'
  | 'MIGRATION';

export interface DevAlertConfig {
  enabled: boolean;
  recipients: string[];
  cooldownMinutes: number;
  categories: Record<DevAlertCategory, boolean>;
  updatedAt: string;
}

export interface DevSystemAlert {
  id: string;
  fingerprint: string;
  category: DevAlertCategory;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  actorEmail?: string;
  actorName?: string;
  path?: string;
  timestamp: string;
  read: boolean;
  emailStatus: 'sent' | 'simulated' | 'cooldown_skipped' | 'disabled' | 'failed';
  emailError?: string;
}

export interface ErrorGroupRecord {
  fingerprint: string;
  severity: 'CRITICAL' | 'ERROR' | 'WARNING';
  source: 'server' | 'client' | 'http';
  message: string;
  path: string;
  statusCode?: number;
  sampleStack: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
  lastUserEmail: string;
  resolved: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface LoginActivityEvent {
  id: string;
  timestamp: string;
  pstDateKey: string; // YYYY-MM-DD
  pstHour: number;    // 0-23
  eventType: 'LOGIN' | 'LOGIN_FAILED' | 'ACTION' | 'SECURITY' | 'SYSTEM';
  category: string;   // Auth, Providers, Tracker, Notes, Admin, API, Migration
  email: string;
  name: string;
  role?: string;
  action: string;
  method?: string;
  path?: string;
  statusCode?: number;
  ip?: string;
}

export interface JobRunRecord {
  id: string;
  jobName: 'notes_reminders' | 'aesas_cycle' | 'schema_verify' | 'email_retry' | 'dev_test_alert';
  triggeredBy: string;
  startedAt: string;
  durationMs: number;
  outcome: 'success' | 'warning' | 'failed';
  sentCount: number;
  simulatedCount: number;
  skippedCount: number;
  failedCount: number;
  summary: string;
}

export interface ServerLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  scope: string;
  message: string;
}

export interface EndpointMetricStat {
  key: string;
  method: string;
  path: string;
  count: number;
  errorCount: number;
  slowCount: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  lastStatus: number;
  lastSeen: string;
}

export interface TableHealthResult {
  tableName: string;
  status: 'OK' | 'MISSING_TABLE' | 'SCHEMA_DRIFT' | 'ERROR';
  rowCount: number | null;
  latencyMs: number;
  missingColumns: string[];
  errorMessage?: string;
  recommendedSql?: string;
}

const KEY_ERROR_GROUPS = 'credora_dev_error_groups_v1';
const KEY_LOGIN_ACTIVITY = 'credora_dev_login_activity_v1';
const KEY_JOB_RUNS = 'credora_dev_job_runs_v1';
const KEY_SYSTEM_ALERTS = 'credora_dev_system_alerts_v1';
const KEY_ALERT_CONFIG = 'credora_dev_alert_config_v1';
const KEY_SERVER_LOGS = 'credora_dev_server_logs_v1';

const DEFAULT_DEV_EMAIL = 'joel.reji@ageslearningsolutions.com';

const defaultAlertConfig: DevAlertConfig = {
  enabled: true,
  recipients: [DEFAULT_DEV_EMAIL],
  cooldownMinutes: 15,
  categories: {
    CRITICAL_ERROR: true,
    AUTH_SECURITY: true,
    SCHEMA_DRIFT: true,
    ACCESS_ROLE_CHANGE: true,
    SYSTEM_MUTATION: true,
    JOB_FAILURE: true,
    MIGRATION: true,
  },
  updatedAt: new Date().toISOString(),
};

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

function redactSecrets(raw: string): string {
  return String(raw || '')
    .replace(/re_[A-Za-z0-9_]{12,}/g, 're_***REDACTED***')
    .replace(/Bearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer ***REDACTED***')
    .replace(/eyJ[A-Za-z0-9._-]{20,}/g, 'jwt_***REDACTED***')
    .replace(/("?(password|secret|api_?key|token)"?\s*[:=]\s*"?)[^",\s}]+/gi, '$1***REDACTED***');
}

export function normalizeEndpointPath(rawPath: string): string {
  const clean = String(rawPath || '/').split('?')[0];
  return clean
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
    .replace(/\/(note|prov|rec|ent|pay|loc|usr|err|act|req|tkt)-[A-Za-z0-9-]+/gi, '/:$1Id')
    .replace(/\/\d{3,}/g, '/:id');
}

function percentile(sorted: number[], pct: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function classifyApiCategory(path: string): string {
  const p = path.toLowerCase();
  if (p.includes('/auth')) return 'Auth';
  if (p.includes('/notes')) return 'Notes';
  if (p.includes('/aesas') || p.includes('/automation')) return 'Email & Jobs';
  if (p.includes('/migration')) return 'Migration';
  if (p.includes('/access-requests') || p.includes('/users') || p.includes('/admin')) return 'Admin & Access';
  if (p.includes('/clinical-staff') || p.includes('/provider')) return 'Clinical Staff';
  if (p.includes('/compliance') || p.includes('/exclusion')) return 'Compliance';
  if (p.includes('/document') || p.includes('/intake')) return 'Documents';
  if (p.includes('/report') || p.includes('/sheet')) return 'Reports';
  return 'Core API';
}

// =============================================================================
// IN-MEMORY ROLLING BUFFERS (Synced to Supabase asynchronously)
// =============================================================================

let hydrated = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let dirtyErrorGroups = false;
let dirtyLoginActivity = false;
let dirtyJobRuns = false;
let dirtyAlerts = false;
let dirtyServerLogs = false;

const endpointStats = new Map<
  string,
  {
    method: string;
    path: string;
    count: number;
    errorCount: number;
    slowCount: number;
    totalMs: number;
    maxMs: number;
    samples: number[];
    lastStatus: number;
    lastSeen: string;
  }
>();

const slowSamples: Array<{
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userEmail: string;
}> = [];

let errorGroups: ErrorGroupRecord[] = [];
let loginActivities: LoginActivityEvent[] = [];
let jobRuns: JobRunRecord[] = [];
let systemAlerts: DevSystemAlert[] = [];
let alertConfig: DevAlertConfig = { ...defaultAlertConfig };
const serverLogs: ServerLogEntry[] = [];
const alertCooldowns = new Map<string, number>();

export const SERVER_STARTED_AT = new Date().toISOString();
const KEY_SYSTEM_LAUNCH = 'credora_system_launch_v1';

let systemLaunchLoaded = false;
let systemLaunchedAt: string = '';

function formatDurationConsistent(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export async function ensureSystemLaunchLoaded(): Promise<string> {
  if (systemLaunchLoaded && systemLaunchedAt) return systemLaunchedAt;
  systemLaunchLoaded = true;

  // 1. Honor explicit environment override if deployer sets CREDORA_LAUNCH_AT
  const envLaunch = (process.env.CREDORA_LAUNCH_AT || '').trim();
  if (envLaunch && !Number.isNaN(new Date(envLaunch).getTime())) {
    systemLaunchedAt = new Date(envLaunch).toISOString();
    return systemLaunchedAt;
  }

  const sb = getServerSupabase();
  if (sb) {
    // 2. Read persisted launch epoch from Supabase system_config
    try {
      const { data } = await sb
        .from('system_config')
        .select('config_data')
        .eq('id', KEY_SYSTEM_LAUNCH)
        .maybeSingle();
      const stored = data?.config_data?.launchedAt || data?.config_data?.items?.launchedAt;
      if (stored && !Number.isNaN(new Date(stored).getTime())) {
        systemLaunchedAt = new Date(stored).toISOString();
        return systemLaunchedAt;
      }
    } catch {
      // fall through to probe earliest DB record
    }

    // 3. Auto-discover earliest real timestamp across core tables (never hardcoded)
    const candidates: string[] = [];
    for (const table of ['entities', 'users', 'providers', 'activity_logs']) {
      try {
        const { data } = await sb
          .from(table)
          .select('created_at')
          .not('created_at', 'is', null)
          .order('created_at', { ascending: true })
          .limit(1);
        const ts = (data as any)?.[0]?.created_at;
        if (ts && !Number.isNaN(new Date(ts).getTime())) {
          candidates.push(new Date(ts).toISOString());
        }
      } catch {
        // table may not have created_at
      }
    }
    if (candidates.length > 0) {
      candidates.sort();
      systemLaunchedAt = candidates[0];
      try {
        await sb.from('system_config').upsert(
          {
            id: KEY_SYSTEM_LAUNCH,
            config_data: { launchedAt: systemLaunchedAt, source: 'earliest_db_record', updatedAt: new Date().toISOString() },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } catch {
        // ignore
      }
      return systemLaunchedAt;
    }
  }

  // Fallback strictly to server process boot if DB is completely unreachable/empty
  systemLaunchedAt = SERVER_STARTED_AT;
  return systemLaunchedAt;
}

export async function getSystemLaunchInfo(): Promise<{
  systemLaunchedAt: string;
  systemUptimeSeconds: number;
  systemUptimeFormatted: string;
  processStartedAt: string;
  processUptimeSeconds: number;
}> {
  const launched = await ensureSystemLaunchLoaded();
  const launchMs = new Date(launched).getTime();
  const systemUptimeSeconds = Math.max(0, Math.floor((Date.now() - launchMs) / 1000));
  return {
    systemLaunchedAt: launched,
    systemUptimeSeconds,
    systemUptimeFormatted: formatDurationConsistent(systemUptimeSeconds),
    processStartedAt: SERVER_STARTED_AT,
    processUptimeSeconds: Math.floor(process.uptime()),
  };
}

export async function updateSystemLaunchTimestamp(rawDate: string): Promise<{
  systemLaunchedAt: string;
  systemUptimeSeconds: number;
  systemUptimeFormatted: string;
}> {
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid launch date or timestamp.');
  }
  const iso = parsed.toISOString();
  systemLaunchedAt = iso;
  systemLaunchLoaded = true;
  const sb = getServerSupabase();
  if (sb) {
    await sb.from('system_config').upsert(
      {
        id: KEY_SYSTEM_LAUNCH,
        config_data: {
          launchedAt: iso,
          label: 'CREDORA Platform Launch',
          source: 'configured',
          updatedAt: new Date().toISOString(),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  }
  const systemUptimeSeconds = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
  pushServerLog('info', 'uptime', `System uptime baseline updated to ${iso}`);
  return {
    systemLaunchedAt: iso,
    systemUptimeSeconds,
    systemUptimeFormatted: formatDurationConsistent(systemUptimeSeconds),
  };
}

// Rolling per-minute data flow buckets (last 20 minutes)
const dataFlowBuckets = new Map<
  string,
  { minute: string; requests: number; errors: number; bytesIn: number; bytesOut: number; avgLatencyMs: number; _latSum: number }
>();

export function recordDataFlowSample(params: {
  bytesIn: number;
  bytesOut: number;
  durationMs: number;
  isError: boolean;
}): void {
  const now = new Date();
  const key = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}T${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  const label = `${String(now.toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit' }))}`;
  const existing = dataFlowBuckets.get(key) || {
    minute: label,
    requests: 0,
    errors: 0,
    bytesIn: 0,
    bytesOut: 0,
    avgLatencyMs: 0,
    _latSum: 0,
  };
  existing.requests += 1;
  if (params.isError) existing.errors += 1;
  existing.bytesIn += Math.max(0, Math.round(params.bytesIn || 0));
  existing.bytesOut += Math.max(0, Math.round(params.bytesOut || 0));
  existing._latSum += Math.max(0, Math.round(params.durationMs || 0));
  existing.avgLatencyMs = Math.round(existing._latSum / existing.requests);
  dataFlowBuckets.set(key, existing);

  if (dataFlowBuckets.size > 24) {
    const keys = Array.from(dataFlowBuckets.keys()).sort();
    while (keys.length > 20) {
      const oldest = keys.shift();
      if (oldest) dataFlowBuckets.delete(oldest);
    }
  }
}

export function getDataFlowMetrics(): {
  startedAt: string;
  totalBytesIn: number;
  totalBytesOut: number;
  requestsPerMinute: number;
  timeline: Array<{ minute: string; requests: number; errors: number; kbIn: number; kbOut: number; avgLatencyMs: number }>;
} {
  const keys = Array.from(dataFlowBuckets.keys()).sort();
  let totalBytesIn = 0;
  let totalBytesOut = 0;
  const timeline = keys.map((k) => {
    const b = dataFlowBuckets.get(k)!;
    totalBytesIn += b.bytesIn;
    totalBytesOut += b.bytesOut;
    return {
      minute: b.minute,
      requests: b.requests,
      errors: b.errors,
      kbIn: Math.round((b.bytesIn / 1024) * 10) / 10,
      kbOut: Math.round((b.bytesOut / 1024) * 10) / 10,
      avgLatencyMs: b.avgLatencyMs,
    };
  });
  const recent = timeline.slice(-3);
  const requestsPerMinute =
    recent.length > 0 ? Math.round(recent.reduce((sum, r) => sum + r.requests, 0) / recent.length) : 0;
  return {
    startedAt: SERVER_STARTED_AT,
    totalBytesIn,
    totalBytesOut,
    requestsPerMinute,
    timeline,
  };
}

async function readConfig<T>(key: string, fallback: T): Promise<T> {
  const sb = getServerSupabase();
  if (!sb) return fallback;
  try {
    const { data } = await sb
      .from('system_config')
      .select('config_data')
      .eq('id', key)
      .maybeSingle();
    const payload = data?.config_data?.items ?? data?.config_data;
    if (payload === undefined || payload === null) return fallback;
    return payload as T;
  } catch {
    return fallback;
  }
}

async function writeConfig(key: string, items: any): Promise<void> {
  const sb = getServerSupabase();
  if (!sb) return;
  try {
    await sb.from('system_config').upsert(
      {
        id: key,
        config_data: { items, updatedAt: new Date().toISOString() },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // Never crash request handling on telemetry persistence
  }
}

export async function ensureObservabilityHydrated(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const [eg, la, jr, sa, cfg, sl] = await Promise.all([
      readConfig<ErrorGroupRecord[]>(KEY_ERROR_GROUPS, []),
      readConfig<LoginActivityEvent[]>(KEY_LOGIN_ACTIVITY, []),
      readConfig<JobRunRecord[]>(KEY_JOB_RUNS, []),
      readConfig<DevSystemAlert[]>(KEY_SYSTEM_ALERTS, []),
      readConfig<Partial<DevAlertConfig> | null>(KEY_ALERT_CONFIG, null),
      readConfig<ServerLogEntry[]>(KEY_SERVER_LOGS, []),
    ]);
    if (Array.isArray(eg) && eg.length > 0) errorGroups = eg.slice(0, 150);
    if (Array.isArray(la) && la.length > 0) loginActivities = la.slice(0, 400);
    if (Array.isArray(jr) && jr.length > 0) jobRuns = jr.slice(0, 150);
    if (Array.isArray(sa) && sa.length > 0) systemAlerts = sa.slice(0, 200);
    if (Array.isArray(sl) && sl.length > 0) {
      // Merge any logs pushed before hydration finished, deduplicating by id and keeping newest first
      const seen = new Set<string>();
      const merged: ServerLogEntry[] = [];
      for (const item of [...serverLogs, ...sl]) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
      }
      merged.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      serverLogs.splice(0, serverLogs.length, ...merged.slice(0, 300));
    }
    if (cfg && typeof cfg === 'object') {
      alertConfig = {
        enabled: cfg.enabled !== undefined ? Boolean(cfg.enabled) : true,
        recipients:
          Array.isArray(cfg.recipients) && cfg.recipients.length > 0
            ? Array.from(new Set(cfg.recipients.map((e) => String(e).trim().toLowerCase()).filter((e) => e.includes('@'))))
            : [DEFAULT_DEV_EMAIL],
        cooldownMinutes: Number(cfg.cooldownMinutes) >= 1 ? Math.min(240, Number(cfg.cooldownMinutes)) : 15,
        categories: {
          ...defaultAlertConfig.categories,
          ...(cfg.categories || {}),
        },
        updatedAt: String(cfg.updatedAt || new Date().toISOString()),
      };
    }
  } catch {
    // Continue gracefully
  }
}

function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    const ops: Promise<void>[] = [];
    if (dirtyErrorGroups) {
      dirtyErrorGroups = false;
      ops.push(writeConfig(KEY_ERROR_GROUPS, errorGroups.slice(0, 150)));
    }
    if (dirtyLoginActivity) {
      dirtyLoginActivity = false;
      ops.push(writeConfig(KEY_LOGIN_ACTIVITY, loginActivities.slice(0, 400)));
    }
    if (dirtyJobRuns) {
      dirtyJobRuns = false;
      ops.push(writeConfig(KEY_JOB_RUNS, jobRuns.slice(0, 150)));
    }
    if (dirtyAlerts) {
      dirtyAlerts = false;
      ops.push(writeConfig(KEY_SYSTEM_ALERTS, systemAlerts.slice(0, 200)));
    }
    if (dirtyServerLogs) {
      dirtyServerLogs = false;
      ops.push(writeConfig(KEY_SERVER_LOGS, serverLogs.slice(0, 250)));
    }
    await Promise.allSettled(ops);
  }, 2500);
}

// =============================================================================
// RECORDERS
// =============================================================================

export function pushServerLog(level: 'info' | 'warn' | 'error', scope: string, message: string): void {
  const safeMsg = redactSecrets(message).slice(0, 800);
  serverLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    level,
    scope,
    message: safeMsg,
  });
  if (serverLogs.length > 300) serverLogs.pop();
  dirtyServerLogs = true;
  scheduleFlush();
}

export function recordEndpointMetric(params: {
  method: string;
  rawPath: string;
  statusCode: number;
  durationMs: number;
  userEmail?: string;
}): void {
  if (params.rawPath.includes('/heartbeat') || params.rawPath.includes('/dev/telemetry')) return;
  const path = normalizeEndpointPath(params.rawPath);
  const key = `${params.method.toUpperCase()} ${path}`;
  const nowIso = new Date().toISOString();
  const isError = params.statusCode >= 400;
  const isSlow = params.durationMs >= 500;

  let stat = endpointStats.get(key);
  if (!stat) {
    stat = {
      method: params.method.toUpperCase(),
      path,
      count: 0,
      errorCount: 0,
      slowCount: 0,
      totalMs: 0,
      maxMs: 0,
      samples: [],
      lastStatus: params.statusCode,
      lastSeen: nowIso,
    };
    endpointStats.set(key, stat);
  }
  stat.count++;
  if (isError) stat.errorCount++;
  if (isSlow) stat.slowCount++;
  stat.totalMs += params.durationMs;
  if (params.durationMs > stat.maxMs) stat.maxMs = params.durationMs;
  stat.samples.push(params.durationMs);
  if (stat.samples.length > 100) stat.samples.shift();
  stat.lastStatus = params.statusCode;
  stat.lastSeen = nowIso;

  if (isSlow || isError) {
    slowSamples.unshift({
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      method: params.method.toUpperCase(),
      path,
      statusCode: params.statusCode,
      durationMs: Math.round(params.durationMs),
      userEmail: params.userEmail || 'Anonymous',
    });
    if (slowSamples.length > 150) slowSamples.pop();
  }
}

export function recordErrorGroup(params: {
  severity: 'CRITICAL' | 'ERROR' | 'WARNING';
  source: 'server' | 'client' | 'http';
  message: string;
  path?: string;
  statusCode?: number;
  stack?: string;
  userEmail?: string;
}): ErrorGroupRecord {
  const normPath = normalizeEndpointPath(params.path || '/unknown');
  const cleanMsg = redactSecrets(params.message || 'Unknown error').slice(0, 300);
  const stackHead = redactSecrets(params.stack || '').split('\n').slice(0, 2).join('|');
  const fingerprint = `${params.source}:${normPath}:${cleanMsg.slice(0, 80)}:${stackHead.slice(0, 60)}`;
  const nowIso = new Date().toISOString();

  const existing = errorGroups.find((g) => g.fingerprint === fingerprint);
  if (existing) {
    existing.count++;
    existing.lastSeen = nowIso;
    existing.resolved = false;
    existing.lastUserEmail = params.userEmail || existing.lastUserEmail;
    if (params.stack && !existing.sampleStack) existing.sampleStack = redactSecrets(params.stack).slice(0, 2500);
    dirtyErrorGroups = true;
    scheduleFlush();
    return existing;
  }

  const group: ErrorGroupRecord = {
    fingerprint,
    severity: params.severity,
    source: params.source,
    message: cleanMsg,
    path: normPath,
    statusCode: params.statusCode,
    sampleStack: redactSecrets(params.stack || '').slice(0, 2500),
    count: 1,
    firstSeen: nowIso,
    lastSeen: nowIso,
    lastUserEmail: params.userEmail || 'System',
    resolved: false,
  };
  errorGroups.unshift(group);
  if (errorGroups.length > 150) errorGroups.pop();
  dirtyErrorGroups = true;
  scheduleFlush();

  pushServerLog(
    params.severity === 'WARNING' ? 'warn' : 'error',
    params.source,
    `${cleanMsg} (${normPath})`
  );

  // Trigger developer alert email for CRITICAL errors
  if (params.severity === 'CRITICAL') {
    void emitMajorSystemAlert({
      category: 'CRITICAL_ERROR',
      severity: 'critical',
      title: `Critical Error on ${normPath}`,
      message: `${cleanMsg} (Triggered by: ${params.userEmail || 'System'})`,
      actorEmail: params.userEmail,
      path: normPath,
      fingerprint: `crit:${fingerprint}`,
    });
  }

  return group;
}

export function recordLoginOrActionEvent(params: {
  eventType: LoginActivityEvent['eventType'];
  email: string;
  name?: string;
  role?: string;
  action: string;
  method?: string;
  path?: string;
  statusCode?: number;
  ip?: string;
}): void {
  const now = new Date();
  const pst = getPstNowParts(now);
  const dateKey = `${pst.year}-${String(pst.month).padStart(2, '0')}-${String(pst.day).padStart(2, '0')}`;
  const path = params.path ? normalizeEndpointPath(params.path) : undefined;
  const category = path ? classifyApiCategory(path) : params.eventType.startsWith('LOGIN') ? 'Auth' : 'System';

  loginActivities.unshift({
    id: `la-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now.toISOString(),
    pstDateKey: dateKey,
    pstHour: pst.hour,
    eventType: params.eventType,
    category,
    email: String(params.email || 'System').trim().toLowerCase(),
    name: String(params.name || params.email || 'User').trim(),
    role: params.role,
    action: redactSecrets(params.action).slice(0, 200),
    method: params.method,
    path,
    statusCode: params.statusCode,
    ip: params.ip,
  });
  if (loginActivities.length > 400) loginActivities.pop();
  if (
    params.eventType === 'LOGIN' ||
    params.eventType === 'LOGIN_FAILED' ||
    params.eventType === 'SECURITY' ||
    params.eventType === 'SYSTEM'
  ) {
    pushServerLog(
      params.eventType === 'LOGIN_FAILED' ? 'warn' : 'info',
      category.toLowerCase(),
      `${params.name || params.email}: ${params.action}`
    );
  }
  dirtyLoginActivity = true;
  scheduleFlush();
}

export function recordJobRun(entry: Omit<JobRunRecord, 'id'>): JobRunRecord {
  const rec: JobRunRecord = {
    ...entry,
    id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
  jobRuns.unshift(rec);
  if (jobRuns.length > 150) jobRuns.pop();
  dirtyJobRuns = true;
  scheduleFlush();
  pushServerLog(
    rec.outcome === 'failed' ? 'error' : rec.outcome === 'warning' ? 'warn' : 'info',
    `job:${rec.jobName}`,
    rec.summary
  );

  if (rec.outcome === 'failed' || rec.failedCount > 0) {
    void emitMajorSystemAlert({
      category: 'JOB_FAILURE',
      severity: rec.outcome === 'failed' ? 'critical' : 'warning',
      title: `Job Issue: ${rec.jobName}`,
      message: `${rec.summary} (Failed: ${rec.failedCount}, Triggered by: ${rec.triggeredBy})`,
      actorName: rec.triggeredBy,
      fingerprint: `jobfail:${rec.jobName}`,
    });
  }
  return rec;
}

// =============================================================================
// MAJOR SYSTEM CHANGE ALERTS & DEVELOPER EMAIL DISPATCH (15-min Cooldown)
// =============================================================================

export async function emitMajorSystemAlert(params: {
  category: DevAlertCategory;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  actorEmail?: string;
  actorName?: string;
  path?: string;
  fingerprint?: string;
  forceEmail?: boolean;
}): Promise<DevSystemAlert> {
  await ensureObservabilityHydrated();
  const nowIso = new Date().toISOString();
  const fingerprint = params.fingerprint || `${params.category}:${params.title.slice(0, 60)}`;
  const alert: DevSystemAlert = {
    id: `dalert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fingerprint,
    category: params.category,
    severity: params.severity,
    title: redactSecrets(params.title).slice(0, 140),
    message: redactSecrets(params.message).slice(0, 600),
    actorEmail: params.actorEmail,
    actorName: params.actorName,
    path: params.path,
    timestamp: nowIso,
    read: false,
    emailStatus: 'disabled',
  };

  systemAlerts.unshift(alert);
  if (systemAlerts.length > 200) systemAlerts.pop();
  dirtyAlerts = true;
  scheduleFlush();

  pushServerLog(
    params.severity === 'critical' ? 'error' : params.severity === 'warning' ? 'warn' : 'info',
    `alert:${params.category}`,
    `${alert.title} — ${alert.message}`
  );

  // Send developer email notification if enabled for this category (cooldown-protected)
  const categoryEnabled = alertConfig.categories[params.category] !== false;
  const shouldSendEmail =
    params.forceEmail || (alertConfig.enabled && categoryEnabled && alertConfig.recipients.length > 0);

  if (!shouldSendEmail) {
    alert.emailStatus = 'disabled';
    return alert;
  }

  const lastSentMs = alertCooldowns.get(fingerprint) || 0;
  const cooldownMs = Math.max(1, alertConfig.cooldownMinutes) * 60 * 1000;
  if (!params.forceEmail && Date.now() - lastSentMs < cooldownMs) {
    alert.emailStatus = 'cooldown_skipped';
    return alert;
  }

  alertCooldowns.set(fingerprint, Date.now());
  const toList = alertConfig.recipients.join(', ');
  const subject = `[CREDORA ${params.severity.toUpperCase()}] ${alert.title}`;
  const body = `CREDORA DEVELOPER SYSTEM ALERT

Category: ${params.category}
Severity: ${params.severity.toUpperCase()}
Event: ${alert.title}
Details: ${alert.message}
Actor: ${params.actorName || params.actorEmail || 'System'}
Route: ${params.path || 'N/A'}
Timestamp: ${formatPstTimestamp()}

Open Developer Center -> Observability -> System Alerts to inspect full diagnostics.`;

  try {
    const res = await sendAesasEmail({
      to: toList,
      cc: '',
      subject,
      body,
      templateCode: 'system_alert',
      metadata: { source: 'CREDORA_DEV_ALERT', category: params.category, alertId: alert.id },
    });
    if (res.success) {
      alert.emailStatus = res.simulated ? 'simulated' : 'sent';
      if (res.simulated) alert.emailError = res.error;
    } else {
      alert.emailStatus = 'failed';
      alert.emailError = res.error || 'Dispatch failed';
    }
  } catch (err: any) {
    alert.emailStatus = 'failed';
    alert.emailError = err?.message || 'Email dispatch error';
  }

  dirtyAlerts = true;
  scheduleFlush();
  return alert;
}

// =============================================================================
// REAL SUPABASE TABLE HEALTH & SCHEMA-DRIFT PROBE
// =============================================================================

const CORE_TABLES: Array<{
  name: string;
  requiredColumns?: string[];
  recommendedSql?: Record<string, string>;
}> = [
  { name: 'providers' },
  { name: 'credentialing_records' },
  { name: 'entities' },
  { name: 'payers' },
  { name: 'locations' },
  { name: 'users' },
  { name: 'audit_logs' },
  {
    name: 'notes',
    requiredColumns: ['reminder_time', 'reminder_recipients'],
    recommendedSql: {
      reminder_time: "ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS reminder_time TEXT DEFAULT '09:00';",
      reminder_recipients:
        "ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS reminder_recipients TEXT[] DEFAULT '{}'::text[];",
    },
  },
  { name: 'note_assignments' },
  { name: 'note_reminder_logs' },
  { name: 'saved_analytics_reports' },
];

export async function runSupabaseSchemaProbe(): Promise<{
  tables: TableHealthResult[];
  healthyCount: number;
  driftCount: number;
  missingCount: number;
  overallStatus: 'HEALTHY' | 'DRIFT' | 'DEGRADED';
  checkedAt: string;
}> {
  const sb = getServerSupabase();
  const checkedAt = new Date().toISOString();
  if (!sb) {
    return {
      tables: [],
      healthyCount: 0,
      driftCount: 0,
      missingCount: 0,
      overallStatus: 'DEGRADED',
      checkedAt,
    };
  }

  const tables: TableHealthResult[] = await Promise.all(
    CORE_TABLES.map(async (spec) => {
      const t0 = Date.now();
      try {
        const { count, error } = await sb
          .from(spec.name)
          .select('*', { count: 'exact', head: true });
        const latencyMs = Date.now() - t0;

        if (error) {
          const msg = String(error.message || '');
          const code = String(error.code || '');
          if (code === '42P01' || code === 'PGRST205' || msg.toLowerCase().includes('does not exist') || msg.toLowerCase().includes('could not find the table')) {
            return {
              tableName: spec.name,
              status: 'MISSING_TABLE' as const,
              rowCount: null,
              latencyMs,
              missingColumns: [],
              errorMessage: msg,
              recommendedSql: `Run supabase/migrations/20261223000000_credora_enhancements.sql in Supabase SQL Editor.`,
            };
          }
          return {
            tableName: spec.name,
            status: 'ERROR' as const,
            rowCount: null,
            latencyMs,
            missingColumns: [],
            errorMessage: msg,
          };
        }

        const missingColumns: string[] = [];
        const sqlFixes: string[] = [];
        if (spec.requiredColumns && spec.requiredColumns.length > 0) {
          for (const col of spec.requiredColumns) {
            const colRes = await sb.from(spec.name).select(col).limit(1);
            if (colRes.error) {
              const em = String(colRes.error.message || '').toLowerCase();
              const ec = String(colRes.error.code || '');
              if (ec === '42703' || ec === 'PGRST204' || em.includes(col.toLowerCase())) {
                missingColumns.push(col);
                if (spec.recommendedSql?.[col]) sqlFixes.push(spec.recommendedSql[col]);
              }
            }
          }
        }

        if (missingColumns.length > 0) {
          return {
            tableName: spec.name,
            status: 'SCHEMA_DRIFT' as const,
            rowCount: typeof count === 'number' ? count : null,
            latencyMs,
            missingColumns,
            errorMessage: `Missing column(s): ${missingColumns.join(', ')}`,
            recommendedSql: sqlFixes.join('\n'),
          };
        }

        return {
          tableName: spec.name,
          status: 'OK' as const,
          rowCount: typeof count === 'number' ? count : 0,
          latencyMs,
          missingColumns: [],
        };
      } catch (err: any) {
        return {
          tableName: spec.name,
          status: 'ERROR' as const,
          rowCount: null,
          latencyMs: Date.now() - t0,
          missingColumns: [],
          errorMessage: err?.message || 'Probe failed',
        };
      }
    })
  );

  const healthyCount = tables.filter((t) => t.status === 'OK').length;
  const driftCount = tables.filter((t) => t.status === 'SCHEMA_DRIFT').length;
  const missingCount = tables.filter((t) => t.status === 'MISSING_TABLE' || t.status === 'ERROR').length;
  const overallStatus = missingCount > 0 ? 'DEGRADED' : driftCount > 0 ? 'DRIFT' : 'HEALTHY';

  return { tables, healthyCount, driftCount, missingCount, overallStatus, checkedAt };
}

// =============================================================================
// GETTERS & ACTIONS FOR API ROUTES
// =============================================================================

export async function getEndpointMetrics(): Promise<{
  endpoints: EndpointMetricStat[];
  slowSamples: typeof slowSamples;
}> {
  await ensureObservabilityHydrated();
  const endpoints: EndpointMetricStat[] = Array.from(endpointStats.values()).map((s) => {
    const sorted = [...s.samples].sort((a, b) => a - b);
    return {
      key: `${s.method} ${s.path}`,
      method: s.method,
      path: s.path,
      count: s.count,
      errorCount: s.errorCount,
      slowCount: s.slowCount,
      avgMs: s.count > 0 ? Math.round(s.totalMs / s.count) : 0,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      maxMs: Math.round(s.maxMs),
      lastStatus: s.lastStatus,
      lastSeen: s.lastSeen,
    };
  });
  endpoints.sort((a, b) => b.p95Ms - a.p95Ms || b.errorCount - a.errorCount);
  return { endpoints, slowSamples: slowSamples.slice(0, 80) };
}

export async function getErrorGroups(): Promise<ErrorGroupRecord[]> {
  await ensureObservabilityHydrated();
  return errorGroups;
}

export async function resolveErrorGroup(fingerprint: string, resolved: boolean, actor?: string): Promise<boolean> {
  await ensureObservabilityHydrated();
  const found = errorGroups.find((g) => g.fingerprint === fingerprint);
  if (!found) return false;
  found.resolved = resolved;
  found.resolvedAt = resolved ? new Date().toISOString() : undefined;
  found.resolvedBy = resolved ? actor || 'Developer' : undefined;
  dirtyErrorGroups = true;
  scheduleFlush();
  return true;
}

export async function clearResolvedErrorGroups(): Promise<number> {
  await ensureObservabilityHydrated();
  errorGroups = errorGroups.filter((g) => !g.resolved);
  dirtyErrorGroups = true;
  scheduleFlush();
  return errorGroups.length;
}

export async function getLoginActivityAnalytics(): Promise<{
  events: LoginActivityEvent[];
  loginsByHour: Array<{ hour: string; logins: number; actions: number; failed: number }>;
  actionsByUser: Array<{ name: string; email: string; logins: number; actions: number; failed: number; lastSeen: string }>;
  loginHistory: Array<{ name: string; email: string; firstSeen: string; lastLogin: string; lastSeen: string; totalLogins: number; totalActions: number; failedLogins: number; lastAction: string; lastIp: string }>;
  actionsByCategory: Array<{ category: string; count: number }>;
  dailyTrend: Array<{ date: string; logins: number; actions: number; failed: number }>;
}> {
  await ensureObservabilityHydrated();
  const hourBuckets = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    logins: 0,
    actions: 0,
    failed: 0,
  }));
  const userMap = new Map<
    string,
    { name: string; email: string; logins: number; actions: number; failed: number; lastSeen: string }
  >();
  const historyMap = new Map<
    string,
    { name: string; email: string; firstSeen: string; lastLogin: string; lastSeen: string; totalLogins: number; totalActions: number; failedLogins: number; lastAction: string; lastIp: string }
  >();
  const catMap = new Map<string, number>();
  const dayMap = new Map<string, { date: string; logins: number; actions: number; failed: number }>();

  for (const ev of loginActivities) {
    const hb = hourBuckets[ev.pstHour];
    if (hb) {
      if (ev.eventType === 'LOGIN') hb.logins++;
      else if (ev.eventType === 'LOGIN_FAILED') hb.failed++;
      else hb.actions++;
    }

    const dayEntry = dayMap.get(ev.pstDateKey) || {
      date: ev.pstDateKey,
      logins: 0,
      actions: 0,
      failed: 0,
    };
    if (ev.eventType === 'LOGIN') dayEntry.logins++;
    else if (ev.eventType === 'LOGIN_FAILED') dayEntry.failed++;
    else dayEntry.actions++;
    dayMap.set(ev.pstDateKey, dayEntry);

    const uk = ev.email || 'system';
    const uEntry = userMap.get(uk) || {
      name: ev.name || uk,
      email: uk,
      logins: 0,
      actions: 0,
      failed: 0,
      lastSeen: ev.timestamp,
    };
    if (ev.eventType === 'LOGIN') uEntry.logins++;
    else if (ev.eventType === 'LOGIN_FAILED') uEntry.failed++;
    else uEntry.actions++;
    if (ev.timestamp > uEntry.lastSeen) uEntry.lastSeen = ev.timestamp;
    userMap.set(uk, uEntry);

    if (uk !== 'system' && uk !== 'System') {
      const hEntry = historyMap.get(uk) || {
        name: ev.name || uk,
        email: uk,
        firstSeen: ev.timestamp,
        lastLogin: ev.eventType === 'LOGIN' ? ev.timestamp : '',
        lastSeen: ev.timestamp,
        totalLogins: 0,
        totalActions: 0,
        failedLogins: 0,
        lastAction: ev.action,
        lastIp: ev.ip || '',
      };
      if (ev.eventType === 'LOGIN') {
        hEntry.totalLogins++;
        if (!hEntry.lastLogin || ev.timestamp > hEntry.lastLogin) hEntry.lastLogin = ev.timestamp;
      } else if (ev.eventType === 'LOGIN_FAILED') {
        hEntry.failedLogins++;
      } else {
        hEntry.totalActions++;
      }
      if (ev.timestamp < hEntry.firstSeen) hEntry.firstSeen = ev.timestamp;
      if (ev.timestamp >= hEntry.lastSeen) {
        hEntry.lastSeen = ev.timestamp;
        hEntry.lastAction = ev.action;
        if (ev.ip) hEntry.lastIp = ev.ip;
      }
      historyMap.set(uk, hEntry);
    }

    catMap.set(ev.category, (catMap.get(ev.category) || 0) + 1);
  }

  return {
    events: loginActivities.slice(0, 250),
    loginsByHour: hourBuckets,
    actionsByUser: Array.from(userMap.values())
      .sort((a, b) => b.logins + b.actions - (a.logins + a.actions))
      .slice(0, 15),
    loginHistory: Array.from(historyMap.values()).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)),
    actionsByCategory: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14),
  };
}

export async function getJobRuns(): Promise<JobRunRecord[]> {
  await ensureObservabilityHydrated();
  return jobRuns.slice(0, 100);
}

export async function getServerLogs(): Promise<ServerLogEntry[]> {
  await ensureObservabilityHydrated();
  return serverLogs.slice(0, 250);
}

export async function getSystemAlerts(): Promise<{
  alerts: DevSystemAlert[];
  unreadCount: number;
  config: DevAlertConfig;
}> {
  await ensureObservabilityHydrated();
  return {
    alerts: systemAlerts.slice(0, 120),
    unreadCount: systemAlerts.filter((a) => !a.read).length,
    config: alertConfig,
  };
}

export async function markSystemAlertsRead(alertId?: string): Promise<void> {
  await ensureObservabilityHydrated();
  for (const a of systemAlerts) {
    if (!alertId || a.id === alertId) a.read = true;
  }
  dirtyAlerts = true;
  scheduleFlush();
}

export async function updateAlertConfig(patch: Partial<DevAlertConfig>): Promise<DevAlertConfig> {
  await ensureObservabilityHydrated();
  const nextRecipients = Array.isArray(patch.recipients)
    ? Array.from(
        new Set(patch.recipients.map((e) => String(e || '').trim().toLowerCase()).filter((e) => e.includes('@')))
      )
    : alertConfig.recipients;
  alertConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : alertConfig.enabled,
    recipients: nextRecipients.length > 0 ? nextRecipients : [DEFAULT_DEV_EMAIL],
    cooldownMinutes:
      patch.cooldownMinutes !== undefined
        ? Math.max(1, Math.min(240, Number(patch.cooldownMinutes) || 15))
        : alertConfig.cooldownMinutes,
    categories: {
      ...alertConfig.categories,
      ...(patch.categories || {}),
    },
    updatedAt: new Date().toISOString(),
  };
  await writeConfig(KEY_ALERT_CONFIG, alertConfig);
  return alertConfig;
}

export function flushVolatileBuffers(): { clearedEndpoints: number; clearedLogs: number; clearedSlow: number } {
  const clearedEndpoints = endpointStats.size;
  const clearedLogs = 0; // Persisted Supabase system logs are preserved for consistency
  const clearedSlow = slowSamples.length;
  endpointStats.clear();
  slowSamples.length = 0;
  alertCooldowns.clear();
  pushServerLog('info', 'diagnostics', 'Volatile endpoint timing buffers flushed (persisted system log preserved).');
  return { clearedEndpoints, clearedLogs, clearedSlow };
}

export function getEnvReadinessFlags(): Array<{ key: string; label: string; configured: boolean; impact: string }> {
  return [
    {
      key: 'SUPABASE_URL',
      label: 'Supabase Database URL',
      configured: Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
      impact: 'Core persistence for all tables',
    },
    {
      key: 'SUPABASE_KEY',
      label: 'Supabase API Key',
      configured: Boolean(
        process.env.SUPABASE_SECRET_KEY ||
          process.env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.SUPABASE_ANON_KEY ||
          process.env.VITE_SUPABASE_ANON_KEY
      ),
      impact: 'Read/write database access',
    },
    {
      key: 'RESEND_API_KEY',
      label: 'Resend Email Key',
      configured: Boolean((process.env.RESEND_API_KEY || '').startsWith('re_')),
      impact: 'Live email reminders & developer alerts',
    },
    {
      key: 'GOOGLE_CLIENT_ID',
      label: 'Google SSO OAuth',
      configured: Boolean(process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID),
      impact: 'Corporate Google sign-in',
    },
    {
      key: 'APP_URL',
      label: 'Canonical App URL',
      configured: Boolean(process.env.APP_URL),
      impact: 'OAuth redirect URI & email links',
    },
  ];
}
