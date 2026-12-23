import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  StickyNote,
  Plus,
  Users,
  Layers,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Bell,
  BellOff,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  Calendar,
  History,
  Check,
  Building2,
  CreditCard,
  MapPin,
} from 'lucide-react';
import { useCredentialing } from '../../context/CredentialingContext';
import { canUserEdit, canViewProvider } from '../../utils/rbac';
import { toComparableDateKey, formatDateMMDDYYYY, formatDateTimeMMDDYYYY } from '../../utils/dateFormat';
import { getCanonicalDesignation } from '../../services/aiAnalyticsEngine';
import {
  fetchNotes,
  saveNote,
  toggleNoteStatus,
  deleteNote,
  buildSystemWrittenCommentsOnly,
  summarizeCommentConcise,
  UnifiedNoteItem,
  NoteScope,
  NoteAssignmentItem,
} from '../../services/unifiedDataService';
import { AnimatedSuccessModal } from '../common/AnimatedSuccessModal';

type NotesSection = 'all' | 'pending' | 'completed' | 'overdue' | 'upcoming';
type NotesMainTab = 'notes' | 'summarized-comments';

export const NotesView: React.FC = () => {
  const { providers, records, entities, payers, locations, currentAccount, addToast } = useCredentialing();

  const [notes, setNotes] = useState<UnifiedNoteItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mainTab, setMainTab] = useState<NotesMainTab>('notes');
  const [activeSection, setActiveSection] = useState<NotesSection>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCommentId, setExpandedCommentId] = useState<string | null>(null);

  // Prominent "+" chooser menu with strictly 2 options: Individual & Group
  const [showCreateChooser, setShowCreateChooser] = useState(false);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<UnifiedNoteItem | null>(null);
  const [modalScope, setModalScope] = useState<NoteScope>('individual');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [emailReminderEnabled, setEmailReminderEnabled] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
  const [selectedPayerIds, setSelectedPayerIds] = useState<string[]>([]);
  const [selectedDesignations, setSelectedDesignations] = useState<string[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [targetSearch, setTargetSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Reminder history modal
  const [historyNote, setHistoryNote] = useState<UnifiedNoteItem | null>(null);
  const [isRunningReminders, setIsRunningReminders] = useState(false);

  // Animated success feedback
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canEdit = canUserEdit(currentAccount);
  const authorizedProviders = useMemo(
    () => (providers || []).filter((p) => canViewProvider(currentAccount, p)),
    [providers, currentAccount]
  );

  // Real written comments from comments tabs across the system, automatically summarized concisely
  const summarizedComments = useMemo(() => {
    const raw = buildSystemWrittenCommentsOnly({
      providers: authorizedProviders,
      records: records || [],
      entities: entities || [],
      payers: payers || [],
    });
    const q = searchQuery.trim().toLowerCase();
    return raw
      .map((item) => ({
        ...item,
        conciseSummary: summarizeCommentConcise(item.content),
      }))
      .filter((item) => {
        if (!q) return true;
        return (
          item.conciseSummary.toLowerCase().includes(q) ||
          item.content.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q) ||
          (item.employeeName || '').toLowerCase().includes(q) ||
          (item.payerName || '').toLowerCase().includes(q) ||
          item.sourceModule.toLowerCase().includes(q)
        );
      });
  }, [authorizedProviders, records, entities, payers, searchQuery]);

  const availableDesignations = useMemo(() => {
    return Array.from(
      new Set(
        authorizedProviders
          .map((p) => getCanonicalDesignation(p))
          .filter((d) => d && d !== 'Unspecified')
      )
    ).sort();
  }, [authorizedProviders]);

  const loadNotes = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await fetchNotes();
      setNotes(list);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const todayKey = useMemo(() => toComparableDateKey(new Date().toISOString()) || '', []);

  const isOverdue = useCallback(
    (n: UnifiedNoteItem) => {
      if (n.status === 'completed' || !n.reminderDate) return false;
      const key = toComparableDateKey(n.reminderDate);
      return Boolean(key && key < todayKey);
    },
    [todayKey]
  );

  const isUpcoming = useCallback(
    (n: UnifiedNoteItem) => {
      if (n.status === 'completed' || !n.reminderDate) return false;
      const key = toComparableDateKey(n.reminderDate);
      return Boolean(key && key >= todayKey);
    },
    [todayKey]
  );

  const counts = useMemo(
    () => ({
      all: notes.length,
      pending: notes.filter((n) => n.status === 'pending').length,
      completed: notes.filter((n) => n.status === 'completed').length,
      overdue: notes.filter(isOverdue).length,
      upcoming: notes.filter(isUpcoming).length,
    }),
    [notes, isOverdue, isUpcoming]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (activeSection === 'pending' && n.status !== 'pending') return false;
      if (activeSection === 'completed' && n.status !== 'completed') return false;
      if (activeSection === 'overdue' && !isOverdue(n)) return false;
      if (activeSection === 'upcoming' && !isUpcoming(n)) return false;
      if (q) {
        const hay = [
          n.title,
          n.description,
          n.scope,
          n.createdByName,
          ...n.assignments.map((a) => a.targetLabel),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, activeSection, searchQuery, isOverdue, isUpcoming]);

  const openCreateModal = (scope: NoteScope) => {
    setShowCreateChooser(false);
    setEditingNote(null);
    setModalScope(scope);
    setTitle('');
    setDescription('');
    setReminderDate('');
    setEmailReminderEnabled(false);
    setSelectedEmployeeIds([]);
    setSelectedEntityIds([]);
    setSelectedPayerIds([]);
    setSelectedDesignations([]);
    setSelectedLocationIds([]);
    setTargetSearch('');
    setIsModalOpen(true);
  };

  const openEditModal = (note: UnifiedNoteItem) => {
    setEditingNote(note);
    setModalScope(note.scope);
    setTitle(note.title);
    setDescription(note.description);
    setReminderDate(note.reminderDate ? toComparableDateKey(note.reminderDate) || '' : '');
    setEmailReminderEnabled(note.emailReminderEnabled);
    setSelectedEmployeeIds(note.assignments.filter((a) => a.targetType === 'employee').map((a) => a.targetId));
    setSelectedEntityIds(note.assignments.filter((a) => a.targetType === 'entity').map((a) => a.targetId));
    setSelectedPayerIds(note.assignments.filter((a) => a.targetType === 'payer').map((a) => a.targetId));
    setSelectedDesignations(note.assignments.filter((a) => a.targetType === 'designation').map((a) => a.targetId));
    setSelectedLocationIds(note.assignments.filter((a) => a.targetType === 'location').map((a) => a.targetId));
    setTargetSearch('');
    setIsModalOpen(true);
  };

  const toggleInList = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      addToast('Note title is required.', 'error');
      return;
    }

    const assignments: NoteAssignmentItem[] = [];
    if (modalScope === 'individual') {
      if (selectedEmployeeIds.length === 0) {
        addToast('Select at least one employee for an Individual note.', 'error');
        return;
      }
      for (const empId of selectedEmployeeIds) {
        const prov = authorizedProviders.find((p) => p.id === empId);
        if (!prov) continue;
        assignments.push({
          id: '',
          noteId: '',
          targetType: 'employee',
          targetId: prov.id,
          targetLabel: prov.fullName || `${prov.firstName} ${prov.lastName}`.trim(),
        });
      }
    } else {
      for (const entId of selectedEntityIds) {
        const ent = entities.find((e) => e.id === entId);
        if (ent) {
          assignments.push({
            id: '',
            noteId: '',
            targetType: 'entity',
            targetId: ent.id,
            targetLabel: ent.dba || ent.legalName,
          });
        }
      }
      for (const pyId of selectedPayerIds) {
        const py = payers.find((p) => p.id === pyId);
        if (py) {
          assignments.push({
            id: '',
            noteId: '',
            targetType: 'payer',
            targetId: py.id,
            targetLabel: py.name,
          });
        }
      }
      for (const desig of selectedDesignations) {
        assignments.push({
          id: '',
          noteId: '',
          targetType: 'designation',
          targetId: desig,
          targetLabel: desig,
        });
      }
      for (const locId of selectedLocationIds) {
        const loc = locations.find((l) => l.id === locId);
        if (loc) {
          assignments.push({
            id: '',
            noteId: '',
            targetType: 'location',
            targetId: loc.id,
            targetLabel: loc.name,
          });
        }
      }
      if (assignments.length === 0) {
        addToast('Select at least one entity, insurance provider, designation, or location.', 'error');
        return;
      }
    }

    if (emailReminderEnabled && !reminderDate) {
      addToast('Choose a reminder date when email reminders are enabled.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await saveNote({
        id: editingNote?.id,
        createdAt: editingNote?.createdAt,
        scope: modalScope,
        title: title.trim(),
        description: description.trim(),
        status: editingNote?.status || 'pending',
        reminderDate: reminderDate || null,
        emailReminderEnabled,
        createdByUserId: editingNote?.createdByUserId || currentAccount?.id,
        createdByName: editingNote?.createdByName || currentAccount?.name || 'Credentialing Staff',
        createdByEmail: editingNote?.createdByEmail || currentAccount?.email,
        completedAt: editingNote?.completedAt || null,
        completedBy: editingNote?.completedBy || null,
        assignments,
      });
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === saved.id);
        return exists ? prev.map((n) => (n.id === saved.id ? saved : n)) : [saved, ...prev];
      });
      setIsModalOpen(false);
      setSuccessMsg(
        editingNote
          ? 'Note updated in Supabase and logged in Activity Log.'
          : `${modalScope === 'group' ? 'Group' : 'Individual'} note saved${emailReminderEnabled ? ' — reminder scheduled for 2 days prior & reminder date (credentialing staff only).' : '.'}`
      );
    } catch (err: any) {
      addToast(err?.message || 'Failed to save note.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleComplete = async (note: UnifiedNoteItem) => {
    const nextStatus = note.status === 'completed' ? 'pending' : 'completed';
    try {
      const updated = await toggleNoteStatus(
        note,
        nextStatus,
        currentAccount?.name || 'Credentialing Staff',
        currentAccount?.email
      );
      setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
      addToast(nextStatus === 'completed' ? 'Note marked as completed.' : 'Note reopened.', 'success');
    } catch {
      addToast('Failed to update note status.', 'error');
    }
  };

  const handleDelete = async (note: UnifiedNoteItem) => {
    try {
      await deleteNote(note, currentAccount?.name || 'Credentialing Staff', currentAccount?.email);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      addToast('Note deleted and recorded in Activity Log.', 'info');
    } catch {
      addToast('Failed to delete note.', 'error');
    }
  };

  const handleRunDueReminders = async () => {
    setIsRunningReminders(true);
    try {
      const resp = await fetch('/api/notes/process-reminders', { method: 'POST' });
      const data = await resp.json();
      if (data?.success) {
        addToast(
          `Reminder check complete: ${data.sentCount || 0} sent, ${data.simulatedCount || 0} simulated, ${data.skippedCount || 0} skipped (deduped).`,
          'success'
        );
        await loadNotes();
      } else {
        addToast(data?.error || 'Could not process note reminders.', 'error');
      }
    } catch {
      addToast('Reminder service unavailable right now.', 'error');
    } finally {
      setIsRunningReminders(false);
    }
  };

  const sections: Array<{ id: NotesSection; label: string; count: number; accent: string }> = [
    { id: 'all', label: 'All Notes', count: counts.all, accent: 'text-slate-700' },
    { id: 'pending', label: 'Pending Notes', count: counts.pending, accent: 'text-amber-700' },
    { id: 'completed', label: 'Completed Notes', count: counts.completed, accent: 'text-emerald-700' },
    { id: 'overdue', label: 'Overdue Notes', count: counts.overdue, accent: 'text-rose-700' },
    { id: 'upcoming', label: 'Upcoming Reminders', count: counts.upcoming, accent: 'text-[#2B4C9D]' },
  ];

  const matchingEmployees = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return authorizedProviders;
    return authorizedProviders.filter((p) => {
      const name = (p.fullName || `${p.firstName} ${p.lastName}`).toLowerCase();
      return name.includes(q) || getCanonicalDesignation(p).toLowerCase().includes(q);
    });
  }, [authorizedProviders, targetSearch]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-blue-50 text-[#2B4C9D] border border-blue-200 rounded-lg shrink-0">
            <StickyNote className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Notes</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Individual and group credentialing notes with optional email reminders delivered strictly to credentialing staff with active system accounts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={handleRunDueReminders}
            disabled={isRunningReminders}
            className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Bell className={`w-3.5 h-3.5 text-amber-600 ${isRunningReminders ? 'animate-pulse' : ''}`} />
            <span>{isRunningReminders ? 'Checking...' : 'Check Due Reminders'}</span>
          </button>

          <button
            type="button"
            onClick={loadNotes}
            disabled={isLoading}
            className="h-9 w-9 flex items-center justify-center bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 rounded-lg cursor-pointer"
            title="Refresh notes"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {canEdit && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCreateChooser((v) => !v)}
                className="h-9 px-4 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
                aria-label="Create note"
              >
                <Plus className="w-4 h-4" />
                <span>New Note</span>
              </button>

              {showCreateChooser && (
                <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-1.5 space-y-1">
                  <button
                    type="button"
                    onClick={() => openCreateModal('individual')}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-[#2B4C9D] rounded-lg cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#2B4C9D]" />
                    <span>Individual</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateModal('group')}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-[#2B4C9D] rounded-lg cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-[#2B4C9D]" />
                    <span>Group</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Tab Switcher: Notes vs Summarized Comments */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMainTab('notes')}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              mainTab === 'notes' ? 'bg-white text-[#2B4C9D] font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Notes</span>
            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 text-[10px] font-mono tabular-nums">
              {counts.all}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMainTab('summarized-comments')}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              mainTab === 'summarized-comments' ? 'bg-white text-[#2B4C9D] font-bold shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Summarized Comments</span>
            <span className="px-1.5 py-0.2 rounded bg-blue-50 text-[#2B4C9D] text-[10px] font-mono tabular-nums">
              {summarizedComments.length}
            </span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          {mainTab === 'summarized-comments'
            ? 'Concise automatic digest of written comments from Employee 360 & Tracker tabs — feeds Infographic & Weekly/Monthly Reports.'
            : 'Manage individual & group notes with optional credentialing-staff email reminders.'}
        </p>
      </div>

      {mainTab === 'summarized-comments' ? (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summarized comments by staff name, employee, payer, or text..."
              className="w-full h-10 pl-10 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          {summarizedComments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
              <Users className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No written comments found</p>
              <p className="text-xs text-slate-500">
                Comments written by credentialing staff inside Employee 360 and Tracker comments tabs appear here automatically in concise form.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              {summarizedComments.map((item) => {
                const isExpanded = expandedCommentId === item.id;
                const hasMore = item.conciseSummary !== item.content;
                return (
                  <div key={item.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-900">{item.authorName}</span>
                        {item.employeeName && (
                          <span className="text-[11px] font-medium text-[#2B4C9D]">
                            &bull; {item.employeeName}
                            {item.designation && item.designation !== 'Unspecified' ? ` (${item.designation})` : ''}
                          </span>
                        )}
                        {item.payerName && (
                          <span className="text-[11px] text-slate-500">&bull; {item.payerName}</span>
                        )}
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-600 rounded">
                          {item.sourceModule}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {item.timestampDisplay}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {isExpanded ? item.content : item.conciseSummary}
                    </p>
                    {hasMore && (
                      <button
                        type="button"
                        onClick={() => setExpandedCommentId(isExpanded ? null : item.id)}
                        className="text-[11px] font-semibold text-[#2B4C9D] hover:underline cursor-pointer"
                      >
                        {isExpanded ? 'Show concise summary' : 'View full comment'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* 5 Status Sections */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {sections.map((sec) => {
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`text-left border rounded-xl px-4 py-3 transition-all cursor-pointer ${
                active
                  ? 'bg-blue-50 border-[#2B4C9D]'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-500">{sec.label}</p>
              <p className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${active ? 'text-[#2B4C9D]' : sec.accent}`}>
                {sec.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search notes by title, description, assigned employee, entity, or payer..."
          className="w-full h-10 pl-10 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
        />
      </div>

      {/* Notes List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
            <StickyNote className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No notes in this section</p>
            <p className="text-xs text-slate-500">
              Click <strong>+ New Note</strong> above to create an Individual or Group note with optional reminders.
            </p>
          </div>
        ) : (
          filteredNotes.map((note) => {
            const overdue = isOverdue(note);
            const completed = note.status === 'completed';
            return (
              <div
                key={note.id}
                className={`bg-white border rounded-xl p-4 space-y-3 transition-colors ${
                  overdue ? 'border-rose-200' : completed ? 'border-emerald-200/80' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-sm font-bold ${completed ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                        {note.title}
                      </h3>
                      <span className="px-2 py-0.5 text-[10px] font-semibold border border-slate-200 bg-slate-50 text-slate-700 rounded uppercase">
                        {note.scope}
                      </span>
                      {completed ? (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                          Completed
                        </span>
                      ) : overdue ? (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Overdue
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 rounded">
                          Pending
                        </span>
                      )}
                    </div>
                    {note.description && (
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{note.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(note)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                            completed
                              ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{completed ? 'Reopen' : 'Complete'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(note)}
                          className="h-8 w-8 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-[#2B4C9D] hover:bg-blue-50 cursor-pointer"
                          title="Edit note"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(note)}
                          className="h-8 w-8 flex items-center justify-center border border-slate-200 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Assignments & Reminder Meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {note.assignments.map((a) => (
                      <span
                        key={a.id || `${a.targetType}-${a.targetId}`}
                        className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-slate-700 font-medium inline-flex items-center gap-1"
                      >
                        {a.targetType === 'entity' && <Building2 className="w-3 h-3 text-slate-400" />}
                        {a.targetType === 'payer' && <CreditCard className="w-3 h-3 text-slate-400" />}
                        {a.targetType === 'location' && <MapPin className="w-3 h-3 text-slate-400" />}
                        {a.targetType === 'employee' && <Users className="w-3 h-3 text-slate-400" />}
                        <span>{a.targetLabel}</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    {note.reminderDate && (
                      <span className={`inline-flex items-center gap-1 ${overdue ? 'text-rose-700 font-bold' : 'text-slate-600'}`}>
                        <Calendar className="w-3 h-3" />
                        <span>{formatDateMMDDYYYY(note.reminderDate)}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-sans">
                      {note.emailReminderEnabled ? (
                        <>
                          <Bell className="w-3 h-3 text-[#2B4C9D]" />
                          <span className="text-[#2B4C9D] font-semibold">Email On</span>
                        </>
                      ) : (
                        <>
                          <BellOff className="w-3 h-3 text-slate-400" />
                          <span className="text-slate-400">Email Off</span>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryNote(note)}
                      className="inline-flex items-center gap-1 font-sans text-slate-600 hover:text-[#2B4C9D] cursor-pointer"
                    >
                      <History className="w-3 h-3" />
                      <span>History ({note.reminderLogs?.length || 0})</span>
                    </button>
                    <span className="font-sans text-slate-400">
                      By {note.createdByName || 'Team'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                {modalScope === 'group' ? (
                  <Layers className="w-5 h-5 text-[#2B4C9D]" />
                ) : (
                  <Users className="w-5 h-5 text-[#2B4C9D]" />
                )}
                <h3 className="text-base font-bold text-slate-900">
                  {editingNote ? 'Edit' : 'New'} {modalScope === 'group' ? 'Group' : 'Individual'} Note
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {modalScope === 'individual' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Employees ({selectedEmployeeIds.length} selected) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={targetSearch}
                    onChange={(e) => setTargetSearch(e.target.value)}
                    placeholder="Filter employees by name or designation..."
                    className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                  <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {matchingEmployees.map((p) => {
                      const checked = selectedEmployeeIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-slate-50 ${
                            checked ? 'bg-blue-50/70' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInList(selectedEmployeeIds, p.id, setSelectedEmployeeIds)}
                              className="rounded border-slate-300 text-[#2B4C9D]"
                            />
                            <span className="font-medium text-slate-800">
                              {p.fullName || `${p.firstName} ${p.lastName}`}
                            </span>
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {getCanonicalDesignation(p)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700 uppercase">Entities</p>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {entities.map((ent) => (
                        <label key={ent.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedEntityIds.includes(ent.id)}
                            onChange={() => toggleInList(selectedEntityIds, ent.id, setSelectedEntityIds)}
                          />
                          <span className="truncate">{ent.dba || ent.legalName}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700 uppercase">Insurance Providers</p>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {payers.map((py) => (
                        <label key={py.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedPayerIds.includes(py.id)}
                            onChange={() => toggleInList(selectedPayerIds, py.id, setSelectedPayerIds)}
                          />
                          <span className="truncate">{py.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700 uppercase">Designations</p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableDesignations.map((d) => {
                        const active = selectedDesignations.includes(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => toggleInList(selectedDesignations, d, setSelectedDesignations)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                              active
                                ? 'bg-[#2B4C9D] text-white border-[#2B4C9D]'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {active && <Check className="w-3 h-3 inline mr-0.5" />}
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-700 uppercase">Locations</p>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {locations.map((loc) => (
                        <label key={loc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedLocationIds.includes(loc.id)}
                            onChange={() => toggleInList(selectedLocationIds, loc.id, setSelectedLocationIds)}
                          />
                          <span className="truncate">{loc.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Follow up on CAQH attestation renewal"
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add full context, next steps, reference numbers, or instructions..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reminder Date
                  </label>
                  <input
                    type="date"
                    value={reminderDate}
                    onChange={(e) => setReminderDate(e.target.value)}
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>
                <div className="flex flex-col justify-center">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emailReminderEnabled}
                      onChange={(e) => setEmailReminderEnabled(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#2B4C9D]"
                    />
                    <span className="text-xs">
                      <strong className="text-slate-800 block">Enable Email Reminders</strong>
                      <span className="text-[11px] text-slate-500">
                        Sent strictly to credentialing staff with system accounts (2 days before &amp; on date). No creation email.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingNote ? 'Save Changes' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reminder Delivery History Modal */}
      {historyNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reminder Delivery History</h3>
                <p className="text-[11px] text-slate-500">{historyNote.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryNote(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!historyNote.reminderLogs || historyNote.reminderLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                <Clock className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                No email reminder dispatches recorded for this note yet.
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {historyNote.reminderLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{log.recipientEmail}</span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded uppercase ${
                          log.deliveryStatus === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : log.deliveryStatus === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {log.deliveryStatus}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{log.reminderWindow === 'two_day_before' ? '2-Day Advance' : 'Same Day'}</span>
                      <span>{formatDateTimeMMDDYYYY(log.sentAt)}</span>
                    </div>
                    {log.errorMessage && <p className="text-[11px] text-rose-600">{log.errorMessage}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <AnimatedSuccessModal
        isOpen={Boolean(successMsg)}
        title="Note Saved"
        message={successMsg || ''}
        onClose={() => setSuccessMsg(null)}
      />
    </div>
  );
};

export default NotesView;
