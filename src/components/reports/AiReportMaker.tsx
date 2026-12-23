import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sparkles,
  Download,
  FileText,
  Save,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  TrendingUp,
  History,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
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
  exportAnalyticsToWord,
} from '../../services/reportDocExport';
import { formatDateTimeMMDDYYYY } from '../../utils/dateFormat';

export const AiReportMaker: React.FC = () => {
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
  const [reportTitle, setReportTitle] = useState('CREDORA AI Executive Report');

  const [notes, setNotes] = useState<UnifiedNoteItem[]>([]);
  const [persistedEvents, setPersistedEvents] = useState<ActivityEventRecord[]>([]);
  const [savedReports, setSavedReports] = useState<SavedAnalyticsMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [n, ev, saved] = await Promise.all([
        fetchNotes(),
        fetchActivityEvents(),
        fetchSavedAnalyticsMetadata('ai_report'),
      ]);
      setNotes(n);
      setPersistedEvents(ev);
      setSavedReports(saved);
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

  const analytics = useMemo(
    () =>
      runLocalPeriodAnalytics({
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
      }),
    [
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
    ]
  );

  const handleSaveMetadata = async () => {
    setIsSaving(true);
    try {
      const saved = await saveAnalyticsMetadata({
        kind: 'ai_report',
        periodMode,
        startDate: analytics.bounds.startKey,
        endDate: analytics.bounds.endKey,
        title: `${reportTitle.trim() || 'AI Executive Report'} — ${analytics.bounds.label}`,
        summarySnapshot: analytics.executiveSummary,
        metricsJson: analytics.kpis,
        createdBy: currentAccount?.name || 'CREDORA User',
        createdByEmail: currentAccount?.email,
      });
      setSavedReports((prev) => [saved, ...prev]);
      addToast('AI Report metadata saved to Supabase.', 'success');
    } catch {
      addToast('Failed saving report metadata.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2B4C9D]" />
              <span>AI Report Maker</span>
            </h3>
            <p className="text-xs text-slate-500">
              Weekly &amp; Monthly executive reports focused strictly on insurance payers and which clinical staff are getting credentialed on each plan, with PDF and Word exports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              onClick={handleSaveMetadata}
              disabled={isSaving}
              className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-slate-500" />
              <span>{isSaving ? 'Saving...' : 'Save Metadata'}</span>
            </button>
            <button
              type="button"
              onClick={() => exportAnalyticsToWord(analytics, `${reportTitle} — ${analytics.bounds.label}`)}
              className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Export Word</span>
            </button>
            <button
              type="button"
              onClick={() => exportAnalyticsToPdf(analytics, `${reportTitle} — ${analytics.bounds.label}`, 'ai_report')}
              className="h-9 px-3.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              {(['week', 'month', 'day', 'year', 'custom'] as AnalyticsPeriodMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPeriodMode(m)}
                  className={`px-3 py-1 rounded-md capitalize cursor-pointer ${
                    periodMode === m ? 'bg-white text-[#2B4C9D] font-bold shadow-2xs' : 'text-slate-600'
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
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            )}
            {periodMode === 'month' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              />
            )}
            {periodMode === 'year' && (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
              >
                {[2024, 2025, 2026, 2027].map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            )}
            {periodMode === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
            )}
          </div>

          <input
            type="text"
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            placeholder="Report title..."
            className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
          />
        </div>
      </div>

      {/* Report Document Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="border-b-2 border-[#2B4C9D] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#2B4C9D]">AI Report Preview</p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">{reportTitle}</h2>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 sm:text-right">
            <div>Period: {analytics.bounds.label}</div>
            <div>Generated: {new Date(analytics.generatedAt).toLocaleString()}</div>
          </div>
        </div>

        {/* Executive Summary — Insurance & Clinical Staff Focus */}
        <section className="space-y-1.5 bg-blue-50/60 border border-blue-200/80 border-l-4 border-l-[#2B4C9D] rounded-lg p-4">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#2B4C9D]">Executive Summary (Insurance &amp; Clinical Staff)</h4>
          <p className="text-sm text-slate-800 leading-relaxed">{analytics.executiveSummary}</p>
        </section>

        {/* Insurance KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Insurance Payers', val: analytics.insuranceRoster.length, accent: 'text-[#2B4C9D]' },
            { label: 'Staff Credentialing', val: new Set(analytics.insuranceRoster.flatMap((r) => [...r.approvedStaff, ...r.pendingStaff, ...r.overdueStaff])).size, accent: 'text-slate-900' },
            { label: 'Approved / Effective', val: analytics.kpis.approvedRecords, accent: 'text-emerald-700' },
            { label: 'Pending / In Progress', val: analytics.insuranceRoster.reduce((sum, r) => sum + r.pendingStaff.length, 0), accent: 'text-amber-700' },
            { label: 'Overdue', val: analytics.kpis.overdueRecords, accent: 'text-rose-700' },
          ].map((item) => (
            <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div className="text-[10px] font-semibold uppercase text-slate-500">{item.label}</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${item.accent}`}>{item.val}</div>
            </div>
          ))}
        </div>

        {/* Insurance Credentialing Roster: Who Is Getting Credentialed on Each Payer */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
              Insurance Credentialing Roster — Clinical Staff by Payer
            </h4>
            <span className="text-[11px] font-mono text-slate-500">
              {analytics.insuranceRoster.length} active payer(s)
            </span>
          </div>

          {analytics.insuranceRoster.length === 0 ? (
            <div className="border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
              No active insurance credentialing assignments found for this period.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[760px]">
                <thead className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3.5">Insurance Payer</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3.5">Approved / Effective</th>
                    <th className="py-2.5 px-3.5">Pending / In Progress</th>
                    <th className="py-2.5 px-3.5">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.insuranceRoster.map((row) => (
                    <tr key={row.payerName} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3.5 font-bold text-slate-900 whitespace-nowrap">
                        {row.payerName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-700">
                        {row.totalStaff}
                      </td>
                      <td className="py-3 px-3.5 text-emerald-800">
                        {row.approvedStaff.length > 0 ? row.approvedStaff.join(', ') : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3 px-3.5 text-amber-800">
                        {row.pendingStaff.length > 0 ? row.pendingStaff.join(', ') : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-3 px-3.5 text-rose-700 font-medium">
                        {row.overdueStaff.length > 0 ? row.overdueStaff.join(', ') : <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Embedded Visual Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Staff Credentialing Volume by Insurance Payer</span>
            </h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.insuranceRoster.slice(0, 8).map((r) => ({ name: r.payerName, count: r.totalStaff }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Clinicians" fill="#2B4C9D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-700">Clinical Staff Designations</h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.breakdowns.byDesignation}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Staff" fill="#0284C7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Key Findings, Bottlenecks, Recommendations */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-800 flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Key Findings &amp; Trends</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.keyFindings.map((f, i) => (
                <li key={i}>&bull; {f}</li>
              ))}
            </ul>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-800 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Operational Bottlenecks</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.bottlenecks.map((b, i) => (
                <li key={i}>&bull; {b}</li>
              ))}
            </ul>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-800">Observations</h4>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.observations.map((o, i) => (
                <li key={i}>&bull; {o}</li>
              ))}
            </ul>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase text-slate-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Recommendations</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {analytics.recommendations.map((r, i) => (
                <li key={i}>&bull; {r}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Saved Reports History */}
      {savedReports.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span>Saved AI Report Metadata ({savedReports.length})</span>
          </h4>
          <div className="divide-y divide-slate-100">
            {savedReports.slice(0, 6).map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between text-xs">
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
  );
};

export default AiReportMaker;
