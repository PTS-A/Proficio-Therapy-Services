import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Download,
  Image as ImageIcon,
  Save,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  History,
  Lightbulb,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useCredentialing } from '../../context/CredentialingContext';
import { canViewProvider } from '../../utils/rbac';
import {
  fetchNotes,
  fetchActivityEvents,
  fetchSavedAnalyticsMetadata,
  saveAnalyticsMetadata,
  buildUnifiedComments,
  buildUnifiedActivities,
  UnifiedNoteItem,
  ActivityEventRecord,
  SavedAnalyticsMetadata,
} from '../../services/unifiedDataService';
import {
  runLocalPeriodAnalytics,
  AnalyticsPeriodMode,
} from '../../services/aiAnalyticsEngine';
import {
  exportAnalyticsToPdf,
  exportInfographicToPng,
} from '../../services/reportDocExport';
import { formatDateTimeMMDDYYYY } from '../../utils/dateFormat';

const PIE_COLORS = ['#10B981', '#F59E0B', '#F43F5E'];
const ENTITY_COLORS = ['#2B4C9D', '#4F46E5', '#0EA5E9', '#14B8A6', '#8B5CF6', '#EC4899'];
const PAYER_COLORS = ['#0284C7', '#0D9488', '#6366F1', '#10B981', '#F59E0B', '#E11D48', '#7C3AED', '#2563EB'];

