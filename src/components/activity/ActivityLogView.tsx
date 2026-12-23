import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity,
  Search,
  RotateCcw,
  ArrowUpDown,
  ExternalLink,
  RefreshCw,
  Clock,
  Building2,
  Users,
  CreditCard,
  Filter,
} from 'lucide-react';
import { useCredentialing } from '../../context/CredentialingContext';
import { canAccessTab, canViewProvider } from '../../utils/rbac';
import { toComparableDateKey } from '../../utils/dateFormat';
import {
  fetchNotes,
  fetchActivityEvents,
  buildUnifiedActivities,
  UnifiedNoteItem,
  ActivityEventRecord,
  UnifiedActivityItem,
} from '../../services/unifiedDataService';

interface ActivityLogViewProps {
  onNavigateToProvider?: (providerId: string) => void;
  onNavigateToRecord?: (recordId: string) => void;
  onNavigateToPayer?: (payerId: string) => void;
  onNavigateToEntity?: () => void;
  onNavigateToNotes?: () => void;
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  onNavigateToProvider,
  onNavigateToRecord,
  onNavigateToPayer,
  onNavigateToEntity,
  onNavigateToNotes,
}) => {
  const { providers, records, entities, payers, locations, currentAccount } = useCredentialing();

  const [notes, setNotes] = useState<UnifiedNoteItem[]>([]);
  const [persistedEvents, setPersistedEvents] = useState<ActivityEventRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [payerFilter, setPayerFilter] = useState('ALL');
  const [activityTypeFilter, setActivityTypeFilter] = useState('ALL');
  const [authorFilter, setAuthorFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedNotes, fetchedEvents] = await Promise.all([
        fetchNotes(),
        fetchActivityEvents(),
      ]);
      setNotes(fetchedNotes);
      setPersistedEvents(fetchedEvents);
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

  const allActivities: UnifiedActivityItem[] = useMemo(() => {
    return buildUnifiedActivities({
      providers: authorizedProviders,
      records: records || [],
      entities: entities || [],
      payers: payers || [],
      locations: locations || [],
      notes,
      persistedEvents,
    });
  }, [authorizedProviders, records, entities, payers, locations, notes, persistedEvents]);

  const activityTypeOptions = useMemo(() => {
    return Array.from(new Set(allActivities.map((a) => a.activityType).filter(Boolean))).sort();
  }, [allActivities]);

  const authorOptions = useMemo(() => {
    return Array.from(new Set(allActivities.map((a) => a.authorName).filter(Boolean))).sort();
  }, [allActivities]);

  const filteredActivities = useMemo(() => {
    const startKey = startDate ? toComparableDateKey(startDate) : null;
    const endKey = endDate ? toComparableDateKey(endDate) : null;
    const q = searchQuery.trim().toLowerCase();

    const list = allActivities.filter((item) => {
      if (employeeFilter !== 'ALL' && item.employeeId !== employeeFilter) return false;
      if (entityFilter !== 'ALL') {
        const norm = (id?: string) => (!id ? '' : id === 'ent-2' ? 'ent-pstg-inc' : id);
        if (norm(item.entityId) !== norm(entityFilter)) return false;
      }
      if (payerFilter !== 'ALL' && item.payerId !== payerFilter) return false;
      if (activityTypeFilter !== 'ALL' && item.activityType !== activityTypeFilter) return false;
      if (authorFilter !== 'ALL' && item.authorName !== authorFilter) return false;

      if (startKey || endKey) {
        const itemKey = toComparableDateKey(item.timestampIso);
        if (!itemKey) return false;
        if (startKey && itemKey < startKey) return false;
        if (endKey && itemKey > endKey) return false;
      }

      if (q) {
        const haystack = [
          item.description,
          item.employeeName,
          item.entityName,
          item.payerName,
          item.moduleSource,
          item.authorName,
          item.activityType,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const diff = Date.parse(b.timestampIso) - Date.parse(a.timestampIso);
      return sortOrder === 'desc' ? diff : -diff;
    });
  }, [
    allActivities,
    employeeFilter,
    entityFilter,
    payerFilter,
    activityTypeFilter,
    authorFilter,
    startDate,
    endDate,
    searchQuery,
    sortOrder,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    employeeFilter !== 'ALL' ||
    entityFilter !== 'ALL' ||
    payerFilter !== 'ALL' ||
    activityTypeFilter !== 'ALL' ||
    authorFilter !== 'ALL' ||
    startDate !== '' ||
    endDate !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setEmployeeFilter('ALL');
    setEntityFilter('ALL');
    setPayerFilter('ALL');
    setActivityTypeFilter('ALL');
    setAuthorFilter('ALL');
    setStartDate('');
    setEndDate('');
  };

  const canOpenTarget = (item: UnifiedActivityItem): boolean => {
    if (!item.recordRefType || !item.recordRefId) return false;
    if (item.recordRefType === 'provider') return canAccessTab(currentAccount, 'providers');
    if (item.recordRefType === 'record') return canAccessTab(currentAccount, 'tracker');
    if (item.recordRefType === 'payer') return canAccessTab(currentAccount, 'payers');
    if (item.recordRefType === 'entity') return canAccessTab(currentAccount, 'entities');
    if (item.recordRefType === 'note') return canAccessTab(currentAccount, 'notes');
    return false;
  };

  const handleOpenTarget = (item: UnifiedActivityItem) => {
    if (!item.recordRefType || !item.recordRefId) return;
    if (item.recordRefType === 'provider') onNavigateToProvider?.(item.recordRefId);
    else if (item.recordRefType === 'record') onNavigateToRecord?.(item.recordRefId);
    else if (item.recordRefType === 'payer') onNavigateToPayer?.(item.recordRefId);
    else if (item.recordRefType === 'entity') onNavigateToEntity?.();
    else if (item.recordRefType === 'note') onNavigateToNotes?.();
  };

  const getActivityAccent = (type: string): string => {
    const t = type.toLowerCase();
    if (t.includes('delete')) return 'text-rose-700 bg-rose-50 border-rose-200';
    if (t.includes('complete') || t.includes('approve')) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (t.includes('reminder') || t.includes('escalat')) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-[#2B4C9D] bg-blue-50 border-blue-200';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded-lg shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Activity Log</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Central chronological record of all comments, edits, credentialing updates, notes, and reminder dispatches across CREDORA.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 px-3 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Activities</p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">{allActivities.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Matching View</p>
          <p className="text-xl font-bold text-[#2B4C9D] font-mono tabular-nums mt-0.5">{filteredActivities.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Activity Types</p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">{activityTypeOptions.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Active Contributors</p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">{authorOptions.length}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search activity description, employee, module, author..."
              className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Employees ({authorizedProviders.length})</option>
            {authorizedProviders.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName || `${p.firstName} ${p.lastName}`}
              </option>
            ))}
          </select>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Entities ({entities.length})</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.dba || e.legalName}
              </option>
            ))}
          </select>

          <select
            value={payerFilter}
            onChange={(e) => setPayerFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Insurance Providers ({payers.length})</option>
            {payers.map((py) => (
              <option key={py.id} value={py.id}>
                {py.name}
              </option>
            ))}
          </select>

          <select
            value={activityTypeFilter}
            onChange={(e) => setActivityTypeFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Activity Types</option>
            {activityTypeOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={authorFilter}
            onChange={(e) => setAuthorFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Authors</option>
            {authorOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="w-1/2 h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 font-mono"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="w-1/2 h-9 px-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 font-mono"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>
              Showing <strong className="text-slate-800 font-mono tabular-nums">{filteredActivities.length}</strong> of{' '}
              <strong className="text-slate-800 font-mono tabular-nums">{allActivities.length}</strong> synchronized events
            </span>
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 text-[#2B4C9D] font-semibold hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All</span>
            </button>
          )}
        </div>
      </div>

      {/* Chronological Activity Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Activity className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No activities match your filters</p>
            <p className="text-xs text-slate-500">
              Adjust your search criteria or add comments, notes, or credentialing updates to see them appear here automatically.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Type</th>
                  <th className="py-2.5 px-3.5">Description</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Employee / Entity</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-3.5 whitespace-nowrap">Author</th>
                  <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredActivities.slice(0, 250).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-2.5 px-3.5 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                        {item.timestampDisplay}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 border rounded text-[10px] font-semibold ${getActivityAccent(item.activityType)}`}>
                        {item.activityType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-800 max-w-md leading-relaxed">
                      {item.description}
                      {item.payerName && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                          <CreditCard className="w-3 h-3 text-slate-400" />
                          <span>{item.payerName}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-[11px] text-slate-700 whitespace-nowrap">
                      {item.employeeName && (
                        <div className="flex items-center gap-1 font-semibold text-slate-800">
                          <Users className="w-3 h-3 text-slate-400" />
                          <span>{item.employeeName}</span>
                        </div>
                      )}
                      {item.entityName && (
                        <div className="flex items-center gap-1 text-slate-500">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span>{item.entityName}</span>
                        </div>
                      )}
                      {!item.employeeName && !item.entityName && <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap text-[11px] text-slate-600 font-medium">
                      {item.moduleSource}
                    </td>
                    <td className="py-2.5 px-3.5 whitespace-nowrap text-[11px] text-slate-700 font-medium">
                      {item.authorName}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      {canOpenTarget(item) ? (
                        <button
                          type="button"
                          onClick={() => handleOpenTarget(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#2B4C9D] hover:bg-blue-50 border border-blue-200 rounded cursor-pointer"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ActivityLogView;
