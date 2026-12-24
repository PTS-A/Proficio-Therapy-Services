import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Download,
  Image as ImageIcon,
  Save,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  History,
  UserPlus,
  Users,
  ShieldCheck,
  Filter,
  MessageSquareText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useCredentialing } from '../../context/CredentialingContext';
import { canViewProvider } from '../../utils/rbac';
import {
  fetchNotes,
  fetchSavedAnalyticsMetadata,
  saveAnalyticsMetadata,
  buildSystemWrittenCommentsOnly,
  summarizeCommentConcise,
  UnifiedNoteItem,
  SavedAnalyticsMetadata,
} from '../../services/unifiedDataService';
import {
  runLocalPeriodAnalytics,
  getCanonicalDesignation,
  AnalyticsPeriodMode,
} from '../../services/aiAnalyticsEngine';
import {
  exportAnalyticsToPdf,
  exportInfographicToPng,
} from '../../services/reportDocExport';
import { toComparableDateKey, formatDateMMDDYYYY, formatDateTimeMMDDYYYY } from '../../utils/dateFormat';

type SimpleStatusBucket = 'approved' | 'submitted' | 'pending' | 'overdue';

const STATUS_META: Record<SimpleStatusBucket, { label: string; color: string; badgeCls: string }> = {
  approved: {
    label: 'Approved / Effective',
    color: '#10B981',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  submitted: {
    label: 'Submitted',
    color: '#0EA5E9',
    badgeCls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  pending: {
    label: 'Pending / In Progress',
    color: '#F59E0B',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  overdue: {
    label: 'Overdue',
    color: '#F43F5E',
    badgeCls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

const PAYER_COLORS = ['#0284C7', '#0D9488', '#6366F1', '#10B981', '#F59E0B', '#E11D48', '#7C3AED', '#2563EB'];

function classifyStageBucket(stageRaw?: string | null, overdueFlag?: boolean): SimpleStatusBucket {
  const s = String(stageRaw || '').trim().toLowerCase();
  if (overdueFlag) return 'overdue';
  if (
    s.includes('approved') ||
    s.includes('linked') ||
    s.includes('effective') ||
    s.includes('complete') ||
    s === 'yes'
  ) {
    return 'approved';
  }
  if (s.includes('overdue') || s.includes('escalat') || s.includes('follow-up overdue')) {
    return 'overdue';
  }
  if (s.includes('submitted') || s.includes('sent')) {
    return 'submitted';
  }
  return 'pending';
}

interface ClinicianPayerChip {
  payerId: string;
  payerName: string;
  stageLabel: string;
  bucket: SimpleStatusBucket;
}

interface ClinicianCredentialingRow {
  providerId: string;
  name: string;
  designation: string;
  isNew: boolean;
  addedDateKey: string;
  insurances: ClinicianPayerChip[];
  latestUpdateText: string;
  latestUpdateAuthor: string;
  latestUpdateDate: string;
  latestUpdateTs: number;
  hasOverdue: boolean;
}

export const InfographicPageView: React.FC = () => {
  const { providers, records, entities, payers, currentAccount, addToast } = useCredentialing();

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
  const [selectedPayerId, setSelectedPayerId] = useState<string>('ALL');

  const [notes, setNotes] = useState<UnifiedNoteItem[]>([]);
  const [savedSnapshots, setSavedSnapshots] = useState<SavedAnalyticsMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [n, snaps] = await Promise.all([
        fetchNotes(),
        fetchSavedAnalyticsMetadata('infographic'),
      ]);
      setNotes(n);
      setSavedSnapshots(snaps);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const todayKey = useMemo(() => toComparableDateKey(new Date().toISOString()) || defaultDay, [defaultDay]);

  const authorizedProviders = useMemo(
    () => (providers || []).filter((p) => canViewProvider(currentAccount, p)),
    [providers, currentAccount]
  );

  const payerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const py of payers || []) map.set(py.id, py.name);
    return map;
  }, [payers]);

  const selectedPayerName = selectedPayerId === 'ALL' ? '' : payerNameById.get(selectedPayerId) || '';

  // Real written comments from Employee 360 & Tracker comments tabs ONLY
  const writtenComments = useMemo(
    () =>
      buildSystemWrittenCommentsOnly({
        providers: authorizedProviders,
        records: records || [],
        entities: entities || [],
        payers: payers || [],
      }),
    [authorizedProviders, records, entities, payers]
  );

  // Filter records & notes by Insurance selection
  const filteredRecords = useMemo(() => {
    const all = records || [];
    const authIds = new Set(authorizedProviders.map((p) => p.id));
    return all.filter((r) => {
      if (r.providerId && !authIds.has(r.providerId)) return false;
      if (selectedPayerId !== 'ALL' && r.payerId !== selectedPayerId) return false;
      return true;
    });
  }, [records, authorizedProviders, selectedPayerId]);

  const filteredNotes = useMemo(() => {
    if (selectedPayerId === 'ALL') return notes;
    return notes.filter((n) => {
      const matchesPayer = n.assignments.some(
        (a) => a.targetType === 'payer' && (a.targetId === selectedPayerId || a.targetLabel === selectedPayerName)
      );
      return matchesPayer;
    });
  }, [notes, selectedPayerId, selectedPayerName]);

  const filteredComments = useMemo(() => {
    if (selectedPayerId === 'ALL') return writtenComments;
    return writtenComments.filter((c) => c.payerId === selectedPayerId || c.payerName === selectedPayerName);
  }, [writtenComments, selectedPayerId, selectedPayerName]);

  const filteredPayers = useMemo(() => {
    if (selectedPayerId === 'ALL') return payers || [];
    return (payers || []).filter((py) => py.id === selectedPayerId);
  }, [payers, selectedPayerId]);

  // Period analytics engine (used for date bounds, PDF/PNG exports, and snapshots)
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
      records: filteredRecords,
      entities: entities || [],
      payers: filteredPayers,
      activities: [],
      comments: filteredComments,
      notes: filteredNotes,
    });
  }, [
    periodMode,
    selectedDay,
    selectedMonth,
    selectedYear,
    customStart,
    customEnd,
    authorizedProviders,
    filteredRecords,
    entities,
    filteredPayers,
    filteredComments,
    filteredNotes,
  ]);

  const { startKey, endKey } = analytics.bounds;

  // Build simple clinician -> insurances + status + latest written update summary
  const summaryView = useMemo(() => {
    const provMap = new Map<string, typeof authorizedProviders[number]>();
    for (const p of authorizedProviders) provMap.set(p.id, p);

    const rowMap = new Map<string, ClinicianCredentialingRow>();
    const ensureRow = (providerId: string): ClinicianCredentialingRow | null => {
      const existing = rowMap.get(providerId);
      if (existing) return existing;
      const p = provMap.get(providerId);
      if (!p) return null;
      const addedKey = toComparableDateKey(p.createdAt || p.startDate) || '';
      const isNew = Boolean(addedKey && addedKey >= startKey && addedKey <= endKey);
      const row: ClinicianCredentialingRow = {
        providerId,
        name: p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Clinician',
        designation: getCanonicalDesignation(p),
        isNew,
        addedDateKey: addedKey,
        insurances: [],
        latestUpdateText: '',
        latestUpdateAuthor: '',
        latestUpdateDate: '',
        latestUpdateTs: 0,
        hasOverdue: false,
      };
      rowMap.set(providerId, row);
      return row;
    };

    const addInsuranceChip = (row: ClinicianCredentialingRow, chip: ClinicianPayerChip) => {
      const idx = row.insurances.findIndex((i) => i.payerId === chip.payerId);
      if (idx >= 0) {
        // Keep the most actionable/recent status if duplicate payer entry exists
        const priority: Record<SimpleStatusBucket, number> = {
          overdue: 0,
          pending: 1,
          submitted: 2,
          approved: 3,
        };
        if (priority[chip.bucket] < priority[row.insurances[idx].bucket]) {
          row.insurances[idx] = chip;
        }
      } else {
        row.insurances.push(chip);
      }
      if (chip.bucket === 'overdue') row.hasOverdue = true;
    };

    // 1. Add credentialing records matching the insurance filter (and check overdue)
    for (const r of filteredRecords) {
      if (!r.providerId) continue;
      const row = ensureRow(r.providerId);
      if (!row) continue;
      const pyName = payerNameById.get(r.payerId) || r.payerId || 'Insurance';
      const dueKey = toComparableDateKey(r.nextFollowUpDate);
      const stageLower = String(r.stage || '').toLowerCase();
      const isDone = stageLower.includes('approved') || stageLower.includes('linked') || stageLower.includes('effective');
      const isOverdue = Boolean(!isDone && dueKey && dueKey < todayKey);
      const bucket = classifyStageBucket(r.stage, isOverdue);
      addInsuranceChip(row, {
        payerId: r.payerId || pyName,
        payerName: pyName,
        stageLabel: r.stage || STATUS_META[bucket].label,
        bucket,
      });
    }

    // 2. Include payerEnrollments from provider profiles so nobody being credentialed is missed
    for (const p of authorizedProviders) {
      const enrollments = p.payerEnrollments || [];
      for (const enr of enrollments) {
        const pyId = enr.payerId || enr.payerName || '';
        if (!pyId) continue;
        if (selectedPayerId !== 'ALL' && enr.payerId !== selectedPayerId && enr.payerName !== selectedPayerName) {
          continue;
        }
        const rawStatus = String(enr.status || enr.enrollmentStatus || '').trim();
        if (!rawStatus || rawStatus.toLowerCase() === 'not applicable' || rawStatus.toLowerCase() === 'n/a') continue;
        const row = ensureRow(p.id);
        if (!row) continue;
        const pyName = enr.payerName || payerNameById.get(enr.payerId || '') || pyId;
        const bucket = classifyStageBucket(rawStatus, false);
        addInsuranceChip(row, {
          payerId: enr.payerId || pyName,
          payerName: pyName,
          stageLabel: rawStatus,
          bucket,
        });
      }
    }

    // 3. Also ensure newly added people in the selected date range appear when viewing All Insurances
    const newPeopleAdded: Array<{
      id: string;
      name: string;
      designation: string;
      addedDateKey: string;
      insurances: string[];
    }> = [];

    for (const p of authorizedProviders) {
      const addedKey = toComparableDateKey(p.createdAt || p.startDate) || '';
      if (!addedKey || addedKey < startKey || addedKey > endKey) continue;
      if (selectedPayerId !== 'ALL' && !rowMap.has(p.id)) continue;
      const row = ensureRow(p.id);
      if (row) {
        newPeopleAdded.push({
          id: p.id,
          name: row.name,
          designation: row.designation,
          addedDateKey: addedKey,
          insurances: row.insurances.map((i) => i.payerName),
        });
      }
    }

    // 4. Attach latest concise written staff comment (what is happening) to each clinician row
    for (const c of writtenComments) {
      if (!c.employeeId) continue;
      if (selectedPayerId !== 'ALL' && c.payerId && c.payerId !== selectedPayerId) continue;
      const row = rowMap.get(c.employeeId);
      if (!row) continue;
      const ts = Date.parse(c.timestampIso) || 0;
      if (ts >= row.latestUpdateTs) {
        row.latestUpdateTs = ts;
        row.latestUpdateText = summarizeCommentConcise(c.content, 130);
        row.latestUpdateAuthor = c.authorName;
        row.latestUpdateDate = formatDateMMDDYYYY(c.timestampIso);
      }
    }

    // Also check Notes assigned directly to employees
    for (const n of notes) {
      const ts = Date.parse(n.updatedAt || n.createdAt) || 0;
      for (const a of n.assignments) {
        if (a.targetType !== 'employee') continue;
        const row = rowMap.get(a.targetId);
        if (!row) continue;
        if (ts > row.latestUpdateTs) {
          row.latestUpdateTs = ts;
          row.latestUpdateText = summarizeCommentConcise(
            `${n.title}${n.description ? ` — ${n.description}` : ''}`,
            130
          );
          row.latestUpdateAuthor = n.createdByName || 'Credentialing Team';
          row.latestUpdateDate = formatDateMMDDYYYY(n.updatedAt || n.createdAt);
        }
      }
    }

    const rows = Array.from(rowMap.values()).sort((a, b) => {
      if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
      if (a.hasOverdue !== b.hasOverdue) return a.hasOverdue ? -1 : 1;
      if (b.insurances.length !== a.insurances.length) return b.insurances.length - a.insurances.length;
      return a.name.localeCompare(b.name);
    });

    // Aggregate status counts across clinician-insurance items
    let approvedCount = 0;
    let submittedCount = 0;
    let pendingCount = 0;
    let overdueCount = 0;
    const payerCountMap = new Map<string, number>();

    for (const row of rows) {
      for (const chip of row.insurances) {
        payerCountMap.set(chip.payerName, (payerCountMap.get(chip.payerName) || 0) + 1);
        if (chip.bucket === 'approved') approvedCount++;
        else if (chip.bucket === 'submitted') submittedCount++;
        else if (chip.bucket === 'overdue') overdueCount++;
        else pendingCount++;
      }
    }

    const statusPieData = [
      { name: 'Approved / Effective', value: approvedCount, color: STATUS_META.approved.color },
      { name: 'Submitted', value: submittedCount, color: STATUS_META.submitted.color },
      { name: 'Pending / In Progress', value: pendingCount, color: STATUS_META.pending.color },
      { name: 'Overdue', value: overdueCount, color: STATUS_META.overdue.color },
    ].filter((d) => d.value > 0);

    const payerBarData = Array.from(payerCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const scopeLabel = selectedPayerId === 'ALL' ? 'all insurances' : selectedPayerName;
    const heroHeadline = `For ${analytics.bounds.label} (${scopeLabel}): ${newPeopleAdded.length} new ${
      newPeopleAdded.length === 1 ? 'person' : 'people'
    } added and ${rows.length} ${rows.length === 1 ? 'person' : 'people'} credentialing across ${
      payerCountMap.size
    } ${payerCountMap.size === 1 ? 'insurance' : 'insurances'} — ${approvedCount} approved, ${submittedCount} submitted, ${pendingCount} pending/in progress, and ${overdueCount} overdue.`;

    return {
      newPeopleAdded: newPeopleAdded.sort((a, b) => b.addedDateKey.localeCompare(a.addedDateKey)),
      rows,
      uniquePayersCount: payerCountMap.size,
      approvedCount,
      submittedCount,
      pendingCount,
      overdueCount,
      statusPieData,
      payerBarData,
      heroHeadline,
    };
  }, [
    authorizedProviders,
    filteredRecords,
    writtenComments,
    notes,
    payerNameById,
    selectedPayerId,
    selectedPayerName,
    startKey,
    endKey,
    todayKey,
    analytics.bounds.label,
  ]);

  const handleSaveSnapshot = async () => {
    setIsSavingMeta(true);
    try {
      const filterSuffix = selectedPayerId === 'ALL' ? '' : ` (${selectedPayerName})`;
      const saved = await saveAnalyticsMetadata({
        kind: 'infographic',
        periodMode,
        startDate: analytics.bounds.startKey,
        endDate: analytics.bounds.endKey,
        title: `Infographic — ${analytics.bounds.label}${filterSuffix}`,
        summarySnapshot: summaryView.heroHeadline,
        metricsJson: {
          newPeopleAdded: summaryView.newPeopleAdded.length,
          peopleCredentialing: summaryView.rows.length,
          approved: summaryView.approvedCount,
          submitted: summaryView.submittedCount,
          pending: summaryView.pendingCount,
          overdue: summaryView.overdueCount,
          payerFilter: selectedPayerId === 'ALL' ? 'All Insurances' : selectedPayerName,
        },
        createdBy: currentAccount?.name || 'CREDORA User',
        createdByEmail: currentAccount?.email,
      });
      setSavedSnapshots((prev) => [saved, ...prev]);
      addToast('Infographic snapshot saved to Supabase.', 'success');
    } catch {
      addToast('Could not save infographic snapshot.', 'error');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const exportTitle = `CREDORA Infographic — ${analytics.bounds.label}${
    selectedPayerId === 'ALL' ? '' : ` (${selectedPayerName})`
  }`;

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
              <span>Infographic</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded">
                <Sparkles className="w-3 h-3" />
                Live View
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Simple snapshot of new people added, who is getting credentialed with which insurances, what is happening, and current status.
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
            onClick={() => exportInfographicToPng(analytics, exportTitle)}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#2B4C9D]" />
            <span>Export Image</span>
          </button>
          <button
            type="button"
            onClick={() => exportAnalyticsToPdf(analytics, exportTitle, 'infographic')}
            className="h-9 px-3.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Filters Bar: Date + Insurance */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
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

        {/* Insurance Filter Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          <Filter className="w-3.5 h-3.5 text-[#2B4C9D]" />
          <label htmlFor="infographic-payer-filter" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
            Insurance:
          </label>
          <select
            id="infographic-payer-filter"
            value={selectedPayerId}
            onChange={(e) => setSelectedPayerId(e.target.value)}
            className="h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 max-w-[260px]"
          >
            <option value="ALL">All Insurances ({(payers || []).length})</option>
            {(payers || [])
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((py) => (
                <option key={py.id} value={py.id}>
                  {py.name}
                </option>
              ))}
          </select>
          {selectedPayerId !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedPayerId('ALL')}
              className="text-[11px] font-semibold text-[#2B4C9D] hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Vibrant Animated Summary Hero Banner */}
      <motion.div
        key={`hero-${analytics.bounds.label}-${selectedPayerId}`}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden bg-gradient-to-br from-[#1E3A8A] via-[#2B4C9D] to-indigo-700 text-white rounded-2xl p-6 shadow-md space-y-2"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="pointer-events-none absolute -left-8 -bottom-12 w-40 h-40 rounded-full bg-violet-400/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-2 text-xs font-bold text-cyan-200 uppercase tracking-wider">
          <Sparkles className="w-4 h-4 animate-pulse" />
          <span>
            Credentialing Snapshot &bull; {analytics.bounds.label}
            {selectedPayerId !== 'ALL' ? ` • ${selectedPayerName}` : ''}
          </span>
        </div>
        <p className="relative text-sm sm:text-base text-white/95 leading-relaxed font-medium">
          {summaryView.heroHeadline}
        </p>
      </motion.div>

      {/* Colorful Animated KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'New People Added',
            val: summaryView.newPeopleAdded.length,
            bar: 'bg-gradient-to-r from-emerald-500 to-cyan-400',
            text: 'text-emerald-700',
            bg: 'from-emerald-50/80 to-white',
          },
          {
            label: 'People Credentialing',
            val: summaryView.rows.length,
            bar: 'bg-gradient-to-r from-[#2B4C9D] to-indigo-500',
            text: 'text-[#2B4C9D]',
            bg: 'from-blue-50/80 to-white',
          },
          {
            label: 'Approved / Effective',
            val: summaryView.approvedCount,
            bar: 'bg-gradient-to-r from-teal-500 to-emerald-500',
            text: 'text-teal-700',
            bg: 'from-teal-50/80 to-white',
          },
          {
            label: 'Submitted',
            val: summaryView.submittedCount,
            bar: 'bg-gradient-to-r from-sky-500 to-blue-500',
            text: 'text-sky-700',
            bg: 'from-sky-50/80 to-white',
          },
          {
            label: 'Pending / In Progress',
            val: summaryView.pendingCount,
            bar: 'bg-gradient-to-r from-amber-500 to-orange-400',
            text: 'text-amber-700',
            bg: 'from-amber-50/80 to-white',
          },
          {
            label: 'Overdue',
            val: summaryView.overdueCount,
            bar: 'bg-gradient-to-r from-rose-500 to-pink-500',
            text: 'text-rose-700',
            bg: 'from-rose-50/80 to-white',
          },
        ].map((k, idx) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, delay: idx * 0.04 }}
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

      {/* New People Added Section */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="bg-gradient-to-r from-emerald-50/80 via-white to-cyan-50/60 border border-emerald-200/80 rounded-2xl p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
              <UserPlus className="w-4 h-4" />
            </span>
            <span>
              New People Added ({summaryView.newPeopleAdded.length})
            </span>
          </h2>
          <span className="text-[11px] font-mono text-slate-500">{analytics.bounds.label}</span>
        </div>

        {summaryView.newPeopleAdded.length === 0 ? (
          <p className="text-xs text-slate-500">
            No new people recorded in this date window{selectedPayerId !== 'ALL' ? ` for ${selectedPayerName}` : ''}.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {summaryView.newPeopleAdded.map((person) => (
              <div
                key={person.id}
                className="bg-white border border-emerald-200/70 rounded-xl px-3.5 py-2.5 flex flex-col gap-1 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">{person.name}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded shrink-0">
                    {person.designation}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="truncate">
                    {person.insurances.length > 0 ? person.insurances.join(', ') : 'No insurance linked yet'}
                  </span>
                  <span className="font-mono shrink-0">{formatDateMMDDYYYY(person.addedDateKey)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Main Simple View: Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.14 }}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
        >
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
            <span>Current Credentialing Status</span>
          </h3>
          <div className="h-60">
            {summaryView.statusPieData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No credentialing records match this filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summaryView.statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={84}
                    paddingAngle={3}
                    label
                    isAnimationActive
                  >
                    {summaryView.statusPieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold text-slate-600">
            {(['approved', 'submitted', 'pending', 'overdue'] as SimpleStatusBucket[]).map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_META[key].color }} />
                <span>{STATUS_META[key].label}</span>
              </span>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2 }}
          className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
        >
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-sky-50 text-sky-600">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
            <span>People per Insurance Provider</span>
          </h3>
          <div className="h-64">
            {summaryView.payerBarData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No insurance assignments match this filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summaryView.payerBarData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={135} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} isAnimationActive name="Clinicians">
                    {summaryView.payerBarData.map((_, idx) => (
                      <Cell key={idx} fill={PAYER_COLORS[idx % PAYER_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
      </div>

      {/* Main Scannable Roster: Who is Getting Credentialed, With Which Insurances, What Is Happening & Status */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.24 }}
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#2B4C9D]" />
            <span>Who Is Getting Credentialed &amp; What Is Happening ({summaryView.rows.length})</span>
          </h2>
          <span className="text-[11px] text-slate-500">
            Shows assigned insurances, current status, and latest written staff update
          </span>
        </div>

        {summaryView.rows.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No clinicians found matching the selected date window and insurance filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase bg-white">
                <tr>
                  <th className="py-2.5 px-5 min-w-[200px]">Person</th>
                  <th className="py-2.5 px-5 min-w-[260px]">Insurances &amp; Status</th>
                  <th className="py-2.5 px-5 min-w-[280px]">What Is Happening (Latest Update)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summaryView.rows.map((row) => (
                  <tr key={row.providerId} className="hover:bg-slate-50/70 transition-colors align-top">
                    <td className="py-3.5 px-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{row.name}</span>
                        {row.isNew && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                            NEW
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-[#2B4C9D]">{row.designation}</span>
                        {row.addedDateKey && (
                          <span className="font-mono">&bull; Added {formatDateMMDDYYYY(row.addedDateKey)}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-5">
                      {row.insurances.length === 0 ? (
                        <span className="text-[11px] text-slate-400">No insurance assigned yet</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {row.insurances.map((chip) => (
                            <span
                              key={`${row.providerId}-${chip.payerId}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold border rounded-md ${STATUS_META[chip.bucket].badgeCls}`}
                            >
                              <span className="font-bold">{chip.payerName}</span>
                              <span className="opacity-75">&bull; {chip.stageLabel}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-5">
                      {row.latestUpdateText ? (
                        <div className="space-y-0.5">
                          <p className="text-slate-700 leading-relaxed flex items-start gap-1.5">
                            <MessageSquareText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{row.latestUpdateText}</span>
                          </p>
                          <p className="text-[10px] text-slate-400 pl-5">
                            {row.latestUpdateAuthor}
                            {row.latestUpdateDate ? ` • ${row.latestUpdateDate}` : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">No written update yet</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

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
  );
};

export default InfographicPageView;