export const InfographicPageView: React.FC = () => {
  const { providers, records, entities, payers, locations, currentAccount, addToast } = useCredentialing();

  const today = new Date();
  const defaultDay = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const defaultMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const defaultYear = String(today.getFullYear());

  const [periodMode, setPeriodMode] = useState<AnalyticsPeriodMode>('month');
  const [selectedDay, setSelectedDay] = useState(defaultDay);
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [customStart, setCustomStart] = useState(`${defaultMonth}-01`);
  const [customEnd, setCustomEnd] = useState(defaultDay);

  const [notes, setNotes] = useState<UnifiedNoteItem[]>([]);
  const [persistedEvents, setPersistedEvents] = useState<ActivityEventRecord[]>([]);
  const [savedSnapshots, setSavedSnapshots] = useState<SavedAnalyticsMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [n, ev, snaps] = await Promise.all([
        fetchNotes(),
        fetchActivityEvents(),
        fetchSavedAnalyticsMetadata('infographic'),
      ]);
      setNotes(n);
      setPersistedEvents(ev);
      setSavedSnapshots(snaps);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const authorizedProviders = useMemo(
    () => (providers || []).filter((p) => canViewProvider(currentAccount, p)),
    [providers, currentAccount]
  );

  const unifiedComments = useMemo(
    () =>
      buildUnifiedComments({
        providers: authorizedProviders,
        records: records || [],
        entities: entities || [],
        payers: payers || [],
        locations: locations || [],
        notes,
      }),
    [authorizedProviders, records, entities, payers, locations, notes]
  );

  const unifiedActivities = useMemo(
    () =>
      buildUnifiedActivities({
        providers: authorizedProviders,
        records: records || [],
        entities: entities || [],
        payers: payers || [],
        locations: locations || [],
        notes,
        persistedEvents,
        comments: unifiedComments,
      }),
    [authorizedProviders, records, entities, payers, locations, notes, persistedEvents, unifiedComments]
  );

  // Automatically regenerates strictly from Notes + Summarized Written Comments
  const analytics = useMemo(() => {
    return runLocalPeriodAnalytics({
      selection: {
        mode: periodMode,
        day: selectedDay,
        month: selectedMonth,
        year: selectedYear,
        startDate: customStart,
        endDate: customEnd,
      },
      providers: authorizedProviders,
      records: records || [],
      entities: entities || [],
      payers: payers || [],
      activities: [],
      comments: unifiedComments,
      notes,
    });
  }, [
    periodMode,
    selectedDay,
    selectedMonth,
    selectedYear,
    customStart,
    customEnd,
    authorizedProviders,
    records,
    entities,
    payers,
    unifiedComments,
    notes,
  ]);

  const handleSaveSnapshot = async () => {
    setIsSavingMeta(true);
    try {
      const saved = await saveAnalyticsMetadata({
        kind: 'infographic',
        periodMode,
        startDate: analytics.bounds.startKey,
        endDate: analytics.bounds.endKey,
        title: `AI Infographic — ${analytics.bounds.label}`,
        summarySnapshot: analytics.executiveSummary,
        metricsJson: analytics.kpis,
        createdBy: currentAccount?.name || 'CREDORA User',
        createdByEmail: currentAccount?.email,
      });
      setSavedSnapshots((prev) => [saved, ...prev]);
      addToast('Infographic metadata snapshot saved to Supabase.', 'success');
    } catch {
      addToast('Could not save infographic snapshot.', 'error');
    } finally {
      setIsSavingMeta(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded-lg shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <span>Infographic Page</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded">
                <Sparkles className="w-3 h-3" />
                AI
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated strictly from Notes &amp; summarized written comments (not noisy audit events), with exportable PDF and image summaries.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            disabled={isSavingMeta}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span>{isSavingMeta ? 'Saving...' : 'Save Snapshot'}</span>
          </button>
          <button
            type="button"
            onClick={() => exportInfographicToPng(analytics, `CREDORA AI Infographic — ${analytics.bounds.label}`)}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#2B4C9D]" />
            <span>Export Image</span>
          </button>
          <button
            type="button"
            onClick={() => exportAnalyticsToPdf(analytics, `CREDORA AI Infographic — ${analytics.bounds.label}`, 'infographic')}
            className="h-9 px-3.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            {(['week', 'month', 'day', 'year', 'custom'] as AnalyticsPeriodMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPeriodMode(m)}
                className={`px-3 py-1.5 rounded-md capitalize cursor-pointer transition-colors ${
                  periodMode === m ? 'bg-white text-[#2B4C9D] font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'week' ? 'Weekly' : m === 'month' ? 'Monthly' : m}
              </button>
            ))}
          </div>

          {(periodMode === 'day' || periodMode === 'week') && (
            <input
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              title={periodMode === 'week' ? 'End date of 7-day weekly window' : 'Select day'}
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
            />
          )}
          {periodMode === 'month' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
            />
          )}
          {periodMode === 'year' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
            >
              {[2024, 2025, 2026, 2027].map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          )}
          {periodMode === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>
          )}
        </div>

        <span className="text-xs font-mono tabular-nums text-slate-500">
          Window: <strong className="text-slate-800">{analytics.bounds.label}</strong>
        </span>
      </div>

      {/* Infographic Canvas Preview */}
      <div className="space-y-5">
        {/* Vibrant Animated Executive Summary Banner */}
        <motion.div
          key={`sum-${analytics.bounds.label}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden bg-gradient-to-br from-[#1E3A8A] via-[#2B4C9D] to-indigo-700 text-white rounded-2xl p-6 shadow-md space-y-2"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full bg-cyan-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-12 w-40 h-40 rounded-full bg-violet-400/20 blur-2xl" />
          <div className="relative flex items-center gap-2 text-xs font-bold text-cyan-200 uppercase tracking-wider">
            <Sparkles className="w-4 h-4 animate-pulse" />
            <span>AI Infographic Snapshot &bull; {analytics.bounds.label}</span>
          </div>
          <p className="relative text-sm sm:text-base text-white/95 leading-relaxed font-medium">
            {analytics.infographicSummary}
          </p>
        </motion.div>

        {/* Colorful Animated KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Notes + Comments', val: analytics.kpis.totalNotes + analytics.kpis.totalComments, bar: 'bg-gradient-to-r from-[#2B4C9D] to-indigo-500', text: 'text-[#2B4C9D]', bg: 'from-blue-50/80 to-white' },
            { label: 'Staff Comments', val: analytics.kpis.totalComments, bar: 'bg-gradient-to-r from-sky-500 to-cyan-400', text: 'text-sky-700', bg: 'from-sky-50/80 to-white' },
            { label: 'Notes Total', val: analytics.kpis.totalNotes, bar: 'bg-gradient-to-r from-violet-500 to-purple-500', text: 'text-violet-700', bg: 'from-violet-50/80 to-white' },
            { label: 'Notes Done', val: analytics.kpis.completedNotes, bar: 'bg-gradient-to-r from-emerald-500 to-teal-400', text: 'text-emerald-700', bg: 'from-emerald-50/80 to-white' },
            { label: 'Approved Recs', val: analytics.kpis.approvedRecords, bar: 'bg-gradient-to-r from-teal-500 to-emerald-500', text: 'text-teal-700', bg: 'from-teal-50/80 to-white' },
            { label: 'Overdue Recs', val: analytics.kpis.overdueRecords, bar: 'bg-gradient-to-r from-rose-500 to-orange-500', text: 'text-rose-700', bg: 'from-rose-50/80 to-white' },
          ].map((k, idx) => (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className={`bg-gradient-to-b ${k.bg} border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-shadow`}
            >
              <div className={`h-1.5 w-full ${k.bar}`} />
              <div className="px-4 py-3.5">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">{k.label}</p>
                <p className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${k.text}`}>{k.val}</p>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Animated Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.12 }}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
              <span>Notes &amp; Summarized Comments Trend</span>
            </h3>
            <div className="h-60">
              {analytics.trends.activityByDay.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No dated notes or comments in this period.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.trends.activityByDay}>
                    <defs>
                      <linearGradient id="notesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="commentsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748B" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#64748B" allowDecimals={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="activities" stroke="#4F46E5" strokeWidth={2.5} fill="url(#notesGrad)" name="Notes" isAnimationActive />
                    <Area type="monotone" dataKey="comments" stroke="#0891B2" strokeWidth={2.5} fill="url(#commentsGrad)" name="Comments" isAnimationActive />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.18 }}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
              <span>Notes: Completed vs Pending vs Overdue</span>
            </h3>
            <div className="h-60">
              {analytics.kpis.totalNotes === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No notes recorded in this period.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.trends.pendingVsCompleted}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={82}
                      paddingAngle={3}
                      label
                      isAnimationActive
                    >
                      {analytics.trends.pendingVsCompleted.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.24 }}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">Entity-Wise Breakdown</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.breakdowns.byEntity} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} isAnimationActive>
                    {analytics.breakdowns.byEntity.map((_, idx) => (
                      <Cell key={idx} fill={ENTITY_COLORS[idx % ENTITY_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.3 }}
            className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">Insurance Provider Breakdown</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.breakdowns.byPayer} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} isAnimationActive>
                    {analytics.breakdowns.byPayer.map((_, idx) => (
                      <Cell key={idx} fill={PAYER_COLORS[idx % PAYER_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </div>

        {/* Colorful Animated Highlights Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.25 }}
            whileHover={{ y: -2 }}
            className="bg-gradient-to-b from-amber-50/70 to-white border border-amber-200/80 border-t-4 border-t-amber-500 rounded-2xl p-5 shadow-xs space-y-2"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Bottlenecks &amp; Recurring Issues</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.bottlenecks.map((b, i) => (
                <li key={i} className="leading-relaxed">&bull; {b}</li>
              ))}
            </ul>
            {analytics.recurringIssues.length > 0 && (
              <div className="pt-2 border-t border-amber-200/60 space-y-1">
                {analytics.recurringIssues.slice(0, 4).map((r) => (
                  <div key={r.theme} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 font-medium">{r.theme}</span>
                    <span className="font-mono tabular-nums font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">{r.count}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.32 }}
            whileHover={{ y: -2 }}
            className="bg-gradient-to-b from-indigo-50/70 to-white border border-indigo-200/80 border-t-4 border-t-indigo-600 rounded-2xl p-5 shadow-xs space-y-2"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-900 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-indigo-600" />
              <span>Key Observations</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.observations.map((o, i) => (
                <li key={i} className="leading-relaxed">&bull; {o}</li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.39 }}
            whileHover={{ y: -2 }}
            className="bg-gradient-to-b from-emerald-50/70 to-white border border-emerald-200/80 border-t-4 border-t-emerald-600 rounded-2xl p-5 shadow-xs space-y-2"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Achievements</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.achievements.map((a, i) => (
                <li key={i} className="leading-relaxed">&bull; {a}</li>
              ))}
            </ul>
          </motion.div>
        </div>

        {/* Employee-Wise Breakdown Table */}
        {analytics.breakdowns.byEmployee.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-700">
              Employee-Wise Activity Breakdown
            </div>
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                <tr>
                  <th className="py-2 px-4">Employee</th>
                  <th className="py-2 px-4 text-right">Events</th>
                  <th className="py-2 px-4 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.breakdowns.byEmployee.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2 px-4 font-medium text-slate-800">{row.name}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">{row.count}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500">{row.sharePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Saved Snapshots History */}
        {savedSnapshots.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Saved Infographic Snapshots ({savedSnapshots.length})</span>
            </h3>
            <div className="divide-y divide-slate-100">
              {savedSnapshots.slice(0, 6).map((s) => (
                <div key={s.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">{s.title}</span>
                    <span className="text-slate-400 ml-2">by {s.createdBy || 'Team'}</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {formatDateTimeMMDDYYYY(s.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InfographicPageView;
