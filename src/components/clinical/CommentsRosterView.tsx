import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MessageSquare,
  Search,
  Building2,
  Users,
  Plus,
  Clock,
  Send,
  RotateCcw,
  ExternalLink,
  Pencil,
  Trash2,
  RefreshCw,
  CreditCard,
  Check,
  X,
} from 'lucide-react';
import { useCredentialing } from '../../context/CredentialingContext';
import { ProviderCommentLog } from '../../types';
import { getNowDateTimeMMDDYYYY, toComparableDateKey } from '../../utils/dateFormat';
import { canAccessTab, canUserEdit, canViewProvider } from '../../utils/rbac';
import {
  buildSystemWrittenCommentsOnly,
  recordActivityEvent,
  UnifiedCommentItem,
} from '../../services/unifiedDataService';

interface CommentsRosterViewProps {
  onNavigateToProvider?: (providerId: string) => void;
  onNavigateToRecord?: (recordId: string) => void;
  onNavigateToPayer?: (payerId: string) => void;
  onNavigateToNotes?: () => void;
}

export const CommentsRosterView: React.FC<CommentsRosterViewProps> = ({
  onNavigateToProvider,
  onNavigateToRecord,
  onNavigateToPayer,
  onNavigateToNotes,
}) => {
  const {
    providers,
    records,
    entities,
    payers,
    locations,
    currentAccount,
    updateProviderCredentialing,
    addToast,
  } = useCredentialing();

  const [isLoading, setIsLoading] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [designationFilter, setDesignationFilter] = useState('ALL');
  const [payerFilter, setPayerFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Quick Add Comment modal
  const [isAddingComment, setIsAddingComment] = useState(false);
  const [targetProviderId, setTargetProviderId] = useState('');
  const [commentCategory, setCommentCategory] = useState('General');
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline Edit state for Employee Directory 360 comments (auto-synced to Activity Log)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const canEdit = canUserEdit(currentAccount);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      await Promise.resolve();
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

  // STRICTLY real comments written by credentialing staff (automated Activity Log entries excluded)
  const allComments: UnifiedCommentItem[] = useMemo(() => {
    return buildSystemWrittenCommentsOnly({
      providers: authorizedProviders,
      records: records || [],
      entities: entities || [],
      payers: payers || [],
    });
  }, [authorizedProviders, records, entities, payers]);

  const designationOptions = useMemo(() => {
    return Array.from(new Set(allComments.map((c) => c.designation).filter(Boolean) as string[])).sort();
  }, [allComments]);

  const statusOptions = useMemo(() => {
    return Array.from(new Set(allComments.map((c) => c.status).filter(Boolean))).sort();
  }, [allComments]);

  const filteredComments = useMemo(() => {
    const norm = (id?: string) => (!id ? '' : id === 'ent-2' ? 'ent-pstg-inc' : id);
    const q = searchQuery.trim().toLowerCase();
    const sKey = startDate ? toComparableDateKey(startDate) : null;
    const eKey = endDate ? toComparableDateKey(endDate) : null;

    return allComments.filter((item) => {
      if (entityFilter !== 'ALL' && norm(item.entityId) !== norm(entityFilter)) return false;
      if (employeeFilter !== 'ALL' && item.employeeId !== employeeFilter) return false;
      if (designationFilter !== 'ALL' && item.designation !== designationFilter) return false;
      if (payerFilter !== 'ALL' && item.payerId !== payerFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (sKey || eKey) {
        const k = toComparableDateKey(item.timestampIso);
        if (!k) return false;
        if (sKey && k < sKey) return false;
        if (eKey && k > eKey) return false;
      }
      if (q) {
        const haystack = [
          item.content,
          item.employeeName,
          item.entityName,
          item.payerName,
          item.authorName,
          item.sourceModule,
          item.category,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allComments, entityFilter, employeeFilter, designationFilter, payerFilter, statusFilter, startDate, endDate, searchQuery]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    entityFilter !== 'ALL' ||
    employeeFilter !== 'ALL' ||
    designationFilter !== 'ALL' ||
    payerFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    startDate !== '' ||
    endDate !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setEntityFilter('ALL');
    setEmployeeFilter('ALL');
    setDesignationFilter('ALL');
    setPayerFilter('ALL');
    setStatusFilter('ALL');
    setStartDate('');
    setEndDate('');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProviderId) {
      addToast('Please select an employee.', 'error');
      return;
    }
    if (!commentText.trim()) {
      addToast('Please enter comment text.', 'error');
      return;
    }
    const provider = providers.find((p) => p.id === targetProviderId);
    if (!provider) return;

    setIsSubmitting(true);
    try {
      const newEntry: ProviderCommentLog = {
        id: `pcl-${Date.now()}`,
        timestamp: getNowDateTimeMMDDYYYY(),
        authorId: currentAccount?.id || 'system',
        authorName: currentAccount?.name || 'Credentialing Specialist',
        authorRole: currentAccount?.roleTitle || currentAccount?.systemRole || 'Credentialing Specialist',
        category: commentCategory,
        comment: commentText.trim(),
        notes: commentText.trim(),
      };
      await updateProviderCredentialing(provider.id, {
        commentLogs: [newEntry, ...(provider.commentLogs || [])],
      });
      await recordActivityEvent({
        activityType: 'COMMENT_ADDED',
        moduleSource: 'Comments Roster',
        description: `Added comment for ${provider.fullName || `${provider.firstName} ${provider.lastName}`}: "${commentText.trim()}"`,
        authorName: newEntry.authorName,
        authorEmail: currentAccount?.email,
        employeeId: provider.id,
        employeeName: provider.fullName || `${provider.firstName} ${provider.lastName}`,
        entityId: provider.primaryEntityId || provider.entityIds?.[0],
        recordRefType: 'provider',
        recordRefId: provider.id,
      });
      addToast('Comment added and synchronized to Activity Log.', 'success');
      setCommentText('');
      setIsAddingComment(false);
    } catch {
      addToast('Failed to save comment.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (item: UnifiedCommentItem) => {
    if (!item.canEditInline || !item.employeeId || !editDraft.trim()) return;
    const provider = providers.find((p) => p.id === item.employeeId);
    if (!provider) return;

    try {
      const updatedLogs = (provider.commentLogs || []).map((log) =>
        log.id === item.originalId ? { ...log, comment: editDraft.trim(), notes: editDraft.trim() } : log
      );
      await updateProviderCredentialing(provider.id, { commentLogs: updatedLogs });
      await recordActivityEvent({
        activityType: 'COMMENT_EDITED',
        moduleSource: 'Comments Roster',
        description: `Edited comment for ${item.employeeName}: "${editDraft.trim()}"`,
        authorName: currentAccount?.name || 'Credentialing Specialist',
        authorEmail: currentAccount?.email,
        employeeId: provider.id,
        employeeName: item.employeeName,
        entityId: item.entityId,
        recordRefType: 'provider',
        recordRefId: provider.id,
      });
      setEditingId(null);
      setEditDraft('');
      addToast('Comment updated and recorded in Activity Log.', 'success');
    } catch {
      addToast('Failed to update comment.', 'error');
    }
  };

  const handleDeleteComment = async (item: UnifiedCommentItem) => {
    if (!item.canEditInline || !item.employeeId) return;
    const provider = providers.find((p) => p.id === item.employeeId);
    if (!provider) return;

    try {
      const updatedLogs = (provider.commentLogs || []).filter((log) => log.id !== item.originalId);
      await updateProviderCredentialing(provider.id, { commentLogs: updatedLogs });
      await recordActivityEvent({
        activityType: 'COMMENT_DELETED',
        moduleSource: 'Comments Roster',
        description: `Deleted comment for ${item.employeeName} (prior text: "${item.content.slice(0, 100)}")`,
        authorName: currentAccount?.name || 'Credentialing Specialist',
        authorEmail: currentAccount?.email,
        employeeId: provider.id,
        employeeName: item.employeeName,
        entityId: item.entityId,
        recordRefType: 'provider',
        recordRefId: provider.id,
      });
      addToast('Comment removed and logged in Activity Log.', 'info');
    } catch {
      addToast('Failed to delete comment.', 'error');
    }
  };

  const canJump = (item: UnifiedCommentItem) => {
    if (item.recordRefType === 'provider') return canAccessTab(currentAccount, 'providers');
    if (item.recordRefType === 'record') return canAccessTab(currentAccount, 'tracker');
    if (item.recordRefType === 'payer') return canAccessTab(currentAccount, 'payers');
    if (item.recordRefType === 'note') return canAccessTab(currentAccount, 'notes');
    return false;
  };

  const handleJump = (item: UnifiedCommentItem) => {
    if (item.recordRefType === 'provider') onNavigateToProvider?.(item.recordRefId);
    else if (item.recordRefType === 'record') onNavigateToRecord?.(item.recordRefId);
    else if (item.recordRefType === 'payer') onNavigateToPayer?.(item.recordRefId);
    else if (item.recordRefType === 'note') onNavigateToNotes?.();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded-lg shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Comments Roster</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Only comments written by credentialing staff inside Employee 360 and Credentialing Tracker comments tabs. Automated Activity Log events are excluded.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setTargetProviderId(authorizedProviders[0]?.id || '');
                setIsAddingComment(true);
              }}
              className="h-9 px-3.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Comment</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search comment content, employee, payer, author..."
              className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setEmployeeFilter('ALL');
            }}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Entities</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.dba || e.legalName}
              </option>
            ))}
          </select>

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
            value={designationFilter}
            onChange={(e) => setDesignationFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Designations</option>
            {designationOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={payerFilter}
            onChange={(e) => setPayerFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Insurance Providers</option>
            {payers.map((py) => (
              <option key={py.id} value={py.id}>
                {py.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 font-medium"
          >
            <option value="ALL">All Comment Statuses</option>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {s}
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
          <span>
            Showing <strong className="text-slate-800 font-mono tabular-nums">{filteredComments.length}</strong> of{' '}
            <strong className="text-slate-800 font-mono tabular-nums">{allComments.length}</strong> comment records
          </span>
          {hasFilters && (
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

      {/* Unified Comments Table / List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredComments.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No comments found matching your filters</p>
            <p className="text-xs text-slate-500">Try resetting filters or post a new comment above.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredComments.slice(0, 250).map((item) => (
              <div key={item.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-2">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    {item.employeeName && (
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{item.employeeName}</span>
                      </span>
                    )}
                    {item.designation && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold border border-slate-200 bg-slate-50 text-slate-700 rounded">
                        {item.designation}
                      </span>
                    )}
                    {item.entityName && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        <span>{item.entityName}</span>
                      </span>
                    )}
                    {item.payerName && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                        <CreditCard className="w-3 h-3 text-slate-400" />
                        <span>{item.payerName}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 shrink-0">
                    <span className="px-2 py-0.5 bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded font-semibold text-[10px]">
                      {item.sourceModule}
                    </span>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-semibold">
                      {item.status}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {item.timestampDisplay}
                    </span>
                  </div>
                </div>

                {editingId === item.id ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      rows={2}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="flex-1 p-2.5 bg-white border border-[#2B4C9D]/40 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
                    />
                    <div className="flex sm:flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item)}
                        className="px-3 py-1.5 bg-[#2B4C9D] text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft('');
                        }}
                        className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap bg-slate-50/70 border border-slate-100 rounded-lg px-3 py-2">
                    {item.content}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Author: <strong className="text-slate-700">{item.authorName}</strong>
                    {item.authorRole ? ` (${item.authorRole})` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {canEdit && item.canEditInline && editingId !== item.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditDraft(item.content);
                          }}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-[#2B4C9D] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(item)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                    {canJump(item) && (
                      <button
                        type="button"
                        onClick={() => handleJump(item)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2B4C9D] hover:underline cursor-pointer"
                      >
                        <span>Open Original</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Comment Modal */}
      {isAddingComment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#2B4C9D]" />
                <h3 className="text-sm font-bold text-slate-900">Add Comment to Roster</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingComment(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddComment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={targetProviderId}
                  onChange={(e) => setTargetProviderId(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                >
                  <option value="">Select employee...</option>
                  {authorizedProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName || `${p.firstName} ${p.lastName}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={commentCategory}
                  onChange={(e) => setCommentCategory(e.target.value)}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                >
                  <option value="General">General</option>
                  <option value="Onboarding">Onboarding</option>
                  <option value="Payer Review">Payer Review</option>
                  <option value="Document Request">Document Request</option>
                  <option value="Re-credentialing">Re-credentialing</option>
                  <option value="Compliance">Compliance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Comment <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Enter credentialing update, payer communication, or follow-up comment..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddingComment(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Saving...' : 'Save Comment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CommentsRosterView;
