import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Database,
  Mail,
  Play,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Cell,
} from 'recharts';
import { useCredentialing } from '../../context/CredentialingContext';
import {
  telemetry,
  OnlineUserSession,
  SystemHealthData,
} from '../../services/telemetryService';
import { formatDateTimeMMDDYYYY } from '../../utils/dateFormat';
import { realtimeClient } from '../../services/realtimeClient';

type ObsTab =
  | 'overview'
  | 'logins'
  | 'api'
  | 'schema'
  | 'jobs'
  | 'errors'
  | 'alerts';

interface EndpointStat {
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

interface SlowSample {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userEmail: string;
}

interface TableHealth {
  tableName: string;
  status: 'OK' | 'MISSING_TABLE' | 'SCHEMA_DRIFT' | 'ERROR';
  rowCount: number | null;
  latencyMs: number;
  missingColumns: string[];
  errorMessage?: string;
  recommendedSql?: string;
}

interface ErrorGroup {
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
  resolvedBy?: string;
}

interface LoginEvent {
  id: string;
  timestamp: string;
  pstDateKey: string;
  pstHour: number;
  eventType: 'LOGIN' | 'LOGIN_FAILED' | 'ACTION' | 'SECURITY' | 'SYSTEM';
  category: string;
  email: string;
  name: string;
  action: string;
  method?: string;
  path?: string;
  statusCode?: number;
  ip?: string;
}

interface LoginHistoryRow {
  name: string;
  email: string;
  firstSeen: string;
  lastLogin: string;
  lastSeen: string;
  totalLogins: number;
  totalActions: number;
  failedLogins: number;
  lastAction: string;
  lastIp: string;
}

interface DataFlowPoint {
  minute: string;
  requests: number;
  errors: number;
  kbIn: number;
  kbOut: number;
  avgLatencyMs: number;
}

interface DataFlowSnapshot {
  startedAt: string;
  systemLaunchedAt?: string;
  systemUptimeSeconds?: number;
  systemUptimeFormatted?: string;
  totalBytesIn: number;
  totalBytesOut: number;
  requestsPerMinute: number;
  timeline: DataFlowPoint[];
  wsConnections?: number;
}

interface LoginAnalytics {
  events: LoginEvent[];
  loginsByHour: Array<{ hour: string; logins: number; actions: number; failed: number }>;
  actionsByUser: Array<{ name: string; email: string; logins: number; actions: number; failed: number; lastSeen: string }>;
  loginHistory: LoginHistoryRow[];
  actionsByCategory: Array<{ category: string; count: number }>;
  dailyTrend: Array<{ date: string; logins: number; actions: number; failed: number }>;
}

interface JobRun {
  id: string;
  jobName: string;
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

interface ServerLog {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  scope: string;
  message: string;
}

interface DevAlert {
  id: string;
  category: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  actorEmail?: string;
  actorName?: string;
  path?: string;
  timestamp: string;
  read: boolean;
  emailStatus: string;
  emailError?: string;
}

interface DevAlertConfig {
  enabled: boolean;
  recipients: string[];
  cooldownMinutes: number;
  categories: Record<string, boolean>;
  updatedAt: string;
}

interface EnvFlag {
  key: string;
  label: string;
  configured: boolean;
  impact: string;
}

interface ConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  run: () => Promise<void>;
}

interface DeveloperSystemDashboardProps {
  initialTab?: ObsTab;
}

const ALERT_CATEGORY_LABELS: Record<string, string> = {
  CRITICAL_ERROR: 'Critical Errors (5xx / Crashes)',
  AUTH_SECURITY: 'Failed Sign-Ins & Auth Alerts',
  SCHEMA_DRIFT: 'Supabase Table / Column Drift',
  ACCESS_ROLE_CHANGE: 'Access Approvals & Role Changes',
  SYSTEM_MUTATION: 'Major System Mutations',
  JOB_FAILURE: 'Reminder & Scheduler Job Failures',
  MIGRATION: 'Database Migrations Applied',
};

const CAT_COLORS = ['#2B4C9D', '#0EA5E9', '#0D9488', '#6366F1', '#D97706', '#DC2626', '#7C3AED'];

export const DeveloperSystemDashboard: React.FC<DeveloperSystemDashboardProps> = ({
  initialTab = 'overview',
}) => {
  const { currentAccount, addToast } = useCredentialing();
  const actorName = currentAccount?.name || currentAccount?.email || 'Developer';

  const [activeTab, setActiveTab] = useState<ObsTab>(initialTab);
  const [wsConnected, setWsConnected] = useState(realtimeClient.isConnected);
  const [apiReachable, setApiReachable] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [launchDateInput, setLaunchDateInput] = useState<string>('');
  const [isSavingLaunch, setIsSavingLaunch] = useState(false);

  // Telemetry state
  const [onlineSessions, setOnlineSessions] = useState<OnlineUserSession[]>([]);
  const [wsOnlineEmails, setWsOnlineEmails] = useState<Set<string>>(new Set());
  const [health, setHealth] = useState<(SystemHealthData & { startedAt?: string; systemLaunchedAt?: string; systemUptimeFormatted?: string; metrics: SystemHealthData['metrics'] & { p95LatencyMs?: number; wsConnections?: number; requestsPerMinute?: number; totalBytesIn?: number; totalBytesOut?: number }; dataFlow?: DataFlowSnapshot }) | null>(null);
  const [dataFlow, setDataFlow] = useState<DataFlowSnapshot>({
    startedAt: '',
    systemLaunchedAt: '',
    totalBytesIn: 0,
    totalBytesOut: 0,
    requestsPerMinute: 0,
    timeline: [],
    wsConnections: 0,
  });
  const [endpoints, setEndpoints] = useState<EndpointStat[]>([]);
  const [slowSamples, setSlowSamples] = useState<SlowSample[]>([]);
  const [schemaTables, setSchemaTables] = useState<TableHealth[]>([]);
  const [schemaMeta, setSchemaMeta] = useState<{ healthyCount: number; driftCount: number; missingCount: number; overallStatus: string; checkedAt: string } | null>(null);
  const [loginData, setLoginData] = useState<LoginAnalytics>({
    events: [],
    loginsByHour: [],
    actionsByUser: [],
    loginHistory: [],
    actionsByCategory: [],
    dailyTrend: [],
  });
  const [errorGroups, setErrorGroups] = useState<ErrorGroup[]>([]);
  const [serverLogs, setServerLogs] = useState<ServerLog[]>([]);
  const [jobRuns, setJobRuns] = useState<JobRun[]>([]);
  const [alerts, setAlerts] = useState<DevAlert[]>([]);
  const [unreadAlertCount, setUnreadAlertCount] = useState(0);
  const [alertConfig, setAlertConfig] = useState<DevAlertConfig>({
    enabled: true,
    recipients: ['joel.reji@ageslearningsolutions.com'],
    cooldownMinutes: 15,
    categories: {},
    updatedAt: '',
  });
  const [envFlags, setEnvFlags] = useState<EnvFlag[]>([]);

  // Filters & UI state
  const [loginSearch, setLoginSearch] = useState('');
  const [loginTypeFilter, setLoginTypeFilter] = useState<'ALL' | 'LOGIN' | 'LOGIN_FAILED' | 'ACTION' | 'SECURITY'>('ALL');
  const [apiSearch, setApiSearch] = useState('');
  const [apiSlowOnly, setApiSlowOnly] = useState(false);
  const [errorView, setErrorView] = useState<'groups' | 'logs'>('groups');
  const [errorFilter, setErrorFilter] = useState<'UNRESOLVED' | 'ALL' | 'CRITICAL'>('UNRESOLVED');
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [expandedFingerprint, setExpandedFingerprint] = useState<string | null>(null);
  const [newAlertEmail, setNewAlertEmail] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [isRunningAction, setIsRunningAction] = useState(false);

  const fetchCore = useCallback(async (withSpinner = false, includeSchema = false) => {
    if (withSpinner) setIsRefreshing(true);
    try {
      const reqs: Promise<any>[] = [
        telemetry.fetchActiveUsers(),
        telemetry.fetchSystemHealth(),
        fetch('/api/dev/observability/endpoints').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/login-analytics').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/error-groups').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/logs').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/jobs').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/alerts').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/env-readiness').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/dev/observability/data-flow').then((r) => (r.ok ? r.json() : null)),
      ];
      if (includeSchema) {
        reqs.push(fetch('/api/dev/observability/schema-health').then((r) => (r.ok ? r.json() : null)));
      }

      const [uRes, hRes, epRes, lRes, eRes, logRes, jRes, aRes, envRes, dfRes, scRes] = await Promise.all(reqs);

      if (uRes?.users) setOnlineSessions(uRes.users);
      if (hRes) setHealth(hRes);
      if (epRes?.success) {
        setEndpoints(epRes.endpoints || []);
        setSlowSamples(epRes.slowSamples || []);
      }
      if (lRes?.success) {
        setLoginData({
          events: lRes.events || [],
          loginsByHour: lRes.loginsByHour || [],
          actionsByUser: lRes.actionsByUser || [],
          loginHistory: lRes.loginHistory || [],
          actionsByCategory: lRes.actionsByCategory || [],
          dailyTrend: lRes.dailyTrend || [],
        });
      }
      if (eRes?.success) setErrorGroups(eRes.groups || []);
      if (logRes?.success) setServerLogs(logRes.logs || []);
      if (jRes?.success) setJobRuns(jRes.runs || []);
      if (aRes?.success) {
        setAlerts(aRes.alerts || []);
        setUnreadAlertCount(aRes.unreadCount || 0);
        if (aRes.config) setAlertConfig(aRes.config);
      }
      if (envRes?.success) setEnvFlags(envRes.flags || []);
      if (hRes) {
        setHealth(hRes);
        setApiReachable(true);
        if (hRes.systemLaunchedAt && !launchDateInput) {
          setLaunchDateInput(String(hRes.systemLaunchedAt).slice(0, 10));
        }
      }
      if (dfRes?.success) {
        setDataFlow({
          startedAt: dfRes.startedAt || '',
          systemLaunchedAt: dfRes.systemLaunchedAt || '',
          systemUptimeSeconds: dfRes.systemUptimeSeconds,
          systemUptimeFormatted: dfRes.systemUptimeFormatted,
          totalBytesIn: dfRes.totalBytesIn || 0,
          totalBytesOut: dfRes.totalBytesOut || 0,
          requestsPerMinute: dfRes.requestsPerMinute || 0,
          timeline: dfRes.timeline || [],
          wsConnections: dfRes.wsConnections || 0,
        });
        if (dfRes.systemLaunchedAt && !launchDateInput) {
          setLaunchDateInput(String(dfRes.systemLaunchedAt).slice(0, 10));
        }
      }
      if (scRes?.success) {
        setSchemaTables(scRes.tables || []);
        setSchemaMeta({
          healthyCount: scRes.healthyCount || 0,
          driftCount: scRes.driftCount || 0,
          missingCount: scRes.missingCount || 0,
          overallStatus: scRes.overallStatus || 'HEALTHY',
          checkedAt: scRes.checkedAt || new Date().toISOString(),
        });
      }
      setLastUpdated(new Date().toISOString());
    } catch {
      // keep previous state cleanly
    } finally {
      if (withSpinner) setTimeout(() => setIsRefreshing(false), 250);
    }
  }, []);

  useEffect(() => {
    void fetchCore(true, true);
  }, [fetchCore]);

  // Real-time WebSocket updates — zero polling option required
  useEffect(() => {
    const offConn = realtimeClient.on('connection:state', (p) => {
      setWsConnected(Boolean(p?.connected));
    });
    const offPresence = realtimeClient.on('presence:update', (p) => {
      const next = new Set<string>(
        (p?.onlineUsers || []).map((u: any) => String(u.email || '').toLowerCase())
      );
      setWsOnlineEmails(next);
      setDataFlow((prev) => ({
        ...prev,
        wsConnections: Number(p?.totalSockets ?? next.size),
      }));
      void fetchCore(false, false);
    });
    const offPulse = realtimeClient.on('telemetry:pulse', () => {
      void fetchCore(false, false);
    });
    return () => {
      offConn();
      offPresence();
      offPulse();
    };
  }, [fetchCore]);

  // Calm 60-second tick strictly for minute-level System Uptime display (no jitter)
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  const handleSaveLaunchDate = async () => {
    if (!launchDateInput) return;
    setIsSavingLaunch(true);
    try {
      const iso = new Date(`${launchDateInput}T00:00:00-07:00`).toISOString();
      const res = await fetch('/api/dev/observability/launch-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ launchedAt: iso }),
      });
      const data = await res.json();
      if (data?.success) {
        addToast(`System uptime baseline saved to Supabase (${launchDateInput}).`, 'success');
        void fetchCore(true, false);
      } else {
        addToast(data?.error || 'Could not save uptime baseline.', 'error');
      }
    } catch {
      addToast('Failed saving uptime baseline.', 'error');
    } finally {
      setIsSavingLaunch(false);
    }
  };

  // Execute confirmed diagnostic actions
  const executeConfirm = async () => {
    if (!confirmAction) return;
    setIsRunningAction(true);
    try {
      await confirmAction.run();
      await fetchCore(true, true);
    } finally {
      setIsRunningAction(false);
      setConfirmAction(null);
    }
  };

  const handleSaveAlertConfig = async (next: DevAlertConfig) => {
    setIsSavingConfig(true);
    try {
      const res = await fetch('/api/dev/observability/alert-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (data?.success && data.config) {
        setAlertConfig(data.config);
        addToast('Developer email alert settings saved.', 'success');
      } else {
        addToast(data?.error || 'Could not save alert settings.', 'error');
      }
    } catch {
      addToast('Failed saving alert settings.', 'error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleAddAlertRecipient = () => {
    const clean = newAlertEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      addToast('Enter a valid email address.', 'error');
      return;
    }
    if (alertConfig.recipients.includes(clean)) {
      setNewAlertEmail('');
      return;
    }
    const next = { ...alertConfig, recipients: [...alertConfig.recipients, clean] };
    setNewAlertEmail('');
    void handleSaveAlertConfig(next);
  };

  const handleResolveGroup = async (fingerprint: string, resolved: boolean) => {
    const res = await fetch('/api/dev/observability/error-groups/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fingerprint, resolved, actor: actorName }),
    });
    if (res.ok) {
      setErrorGroups((prev) =>
        prev.map((g) => (g.fingerprint === fingerprint ? { ...g, resolved, resolvedBy: resolved ? actorName : undefined } : g))
      );
      addToast(resolved ? 'Error group resolved.' : 'Error group reopened.', 'success');
    }
  };

  const handleMarkAlertsRead = async () => {
    await fetch('/api/dev/observability/alerts/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    setUnreadAlertCount(0);
    addToast('All system alerts marked read.', 'success');
  };

  const handleCopySql = (sql: string) => {
    navigator.clipboard?.writeText(sql).catch(() => {});
    addToast('SQL fix copied to clipboard.', 'success');
  };

  const onlineCount = Math.max(
    onlineSessions.filter((s) => s.status === 'Online').length,
    wsOnlineEmails.size
  );
  const unresolvedErrorGroups = errorGroups.filter((g) => !g.resolved);
  const dbService = health?.services?.find((s) => s.name.toLowerCase().includes('supabase'));

  const systemLaunchIso = dataFlow.systemLaunchedAt || health?.systemLaunchedAt || '';

  const liveUptimeFormatted = useMemo(() => {
    if (systemLaunchIso) {
      const sec = Math.max(0, Math.floor((nowTick - new Date(systemLaunchIso).getTime()) / 1000));
      const d = Math.floor(sec / 86400);
      const h = Math.floor((sec % 86400) / 3600);
      const m = Math.floor((sec % 3600) / 60);
      return d > 0 ? `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m` : `${h}h ${String(m).padStart(2, '0')}m`;
    }
    return dataFlow.systemUptimeFormatted || health?.systemUptimeFormatted || health?.uptimeFormatted || '—';
  }, [systemLaunchIso, dataFlow.systemUptimeFormatted, health?.systemUptimeFormatted, health?.uptimeFormatted, nowTick]);

  const systemLaunchLabel = useMemo(() => {
    if (!systemLaunchIso) return `${health?.memory?.rssMb ?? 0} MB RSS`;
    const dt = new Date(systemLaunchIso);
    if (Number.isNaN(dt.getTime())) return `${health?.memory?.rssMb ?? 0} MB RSS`;
    return `Since ${dt.toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [systemLaunchIso, health?.memory?.rssMb]);

  const totalFlowKb = Math.round(((dataFlow.totalBytesIn + dataFlow.totalBytesOut) / 1024) * 10) / 10;

  const filteredLogins = useMemo(() => {
    const q = loginSearch.trim().toLowerCase();
    return loginData.events.filter((ev) => {
      if (loginTypeFilter !== 'ALL' && ev.eventType !== loginTypeFilter) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.email.toLowerCase().includes(q) ||
        ev.action.toLowerCase().includes(q) ||
        (ev.path || '').toLowerCase().includes(q) ||
        (ev.category || '').toLowerCase().includes(q)
      );
    });
  }, [loginData.events, loginSearch, loginTypeFilter]);

  const filteredEndpoints = useMemo(() => {
    const q = apiSearch.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (apiSlowOnly && ep.slowCount === 0 && ep.p95Ms < 500) return false;
      if (!q) return true;
      return ep.path.toLowerCase().includes(q) || ep.method.toLowerCase().includes(q);
    });
  }, [endpoints, apiSearch, apiSlowOnly]);

  const filteredErrors = useMemo(() => {
    return errorGroups.filter((g) => {
      if (errorFilter === 'UNRESOLVED' && g.resolved) return false;
      if (errorFilter === 'CRITICAL' && g.severity !== 'CRITICAL') return false;
      return true;
    });
  }, [errorGroups, errorFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return serverLogs.filter((l) => {
      if (logLevelFilter !== 'all' && l.level !== logLevelFilter) return false;
      if (!q) return true;
      return l.message.toLowerCase().includes(q) || l.scope.toLowerCase().includes(q);
    });
  }, [serverLogs, logLevelFilter, logSearch]);

  const tabs: Array<{ id: ObsTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: Server },
    { id: 'logins', label: 'Logins & Activity', icon: BarChart3 },
    { id: 'api', label: 'API & Latency', icon: Activity },
    { id: 'schema', label: 'DB & Schema', icon: Database, badge: (schemaMeta?.driftCount || 0) + (schemaMeta?.missingCount || 0) },
    { id: 'jobs', label: 'Jobs & Email', icon: Play },
    { id: 'errors', label: 'Errors & Logs', icon: ShieldAlert, badge: unresolvedErrorGroups.length },
    { id: 'alerts', label: 'Alerts & Settings', icon: Bell, badge: unreadAlertCount },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5"
    >
      {/* Header Bar */}
      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-800 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-purple-300">Developer Observability</span>
            <span aria-hidden="true">&middot;</span>
            <span className={health?.status === 'DEGRADED' ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {health?.status || 'PROBING'}
            </span>
            <span aria-hidden="true">&middot;</span>
            <span className="font-mono tabular-nums text-sky-300">
              Uptime {liveUptimeFormatted}
            </span>
            {lastUpdated && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono tabular-nums">Updated {formatDateTimeMMDDYYYY(lastUpdated)}</span>
              </>
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
            <Terminal className="w-5 h-5 text-purple-400" />
            <span>System Observability &amp; Alerting</span>
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            Real-time WebSocket telemetry stream — complete login history, live system uptime, data flow throughput, schema probes, grouped errors, and automated developer email alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="h-9 px-3 bg-slate-800/90 border border-slate-700 rounded-lg flex items-center gap-2 text-[11px] font-semibold">
            <span className={`w-2 h-2 rounded-full ${wsConnected || apiReachable ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
            <span className={wsConnected || apiReachable ? 'text-emerald-300' : 'text-rose-300'}>
              {wsConnected ? 'Live Stream Active' : apiReachable ? 'Online (HTTPS)' : 'Offline'}
            </span>
          </div>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => void fetchCore(true, activeTab === 'schema' || activeTab === 'overview')}
            disabled={isRefreshing}
            className="h-9 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
            <span>Refresh</span>
          </motion.button>
        </div>
      </div>

      {/* Animated Sub-tab Segmented Navigation */}
      <div className="flex items-center overflow-x-auto gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`relative px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active ? 'text-slate-900 font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="obsSubTabIndicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-white rounded-lg shadow-2xs"
                />
              )}
              <Icon className={`relative z-10 w-3.5 h-3.5 ${active ? 'text-purple-700' : 'text-slate-400'}`} />
              <span className="relative z-10">{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="relative z-10 font-mono tabular-nums text-[10px] font-bold text-rose-700">
                  ({t.badge})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ===================== 1. OVERVIEW & PROBES ===================== */}
      <AnimatePresence mode="wait">
      {activeTab === 'overview' && (
        <motion.div
          key="obs-overview"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-5"
        >
          {/* Truthful KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[
              { label: 'System Uptime', val: liveUptimeFormatted, sub: systemLaunchLabel, tab: 'alerts' as ObsTab, accent: 'text-emerald-700' },
              { label: 'Logged-In Users', val: String(onlineCount), sub: `${loginData.loginHistory.length} total tracked`, tab: 'logins' as ObsTab, accent: 'text-emerald-700' },
              { label: 'Data Flow', val: `${dataFlow.requestsPerMinute} rpm`, sub: `${totalFlowKb} KB in/out`, tab: 'api' as ObsTab, accent: 'text-[#2B4C9D]' },
              { label: 'Avg / p95 Latency', val: `${health?.metrics?.averageLatencyMs ?? 0} / ${health?.metrics?.p95LatencyMs ?? 0} ms`, sub: `${dataFlow.wsConnections ?? 0} live WS socket(s)`, tab: 'api' as ObsTab, accent: 'text-[#2B4C9D]' },
              { label: 'Supabase Ping', val: dbService?.status === 'OPERATIONAL' ? `${dbService.latencyMs} ms` : dbService?.status || '—', sub: `${schemaMeta?.healthyCount ?? 0}/${schemaTables.length || 0} tables OK`, tab: 'schema' as ObsTab, accent: dbService?.status === 'OPERATIONAL' ? 'text-emerald-700' : 'text-rose-700' },
              { label: 'Errors / Dev Alerts', val: `${unresolvedErrorGroups.length} / ${unreadAlertCount}`, sub: alertConfig.enabled ? 'Auto-email ON' : 'Auto-email OFF', tab: 'alerts' as ObsTab, accent: unresolvedErrorGroups.length > 0 || unreadAlertCount > 0 ? 'text-rose-700' : 'text-emerald-700' },
            ].map((k, idx) => (
              <motion.button
                key={k.label}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.22 }}
                whileHover={{ y: -2 }}
                onClick={() => setActiveTab(k.tab)}
                className="text-left bg-white border border-slate-200 hover:border-purple-300 hover:shadow-xs rounded-xl p-4 transition-all cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-slate-500">{k.label}</p>
                <p className={`text-base font-bold font-mono tabular-nums mt-1 truncate ${k.accent}`}>{k.val}</p>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">{k.sub}</p>
              </motion.button>
            ))}
          </div>

          {/* Live Data Flow + All Logged-In People Snapshot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">Live Data Flow (Per Minute)</h2>
                  <p className="text-[11px] text-slate-500">Incoming requests &amp; payload traffic flowing through CREDORA</p>
                </div>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#2B4C9D]">
                  {dataFlow.requestsPerMinute} req/min
                </span>
              </div>
              <div className="h-52">
                {dataFlow.timeline.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Data flow samples stream in automatically as API requests arrive.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dataFlow.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="minute" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="requests" stroke="#2B4C9D" fill="#2B4C9D" fillOpacity={0.18} name="Requests" />
                      <Area type="monotone" dataKey="kbOut" stroke="#0D9488" fill="#0D9488" fillOpacity={0.14} name="KB Out" />
                      <Area type="monotone" dataKey="errors" stroke="#DC2626" fill="#DC2626" fillOpacity={0.2} name="Errors" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">People Who Logged In</h2>
                  <p className="text-[11px] text-slate-500">All tracked users with exact last sign-in time (PST)</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('logins')}
                  className="text-[11px] font-semibold text-purple-700 hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="flex-1 overflow-x-auto max-h-60">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/70 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase sticky top-0">
                    <tr>
                      <th className="py-2 px-3">User</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Last Login / Seen</th>
                      <th className="py-2 px-3 text-right">Logins</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loginData.loginHistory.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          No login history captured yet.
                        </td>
                      </tr>
                    ) : (
                      loginData.loginHistory.slice(0, 8).map((row) => {
                        const isOnline =
                          wsOnlineEmails.has(row.email.toLowerCase()) ||
                          onlineSessions.some((s) => s.email.toLowerCase() === row.email.toLowerCase() && s.status === 'Online');
                        return (
                          <tr key={row.email} className="hover:bg-slate-50">
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900 truncate max-w-[160px]">{row.name}</div>
                              <div className="text-[10px] text-slate-400 truncate max-w-[160px]">{row.email}</div>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                                {isOnline ? 'Online' : 'Offline'}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[10px] text-slate-600 whitespace-nowrap">
                              {formatDateTimeMMDDYYYY(row.lastLogin || row.lastSeen)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-700">
                              {row.totalLogins}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Quick Diagnostic Actions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">Safe Diagnostic Actions</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    title: 'Re-Verify Supabase Schema',
                    description: 'Checks live row counts and required columns across core tables (including notes.reminder_time and notes.reminder_recipients). Read-only.',
                    confirmLabel: 'Run Schema Check',
                    run: async () => {
                      await fetch('/api/dev/observability/jobs/run-schema-check', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ actor: actorName }),
                      });
                      addToast('Schema verification complete.', 'success');
                    },
                  })
                }
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Verify DB Schema
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    title: 'Force-Check Due Notes Reminders',
                    description: 'Evaluates all pending Notes reminders whose scheduled PST date & time have arrived and dispatches deduplicated emails to configured recipients.',
                    confirmLabel: 'Run Reminder Check',
                    run: async () => {
                      const r = await fetch('/api/dev/observability/jobs/run-notes-reminders', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ actor: actorName }),
                      });
                      const d = await r.json();
                      addToast(`Reminder check: ${d.sentCount || 0} sent, ${d.simulatedCount || 0} simulated, ${d.failedCount || 0} failed.`, 'success');
                    },
                  })
                }
                className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Check Due Reminders
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    title: 'Send Test Developer Alert Email',
                    description: `Sends a test major-change alert email to: ${alertConfig.recipients.join(', ')}.`,
                    confirmLabel: 'Send Test Email',
                    run: async () => {
                      const r = await fetch('/api/dev/observability/alerts/test-email', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ actor: actorName }),
                      });
                      const d = await r.json();
                      addToast(`Test alert status: ${d?.alert?.emailStatus || 'done'}.`, 'info');
                    },
                  })
                }
                className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Send Test Alert Email
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    title: 'Flush Volatile Buffers',
                    description: 'Clears in-memory endpoint timing samples, rolling server logs, and alert cooldown timers. Persisted Supabase records remain untouched.',
                    confirmLabel: 'Flush Buffers',
                    danger: true,
                    run: async () => {
                      await fetch('/api/dev/observability/flush-buffers', { method: 'POST' });
                      addToast('Volatile telemetry buffers flushed.', 'info');
                    },
                  })
                }
                className="px-3.5 py-2 bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Flush Live Buffers
              </button>
            </div>
          </div>

          {/* Real Subsystems + Env Readiness */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-700">
                Live Subsystem Probes
              </div>
              <div className="divide-y divide-slate-100">
                {(health?.services || []).map((svc) => (
                  <div key={svc.name} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{svc.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{svc.description}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <span
                        className={`font-bold text-[11px] ${
                          svc.status === 'OPERATIONAL'
                            ? 'text-emerald-700'
                            : svc.status === 'DEGRADED'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {svc.status}
                      </span>
                      {svc.latencyMs > 0 && <p className="text-[10px] text-slate-400">{svc.latencyMs} ms</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-700">
                Environment Readiness (Keys Never Exposed)
              </div>
              <div className="divide-y divide-slate-100">
                {envFlags.map((f) => (
                  <div key={f.key} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{f.label}</p>
                      <p className="text-[11px] text-slate-500">{f.impact}</p>
                    </div>
                    <span className={`font-mono text-[11px] font-bold shrink-0 ${f.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {f.configured ? 'SET' : 'MISSING'}
                    </span>
                  </div>
                ))}
                <div className="px-4 py-3 flex items-center justify-between text-xs text-slate-600 font-mono tabular-nums">
                  <span>Server Uptime &middot; Memory (RSS / Heap)</span>
                  <span>
                    {health?.uptimeFormatted || '—'} &middot; {health?.memory?.rssMb ?? 0} / {health?.memory?.heapUsedMb ?? 0} MB
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Consistent System Log (Persisted to Supabase) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  System Log (Persisted to Supabase)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Consistent log of logins, errors, jobs, alerts, and server events across restarts
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorView('logs');
                  setActiveTab('errors');
                }}
                className="text-[11px] font-semibold text-purple-700 hover:underline cursor-pointer shrink-0"
              >
                Open Full Log ({serverLogs.length})
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto font-mono text-[11px]">
              {serverLogs.length === 0 ? (
                <div className="py-8 text-center font-sans text-xs text-slate-400">
                  System events will record here automatically and persist in Supabase.
                </div>
              ) : (
                serverLogs.slice(0, 12).map((entry) => (
                  <div key={entry.id} className="px-4 py-2 flex items-start gap-3 hover:bg-slate-50/70">
                    <span className="text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                      {formatDateTimeMMDDYYYY(entry.timestamp)}
                    </span>
                    <span
                      className={`font-bold uppercase shrink-0 w-12 ${
                        entry.level === 'error'
                          ? 'text-rose-700'
                          : entry.level === 'warn'
                          ? 'text-amber-700'
                          : 'text-[#2B4C9D]'
                      }`}
                    >
                      {entry.level}
                    </span>
                    <span className="text-slate-500 shrink-0">[{entry.scope}]</span>
                    <span className="text-slate-800 break-words min-w-0">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ===================== 2. LOGINS & ACTIVITY GRAPHS ===================== */}
      {activeTab === 'logins' && (
        <motion.div
          key="obs-logins"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* Complete Directory of Everyone Who Logged In (Whenever & At What Time) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  All People Who Logged In (Complete History)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Every user who signed in or interacted, exact PST timestamps, total logins, and current live status
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-slate-700">
                {loginData.loginHistory.length} user(s) &middot; {onlineCount} online now
              </span>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Last Login Time (PST)</th>
                    <th className="py-2.5 px-4">First Recorded (PST)</th>
                    <th className="py-2.5 px-4 text-right">Logins</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                    <th className="py-2.5 px-4">Last Action</th>
                    <th className="py-2.5 px-4 text-right">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loginData.loginHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Users will appear here automatically as they log in and use CREDORA.
                      </td>
                    </tr>
                  ) : (
                    loginData.loginHistory.map((row) => {
                      const isOnline =
                        wsOnlineEmails.has(row.email.toLowerCase()) ||
                        onlineSessions.some((s) => s.email.toLowerCase() === row.email.toLowerCase() && s.status === 'Online');
                      return (
                        <tr key={row.email} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{row.name}</div>
                            <div className="text-[11px] text-slate-400">{row.email}</div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 font-semibold ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}>
                              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                              {isOnline ? 'Online' : 'Offline'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {formatDateTimeMMDDYYYY(row.lastLogin || row.lastSeen)}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {formatDateTimeMMDDYYYY(row.firstSeen)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                            {row.totalLogins}
                            {row.failedLogins > 0 && (
                              <span className="text-rose-600 font-normal ml-1">({row.failedLogins} fail)</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#2B4C9D]">
                            {row.totalActions}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 max-w-[200px] truncate">{row.lastAction}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                            {row.lastIp || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Hourly Logins & Actions */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Logins &amp; Actions by Hour (PST)
                </h3>
                <p className="text-[11px] text-slate-500">Shows peak sign-in times and user activity volume</p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={loginData.loginsByHour}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="logins" fill="#16A34A" name="Logins" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="actions" fill="#2B4C9D" name="Actions" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="failed" fill="#DC2626" name="Failed Logins" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 14-Day Trend */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Daily Login &amp; Action Trend
                </h3>
                <p className="text-[11px] text-slate-500">Persisted daily usage across the last 14 active days</p>
              </div>
              <div className="h-60">
                {loginData.dailyTrend.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Logins and actions will chart here as users interact with CREDORA.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={loginData.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="logins" stroke="#16A34A" fill="#16A34A" fillOpacity={0.18} name="Logins" />
                      <Area type="monotone" dataKey="actions" stroke="#2B4C9D" fill="#2B4C9D" fillOpacity={0.15} name="Actions" />
                      <Area type="monotone" dataKey="failed" stroke="#DC2626" fill="#DC2626" fillOpacity={0.18} name="Failed" />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Who Did the Most Actions */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Activity by User
                </h3>
                <p className="text-[11px] text-slate-500">Who logged in and performed the most actions</p>
              </div>
              <div className="h-60">
                {loginData.actionsByUser.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No user activity recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={loginData.actionsByUser.slice(0, 8)} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="logins" stackId="a" fill="#16A34A" name="Logins" />
                      <Bar dataKey="actions" stackId="a" fill="#2B4C9D" name="Actions" />
                      <Bar dataKey="failed" stackId="a" fill="#DC2626" name="Failed" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* By Module Category */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Actions by Module
                </h3>
                <p className="text-[11px] text-slate-500">Which areas of CREDORA are used most</p>
              </div>
              <div className="h-60">
                {loginData.actionsByCategory.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No module actions recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={loginData.actionsByCategory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Events">
                        {loginData.actionsByCategory.map((_, idx) => (
                          <Cell key={idx} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Searchable Who Logged In & What They Did Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={loginSearch}
                  onChange={(e) => setLoginSearch(e.target.value)}
                  placeholder="Search by user name, email, action, or endpoint..."
                  className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-semibold">
                {(['ALL', 'LOGIN', 'LOGIN_FAILED', 'ACTION', 'SECURITY'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setLoginTypeFilter(t)}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      loginTypeFilter === t ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    {t === 'LOGIN_FAILED' ? 'Failed' : t}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Time (PST)</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">User</th>
                    <th className="py-2.5 px-4">What They Did</th>
                    <th className="py-2.5 px-4">Module</th>
                    <th className="py-2.5 px-4 text-right">Status / IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogins.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        No matching login or user activity events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLogins.slice(0, 80).map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-slate-500">
                          {formatDateTimeMMDDYYYY(ev.timestamp)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                          <span
                            className={
                              ev.eventType === 'LOGIN'
                                ? 'text-emerald-700'
                                : ev.eventType === 'LOGIN_FAILED'
                                ? 'text-rose-700'
                                : ev.eventType === 'SECURITY'
                                ? 'text-amber-700'
                                : 'text-[#2B4C9D]'
                            }
                          >
                            {ev.eventType}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900">{ev.name}</div>
                          <div className="text-[11px] text-slate-400">{ev.email}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{ev.action}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">{ev.category}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {ev.statusCode ? `${ev.statusCode} · ` : ''}
                          {ev.ip || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}

      {/* ===================== 3. API & LATENCY ===================== */}
      {activeTab === 'api' && (
        <motion.div
          key="obs-api"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* Live Data Flow Throughput Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  Real-Time Data Flow &amp; Payload Volume
                </h3>
                <p className="text-[11px] text-slate-500">
                  KB flowing in/out per minute alongside average API response latency
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                <span className="text-slate-600">
                  In: <strong className="text-slate-900">{Math.round((dataFlow.totalBytesIn / 1024) * 10) / 10} KB</strong>
                </span>
                <span className="text-slate-600">
                  Out: <strong className="text-[#2B4C9D]">{Math.round((dataFlow.totalBytesOut / 1024) * 10) / 10} KB</strong>
                </span>
                <span className="text-slate-600">
                  WS Sockets: <strong className="text-emerald-700">{dataFlow.wsConnections ?? 0}</strong>
                </span>
              </div>
            </div>
            <div className="h-56">
              {dataFlow.timeline.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Data flow points populate automatically as traffic moves through the API.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dataFlow.timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="minute" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="kbIn" stroke="#6366F1" fill="#6366F1" fillOpacity={0.14} name="KB In" />
                    <Area type="monotone" dataKey="kbOut" stroke="#0D9488" fill="#0D9488" fillOpacity={0.16} name="KB Out" />
                    <Area type="monotone" dataKey="avgLatencyMs" stroke="#D97706" fill="#D97706" fillOpacity={0.12} name="Avg Latency (ms)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={apiSearch}
                  onChange={(e) => setApiSearch(e.target.value)}
                  placeholder="Filter endpoints by path or HTTP method..."
                  className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={apiSlowOnly} onChange={(e) => setApiSlowOnly(e.target.checked)} />
                <span>Slow only (&ge; 500ms)</span>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 px-4">Endpoint</th>
                    <th className="py-2.5 px-4 text-right">Requests</th>
                    <th className="py-2.5 px-4 text-right">Errors</th>
                    <th className="py-2.5 px-4 text-right">Avg (ms)</th>
                    <th className="py-2.5 px-4 text-right">p50 (ms)</th>
                    <th className="py-2.5 px-4 text-right">p95 (ms)</th>
                    <th className="py-2.5 px-4 text-right">Max (ms)</th>
                    <th className="py-2.5 px-4 text-right">Last Code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {filteredEndpoints.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center font-sans text-slate-400">
                        No API traffic samples collected yet. Interact with CREDORA to populate live endpoint latencies.
                      </td>
                    </tr>
                  ) : (
                    filteredEndpoints.map((ep) => (
                      <tr key={ep.key} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-sans">
                          <span className="font-mono font-bold text-[#2B4C9D] mr-2">{ep.method}</span>
                          <span className="font-mono text-slate-800">{ep.path}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-800">{ep.count}</td>
                        <td className={`py-2.5 px-4 text-right font-bold ${ep.errorCount > 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                          {ep.errorCount}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-700">{ep.avgMs}</td>
                        <td className="py-2.5 px-4 text-right text-slate-700">{ep.p50Ms}</td>
                        <td className={`py-2.5 px-4 text-right font-bold ${ep.p95Ms >= 500 ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {ep.p95Ms}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-500">{ep.maxMs}</td>
                        <td className={`py-2.5 px-4 text-right font-bold ${ep.lastStatus >= 500 ? 'text-rose-700' : ep.lastStatus >= 400 ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {ep.lastStatus}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {slowSamples.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-700">
                Recent Slow or Failed Request Samples ({slowSamples.length})
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {slowSamples.slice(0, 30).map((s) => (
                  <div key={s.id} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <span className={s.statusCode >= 400 ? 'text-rose-700 font-bold' : 'text-amber-700 font-bold'}>
                        {s.statusCode}
                      </span>{' '}
                      <span className="text-slate-800">{s.method} {s.path}</span>
                      <span className="font-sans text-slate-400 ml-2">{s.userEmail}</span>
                    </div>
                    <span className="text-slate-600">{s.durationMs} ms &middot; {formatDateTimeMMDDYYYY(s.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* ===================== 4. DB & SCHEMA DRIFT ===================== */}
      {activeTab === 'schema' && (
        <motion.div
          key="obs-schema"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Supabase Table Health &amp; Schema Drift Check
              </h2>
              <p className="text-[11px] text-slate-500">
                {schemaMeta
                  ? `${schemaMeta.healthyCount} healthy · ${schemaMeta.driftCount} drift · ${schemaMeta.missingCount} missing — checked ${formatDateTimeMMDDYYYY(schemaMeta.checkedAt)}`
                  : 'Run verification to inspect live row counts and required columns.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchCore(true, true)}
              className="h-9 px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Re-Verify Schema</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-4">Table</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                  <th className="py-2.5 px-4">Notes / Fix SQL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schemaTables.map((t) => (
                  <tr key={t.tableName} className="hover:bg-slate-50/70 align-top">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{t.tableName}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-bold">
                      <span
                        className={
                          t.status === 'OK'
                            ? 'text-emerald-700'
                            : t.status === 'SCHEMA_DRIFT'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {t.rowCount === null ? '—' : t.rowCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">{t.latencyMs} ms</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {t.status === 'OK' ? (
                        <span className="text-slate-400">Nominal</span>
                      ) : (
                        <div className="space-y-1">
                          <p className="text-rose-700 font-medium">{t.errorMessage}</p>
                          {t.recommendedSql && (
                            <div className="flex items-start gap-2 bg-slate-50 border border-slate-200 rounded p-2 font-mono text-[10px]">
                              <code className="flex-1 whitespace-pre-wrap">{t.recommendedSql}</code>
                              <button
                                type="button"
                                onClick={() => handleCopySql(t.recommendedSql!)}
                                className="text-[#2B4C9D] hover:underline shrink-0 cursor-pointer flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ===================== 5. JOBS & EMAIL QUEUE ===================== */}
      {activeTab === 'jobs' && (
        <motion.div
          key="obs-jobs"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">Background Jobs &amp; Email Dispatch History</h2>
              <p className="text-[11px] text-slate-500">Persisted ledger of Notes reminders, schema verifications, and alert dispatches.</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setConfirmAction({
                  title: 'Run Due Notes Reminders',
                  description: 'Evaluates all due Notes reminder windows (PST) and sends emails to configured recipients.',
                  confirmLabel: 'Run Now',
                  run: async () => {
                    const r = await fetch('/api/dev/observability/jobs/run-notes-reminders', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ actor: actorName }),
                    });
                    const d = await r.json();
                    addToast(`Reminder run: ${d.sentCount || 0} sent, ${d.simulatedCount || 0} simulated.`, 'success');
                  },
                })
              }
              className="h-9 px-3.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Notes Reminders</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-4">Started (PST)</th>
                  <th className="py-2.5 px-4">Job</th>
                  <th className="py-2.5 px-4">Outcome</th>
                  <th className="py-2.5 px-4">Triggered By</th>
                  <th className="py-2.5 px-4 text-right">Duration</th>
                  <th className="py-2.5 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobRuns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No job executions logged yet. Use the button above to run a manual check.
                    </td>
                  </tr>
                ) : (
                  jobRuns.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono tabular-nums text-slate-500">
                        {formatDateTimeMMDDYYYY(j.startedAt)}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{j.jobName}</td>
                      <td className="py-2.5 px-4 font-bold uppercase text-[11px]">
                        <span
                          className={
                            j.outcome === 'success'
                              ? 'text-emerald-700'
                              : j.outcome === 'warning'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {j.outcome}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{j.triggeredBy}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">{j.durationMs} ms</td>
                      <td className="py-2.5 px-4 text-slate-700">{j.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* ===================== 6. ERRORS & SERVER LOGS ===================== */}
      {activeTab === 'errors' && (
        <motion.div
          key="obs-errors"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setErrorView('groups')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${errorView === 'groups' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'}`}
              >
                Grouped Errors ({errorGroups.length})
              </button>
              <button
                type="button"
                onClick={() => setErrorView('logs')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${errorView === 'logs' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'}`}
              >
                Server Logs ({serverLogs.length})
              </button>
            </div>

            {errorView === 'groups' && (
              <div className="flex items-center gap-2">
                {(['UNRESOLVED', 'ALL', 'CRITICAL'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setErrorFilter(f)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      errorFilter === f ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: 'Clear Resolved Error Groups',
                      description: 'Permanently removes resolved error groups from the developer log.',
                      confirmLabel: 'Clear Resolved',
                      danger: true,
                      run: async () => {
                        await fetch('/api/dev/observability/error-groups/clear-resolved', { method: 'POST' });
                        addToast('Resolved error groups cleared.', 'info');
                      },
                    })
                  }
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-rose-700 cursor-pointer flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Resolved</span>
                </button>
              </div>
            )}
          </div>

          {errorView === 'groups' ? (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {filteredErrors.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
                  No matching error groups. System is running cleanly.
                </div>
              ) : (
                filteredErrors.map((g) => {
                  const isOpen = expandedFingerprint === g.fingerprint;
                  return (
                    <div key={g.fingerprint} className="p-4 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`font-bold ${
                                g.severity === 'CRITICAL'
                                  ? 'text-rose-700'
                                  : g.severity === 'WARNING'
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {g.severity}
                            </span>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-mono text-slate-500">{g.source}</span>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-mono font-bold text-slate-800 tabular-nums">{g.count}x</span>
                            {g.resolved && (
                              <>
                                <span aria-hidden="true">&middot;</span>
                                <span className="text-emerald-700 font-semibold">Resolved</span>
                              </>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-900 break-words">{g.message}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {g.path} &middot; Last seen {formatDateTimeMMDDYYYY(g.lastSeen)} &middot; {g.lastUserEmail}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {g.sampleStack && (
                            <button
                              type="button"
                              onClick={() => setExpandedFingerprint(isOpen ? null : g.fingerprint)}
                              className="px-2.5 py-1 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer flex items-center gap-1"
                            >
                              {isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              <span>Stack</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleResolveGroup(g.fingerprint, !g.resolved)}
                            className={`px-2.5 py-1 border rounded-lg text-[11px] font-semibold cursor-pointer ${
                              g.resolved
                                ? 'bg-slate-50 border-slate-200 text-slate-700'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            {g.resolved ? 'Reopen' : 'Resolve'}
                          </button>
                        </div>
                      </div>
                      {isOpen && g.sampleStack && (
                        <pre className="p-3 bg-slate-950 text-slate-200 rounded-lg text-[10px] font-mono overflow-x-auto leading-relaxed">
                          {g.sampleStack}
                        </pre>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-3 border-b border-slate-200 flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search rolling server logs..."
                  className="flex-1 min-w-[200px] h-8 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                {(['all', 'info', 'warn', 'error'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLogLevelFilter(lv)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer uppercase ${
                      logLevelFilter === lv ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
              <div className="bg-slate-950 text-slate-200 p-4 font-mono text-[11px] max-h-96 overflow-y-auto space-y-1.5">
                {filteredLogs.length === 0 ? (
                  <p className="text-slate-500">No server log entries matching filter.</p>
                ) : (
                  filteredLogs.map((l) => (
                    <div key={l.id} className="leading-relaxed">
                      <span className="text-slate-500">{formatDateTimeMMDDYYYY(l.timestamp)}</span>{' '}
                      <span
                        className={
                          l.level === 'error' ? 'text-rose-400 font-bold' : l.level === 'warn' ? 'text-amber-400 font-bold' : 'text-sky-400'
                        }
                      >
                        [{l.level.toUpperCase()}]
                      </span>{' '}
                      <span className="text-purple-300">({l.scope})</span> {l.message}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* ===================== 7. ALERTS, EMAIL SETTINGS & SESSIONS ===================== */}
      {activeTab === 'alerts' && (
        <motion.div
          key="obs-alerts"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* Developer Email Alert Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#2B4C9D]" />
                  <span>Automatic Developer Email Alerts (Major System Changes)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically emails the developer when critical errors, failed logins, schema drift, migrations, or role/access changes occur (deduplicated with cooldown).
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertConfig.enabled}
                  onChange={(e) => void handleSaveAlertConfig({ ...alertConfig, enabled: e.target.checked })}
                />
                <span>{alertConfig.enabled ? 'Alerts Enabled' : 'Alerts Paused'}</span>
              </label>
            </div>

            {/* Platform Launch Baseline (Persisted to Supabase for consistent System Uptime) */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  System Uptime Baseline (Stored in Supabase)
                </p>
                <p className="text-[11px] text-slate-500">
                  Consistent platform start date used to calculate System Uptime across restarts and deployments.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="date"
                  value={launchDateInput}
                  onChange={(e) => setLaunchDateInput(e.target.value)}
                  className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveLaunchDate()}
                  disabled={isSavingLaunch || !launchDateInput}
                  className="h-9 px-3.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {isSavingLaunch ? 'Saving...' : 'Save Date'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Developer Email Recipients</p>
                <div className="flex flex-wrap gap-1.5">
                  {alertConfig.recipients.map((em) => (
                    <span key={em} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <span>{em}</span>
                      {alertConfig.recipients.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleSaveAlertConfig({
                              ...alertConfig,
                              recipients: alertConfig.recipients.filter((x) => x !== em),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={newAlertEmail}
                    onChange={(e) => setNewAlertEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAlertRecipient();
                      }
                    }}
                    placeholder="Add developer email..."
                    className="flex-1 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddAlertRecipient}
                    disabled={isSavingConfig}
                    className="h-9 px-3.5 bg-[#2B4C9D] text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600 pt-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Cooldown per identical alert:</span>
                  <select
                    value={alertConfig.cooldownMinutes}
                    onChange={(e) =>
                      void handleSaveAlertConfig({ ...alertConfig, cooldownMinutes: Number(e.target.value) })
                    }
                    className="h-7 px-2 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                  >
                    {[5, 15, 30, 60, 120].map((m) => (
                      <option key={m} value={m}>{m} min</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Notify On Categories</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {Object.entries(ALERT_CATEGORY_LABELS).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={alertConfig.categories[key] !== false}
                        onChange={(e) =>
                          void handleSaveAlertConfig({
                            ...alertConfig,
                            categories: { ...alertConfig.categories, [key]: e.target.checked },
                          })
                        }
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        title: 'Send Test Alert Email',
                        description: `Dispatches a test alert email immediately to ${alertConfig.recipients.join(', ')}.`,
                        confirmLabel: 'Send Test',
                        run: async () => {
                          const r = await fetch('/api/dev/observability/alerts/test-email', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ actor: actorName }),
                          });
                          const d = await r.json();
                          addToast(`Test email status: ${d?.alert?.emailStatus || 'sent'}.`, 'success');
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send Test Alert Email</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* System Change Alerts Inbox */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Major System Change Alerts ({alerts.length})
              </span>
              {unreadAlertCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAlertsRead()}
                  className="text-xs font-semibold text-[#2B4C9D] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {alerts.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">
                  No major system alerts logged yet.
                </p>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className={`px-4 py-3 text-xs space-y-0.5 ${a.read ? 'opacity-70' : 'bg-blue-50/30'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold uppercase text-[10px] ${a.severity === 'critical' ? 'text-rose-700' : a.severity === 'warning' ? 'text-amber-700' : 'text-[#2B4C9D]'}`}>
                          {a.severity}
                        </span>
                        <span className="font-bold text-slate-900">{a.title}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        Email: {a.emailStatus} &middot; {formatDateTimeMMDDYYYY(a.timestamp)}
                      </span>
                    </div>
                    <p className="text-slate-600">{a.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Active Sessions */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              <Users className="w-3.5 h-3.5" />
              <span>Live Active Sessions ({onlineSessions.length})</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                  <tr>
                    <th className="py-2 px-4">User</th>
                    <th className="py-2 px-4">Status</th>
                    <th className="py-2 px-4">Current Tab</th>
                    <th className="py-2 px-4 text-right">Session Duration</th>
                    <th className="py-2 px-4 text-right">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {onlineSessions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">No active heartbeat sessions.</td>
                    </tr>
                  ) : (
                    onlineSessions.map((s) => (
                      <tr key={s.sessionId}>
                        <td className="py-2 px-4">
                          <div className="font-semibold text-slate-900">{s.name}</div>
                          <div className="text-[11px] text-slate-400">{s.email} &middot; {s.role}</div>
                        </td>
                        <td className={`py-2 px-4 font-bold ${s.status === 'Online' ? 'text-emerald-700' : s.status === 'Idle' ? 'text-amber-700' : 'text-slate-400'}`}>
                          {s.status}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-600">{s.currentTab || '—'}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                          {s.sessionDurationMinutes} min
                        </td>
                        <td className="py-2 px-4 text-right font-mono text-slate-400">{s.ip || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Confirmation Modal for Safe Diagnostic Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${confirmAction.danger ? 'text-rose-600' : 'text-[#2B4C9D]'}`} />
              <div>
                <h3 className="text-sm font-bold text-slate-900">{confirmAction.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{confirmAction.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                disabled={isRunningAction}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirm()}
                disabled={isRunningAction}
                className={`px-4 py-2 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  confirmAction.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#2B4C9D] hover:bg-[#203a7a]'
                }`}
              >
                {isRunningAction ? 'Running...' : confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default DeveloperSystemDashboard;
