import React, { useState, useMemo, useEffect } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { Discipline, Provider, Payer, CredentialingRecord } from '../../types';
import { 
  Building2, 
  Search, 
  Mail, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  MessageSquare, 
  Sparkles, 
  Filter, 
  Send, 
  Check, 
  X, 
  History, 
  AlertTriangle,
  ChevronDown,
  User,
  Shield,
  RefreshCw,
  ExternalLink,
  Table,
  Layers,
  Edit3,
  Trash2,
  BellRing,
  Info,
  ArrowLeft,
  Lock,
  Unlock
} from 'lucide-react';
import { safeStorage } from '../../utils/safeStorage';
import { safeFetchJson } from '../../utils/safeFetch';
import { canUserEdit, canViewEntity, canViewProvider, isCredentialingStaffAccount } from '../../utils/rbac';
import { saveDocument, deleteDocument } from '../../lib/databaseBridge';
import { MultiSelectDropdown, MultiSelectOption } from '../common/MultiSelectDropdown';
import { DateInputMMDDYYYY } from '../common/DateInputMMDDYYYY';
import { formatDateMMDDYYYY, formatDateTimeMMDDYYYY, getNowDateTimeMMDDYYYY, toComparableDateKey } from '../../utils/dateFormat';
import { AnimatedSuccessModal } from '../common/AnimatedSuccessModal';
import { CatalightLockModal } from './CatalightLockModal';
import { 
  isCatalightPayer, 
  getCatalightRestrictionMessage, 
  isPermittedCatalightSpecialization 
} from '../../utils/catalightRestriction';

export type MatrixStatus = 'Yes' | 'No' | 'Pending' | 'Not Initiated' | 'Custom';

export interface MatrixCellComment {
  id: string;
  providerId: string;
  payerId: string;
  comment: string;
  authorName: string;
  authorRole: string;
  timestamp: string;
  status: MatrixStatus;
}

export interface MatrixCustomNote {
  note: string;
  updatedBy: string;
  updatedAt: string;
  history?: Array<{ note: string; updatedBy: string; updatedAt: string }>;
}

export interface MatrixReminderLog {
  id: string;
  providerId: string;
  providerName: string;
  payerId: string;
  payerName: string;
  recipientEmail: string;
  reminderDate?: string;
  reminderTime?: string;
  sentAt: string;
  sentBy: string;
  status: 'Sent' | 'Simulated' | 'Scheduled' | 'Failed';
  messageId?: string;
  failureReason?: string;
}

interface ManageInsurancesViewProps {
  onBackToHub?: () => void;
  entityContextId?: string | null;
}

export const ManageInsurancesView: React.FC<ManageInsurancesViewProps> = ({
  onBackToHub,
  entityContextId
}) => {
  const { 
    providers, 
    payers, 
    records, 
    entities, 
    locations, 
    currentUser, 
    currentAccount,
    accounts,
    users,
    updateProvider,
    updateCredentialingRecord,
    updatePayer,
    isAdmin,
    catalightLockConfig,
    addToast
  } = useCredentialing();

  const [showCatalightLockModal, setShowCatalightLockModal] = useState(false);

  const clinicalStaffEmailSet = React.useMemo(() => {
    const s = new Set<string>();
    (providers || []).forEach((p) => {
      const e = (p?.email || '').trim().toLowerCase();
      if (e) s.add(e);
    });
    return s;
  }, [providers]);

  const eligibleAccountRecipients = React.useMemo(() => {
    const seen = new Set<string>();
    const list: { email: string; name: string; role: string }[] = [];
    (accounts || []).forEach((a) => {
      const email = (a?.email || '').trim().toLowerCase();
      if (!email || !email.includes('@') || email.endsWith('@example.com')) return;
      if (a.status === 'Inactive' || a.systemRole === 'Provider') return;
      if (clinicalStaffEmailSet.has(email)) return;
      if (!seen.has(email)) {
        seen.add(email);
        list.push({ email, name: a.name || email, role: a.systemRole || 'Employee' });
      }
    });
    return list;
  }, [accounts, clinicalStaffEmailSet]);

  // Comment edit state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState<string>('');

  // Two prominent view modes: All Insurances View vs Individual Insurances View
  const [viewMode, setViewMode] = useState<'all_insurances' | 'individual_insurances'>('all_insurances');

  // Currently active single payer in Individual Insurances View
  const [activeIndividualPayerId, setActiveIndividualPayerId] = useState<string>('');

  // Top multi-select filters
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>(() => {
    return entityContextId ? [entityContextId] : [];
  });
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>([]);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [selectedClinicianIds, setSelectedClinicianIds] = useState<string[]>([]);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [selectedPayerIds, setSelectedPayerIds] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Matrix cell overrides state: key is `${providerId}_${payerId}`
  const [cellOverrides, setCellOverrides] = useState<Record<string, MatrixStatus>>(() => {
    try {
      const saved = safeStorage.getItem('cred_manage_cell_overrides');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Cell custom explanations: key is `${providerId}_${payerId}`
  const [cellCustomNotes, setCellCustomNotes] = useState<Record<string, MatrixCustomNote>>(() => {
    try {
      const saved = safeStorage.getItem('cred_manage_cell_custom_notes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Cell comments state
  const [commentsHistory, setCommentsHistory] = useState<MatrixCellComment[]>(() => {
    try {
      const saved = safeStorage.getItem('cred_manage_comments_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Reminders log state
  const [reminderLogs, setReminderLogs] = useState<MatrixReminderLog[]>(() => {
    try {
      const saved = safeStorage.getItem('cred_manage_reminder_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Comment Modal state
  const [activeCellComment, setActiveCellComment] = useState<{
    provider: Provider;
    payer: Payer;
    currentStatus: MatrixStatus;
  } | null>(null);
  const [newCommentText, setNewCommentText] = useState('');

  // Custom Note Modal state
  const [customNoteModal, setCustomNoteModal] = useState<{
    provider: Provider;
    payer: Payer;
    noteText: string;
  } | null>(null);

  // Email Reminder Modal state
  const [reminderModal, setReminderModal] = useState<{
    provider: Provider;
    payer: Payer;
    recipientEmail: string;
    reminderDate: string;
    reminderTime: string;
    subject: string;
    body: string;
    isSending: boolean;
  } | null>(null);

  // Recredentialing Date edit modal
  const [recredModalStaff, setRecredModalStaff] = useState<Provider | null>(null);
  const [recredInputDate, setRecredInputDate] = useState('');

  // Reminder drawer toggle
  const [showReminderHistory, setShowReminderHistory] = useState(false);
  const [serverDispatchLogs, setServerDispatchLogs] = useState<any[]>([]);
  const [isClearingHistory, setIsClearingHistory] = useState(false);

  // Global animated success modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successInfo, setSuccessInfo] = useState({ title: '', message: '' });

  // Save state to safeStorage
  useEffect(() => {
    safeStorage.setItem('cred_manage_cell_overrides', JSON.stringify(cellOverrides));
  }, [cellOverrides]);

  useEffect(() => {
    safeStorage.setItem('cred_manage_cell_custom_notes', JSON.stringify(cellCustomNotes));
  }, [cellCustomNotes]);

  useEffect(() => {
    safeStorage.setItem('cred_manage_comments_history', JSON.stringify(commentsHistory));
  }, [commentsHistory]);

  useEffect(() => {
    safeStorage.setItem('cred_manage_reminder_logs', JSON.stringify(reminderLogs));
  }, [reminderLogs]);

  useEffect(() => {
    if (!showReminderHistory) return;
    safeFetchJson('/api/aesas/queue').then((res) => {
      if (res.success && Array.isArray(res.data?.logs)) {
        setServerDispatchLogs(res.data.logs);
      }
    });
  }, [showReminderHistory]);

  // Options for multi-select filters
  const entityOptions: MultiSelectOption[] = useMemo(() => {
    return entities
      .filter((e) => canViewEntity(currentAccount, e.id))
      .map((e) => ({
        value: e.id,
        label: e.dba || e.legalName,
        badge: e.taxId ? `EIN: ${e.taxId}` : undefined,
      }));
  }, [entities, currentAccount]);

  const disciplineOptions: MultiSelectOption[] = [
    { value: 'BCBA', label: 'BCBA' },
    { value: 'BT', label: 'BT' },
    { value: 'RBT', label: 'RBT' },
    { value: 'PS', label: 'PS' },
    { value: 'SLP', label: 'SLP' },
    { value: 'OT', label: 'OT' },
  ];

  const stateOptions: MultiSelectOption[] = [
    { value: 'CA', label: 'California (CA)' },
    { value: 'UT', label: 'Utah (UT)' },
  ];

  const clinicOptions: MultiSelectOption[] = useMemo(() => {
    return locations.map((l) => ({
      value: l.id,
      label: l.name,
      badge: l.state,
    }));
  }, [locations]);

  const payerOptions: MultiSelectOption[] = useMemo(() => {
    return payers
      .filter((p) => p.active !== false && p.status !== 'Legacy' && p.isApproved !== false)
      .map((p) => ({
        value: p.id,
        label: p.name,
        badge: p.type,
      }));
  }, [payers]);

  const clinicianOptions: MultiSelectOption[] = useMemo(() => {
    return providers
      .filter((p) => canViewProvider(currentAccount, p))
      .map((p) => ({
        value: p.id,
        label: `${p.firstName} ${p.lastName}`,
        badge: p.npi,
      }));
  }, [providers, currentAccount]);

  const staffOptions: MultiSelectOption[] = useMemo(() => {
    const map = new Map<string, string>();
    const nonCredIds = new Set<string>();
    const nonCredNames = new Set<string>();

    (accounts || []).forEach((acc) => {
      if (!acc.id || !acc.name) return;
      if (isCredentialingStaffAccount(acc)) {
        map.set(acc.id, acc.name);
      } else {
        nonCredIds.add(acc.id);
        nonCredNames.add(acc.name.trim().toLowerCase());
      }
    });

    records.forEach((r) => {
      if (
        r.assignedSpecialistId &&
        r.assignedSpecialistName &&
        !map.has(r.assignedSpecialistId) &&
        !nonCredIds.has(r.assignedSpecialistId) &&
        !nonCredNames.has(r.assignedSpecialistName.trim().toLowerCase())
      ) {
        map.set(r.assignedSpecialistId, r.assignedSpecialistName);
      }
    });

    return Array.from(map.entries())
      .map(([id, name]) => ({
        value: id,
        label: name,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [accounts, records]);

  const statusOptions: MultiSelectOption[] = [
    { value: 'Yes', label: 'Yes (Approved / In-Network)' },
    { value: 'No', label: 'No (Excluded / Not Contracted)' },
    { value: 'Pending', label: 'Pending (In Review / Submitted)' },
    { value: 'Not Initiated', label: 'Not Initiated (Not Started)' },
    { value: 'Custom', label: 'Custom (Special Note)' },
  ];

  // Helper to determine provider discipline code
  const getProviderDisciplineCode = (prov: Provider): string => {
    if (prov.providerType === 'BCBA') return 'BCBA';
    if (prov.providerType === 'RBT') return 'RBT';
    if (prov.providerType === 'ABA Therapist') return 'BT';
    if (prov.providerType === 'SLP') return 'SLP';
    if (prov.providerType === 'OTR/L' || prov.providerType === 'COTA') return 'OT';
    if (prov.disciplines?.includes('ABA')) return 'BCBA';
    if (prov.disciplines?.includes('Speech')) return 'SLP';
    if (prov.disciplines?.includes('OT')) return 'OT';
    return 'BCBA';
  };

  // Helper to get provider state
  const getProviderState = (prov: Provider): string => {
    if ((prov as any).state) return (prov as any).state;
    if ((prov as any).licenseState) return (prov as any).licenseState;
    const loc = locations.find((l) => l.id === prov.primaryLocationId);
    if (loc?.state) return loc.state;
    if (loc?.address?.includes(', CA') || loc?.address?.includes('California')) return 'CA';
    if (loc?.address?.includes(', UT') || loc?.address?.includes('Utah')) return 'UT';
    return 'CA';
  };

  // Determine eligible payers dynamically from live Supabase payers & entity configuration
  const eligiblePayers = useMemo(() => {
    const entityAssignedSet = new Set<string>();
    let hasEntityFilterConfigured = false;
    if (selectedEntityIds.length > 0) {
      selectedEntityIds.forEach((eid) => {
        const ent = entities.find((e) => e.id === eid);
        const assigned = (ent as any)?.assignedPayerIds;
        if (Array.isArray(assigned) && assigned.length > 0) {
          hasEntityFilterConfigured = true;
          assigned.forEach((pid: string) => entityAssignedSet.add(pid));
        }
      });
    }

    return payers.filter((p) => {
      // Strictly exclude unapproved and legacy payers from selection and matrix columns
      if (p.isApproved === false || p.status === 'Legacy' || p.active === false) {
        return false;
      }

      if (hasEntityFilterConfigured && !entityAssignedSet.has(p.id)) {
        return false;
      }

      if (selectedPayerIds.length > 0) {
        if (!selectedPayerIds.includes(p.id)) return false;
      }

      if (selectedStates.length > 0) {
        const pStates = p.statesServed || [];
        if (pStates.length > 0 && !pStates.some((st) => selectedStates.includes(st))) return false;
      }

      return true;
    });
  }, [payers, entities, selectedEntityIds, selectedPayerIds, selectedStates]);

  // Get effective status of cell - dynamically sourced from Supabase provider payerEnrollments and records
  const getCellStatus = (providerId: string, payerId: string): MatrixStatus => {
    const key = `${providerId}_${payerId}`;
    if (cellOverrides[key] === 'Custom' || cellCustomNotes[key]?.note) {
      if (cellOverrides[key] === 'Custom') return 'Custom';
    }

    // 1. Check provider's payerEnrollments dynamically stored in Supabase
    const prov = providers.find((p) => p.id === providerId);
    if (prov?.payerEnrollments && Array.isArray(prov.payerEnrollments)) {
      const enr = prov.payerEnrollments.find((e) => e.payerId === payerId);
      if (enr) {
        const s = (enr.status || enr.approvalStatus || '').toLowerCase();
        if (s.includes('not initiated') || s === 'not_initiated' || s.includes('not enrolled')) {
          return 'Not Initiated';
        }
        if (s.includes('approved') || s.includes('effective') || s.includes('contracted') || s.includes('in-network') || s === 'yes') {
          return 'Yes';
        }
        if (s.includes('closed') || s.includes('denied') || s.includes('not applicable') || s === 'no') {
          return 'No';
        }
        if (s.includes('pending') || s.includes('submitted') || s.includes('in progress') || s.includes('initiated')) {
          return 'Pending';
        }
      }
    }

    // 2. Check credentialing records
    const rec = records.find((r) => r.providerId === providerId && r.payerId === payerId);
    if (rec) {
      if (['Approved', 'Linked', 'Effective'].includes(rec.stage)) return 'Yes';
      if (['Closed / Not Contracted', 'Archived'].includes(rec.stage)) return 'No';
      if (rec.stage === 'Intake') return 'Not Initiated';
      return 'Pending';
    }

    return 'Not Initiated';
  };

  // Filter clinical staff
  const filteredStaff = useMemo(() => {
    const selectedStaffNames = new Set(
      selectedStaffIds
        .map((id) => staffOptions.find((o) => o.value === id)?.label.toLowerCase())
        .filter(Boolean)
    );

    const statusTargetPayerIds =
      viewMode === 'individual_insurances' && activeIndividualPayerId
        ? [activeIndividualPayerId]
        : eligiblePayers.map((p) => p.id);

    return providers.filter((prov) => {
      if (!canViewProvider(currentAccount, prov)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = `${prov.firstName} ${prov.lastName}`.toLowerCase().includes(q);
        const matchNpi = (prov.npi || '').includes(q);
        const matchEmail = (prov.email || '').toLowerCase().includes(q);
        if (!matchName && !matchNpi && !matchEmail) return false;
      }

      if (selectedEntityIds.length > 0) {
        const norm = (id?: string) => (id === 'ent-2' ? 'ent-pstg-inc' : id);
        const provEnt = norm(prov.primaryEntityId);
        const provEnts = (prov.entityIds || []).map(norm);
        if (!selectedEntityIds.some((id) => norm(id) === provEnt || provEnts.includes(norm(id)))) return false;
      }

      if (selectedDisciplines.length > 0) {
        const code = getProviderDisciplineCode(prov);
        const hasMatch = selectedDisciplines.includes(code) ||
          prov.disciplines?.some((d) => selectedDisciplines.includes(d as string)) ||
          ((code === 'BCBA' || code === 'BT' || code === 'RBT') && selectedDisciplines.includes('ABA'));
        if (!hasMatch) return false;
      }

      if (selectedStates.length > 0) {
        const pState = getProviderState(prov);
        if (!selectedStates.includes(pState)) return false;
      }

      if (selectedLocationIds.length > 0) {
        if (!selectedLocationIds.includes(prov.primaryLocationId)) return false;
      }

      if (selectedClinicianIds.length > 0) {
        if (!selectedClinicianIds.includes(prov.id)) return false;
      }

      if (selectedStaffIds.length > 0) {
        const provRecs = records.filter((r) => r.providerId === prov.id);
        const matchesStaff = provRecs.some(
          (r) =>
            (r.assignedSpecialistId && selectedStaffIds.includes(r.assignedSpecialistId)) ||
            (r.assignedSpecialistName && selectedStaffNames.has(r.assignedSpecialistName.toLowerCase()))
        );
        if (!matchesStaff) return false;
      }

      if (selectedStatuses.length > 0) {
        const matchesStatus = statusTargetPayerIds.some((pid) =>
          selectedStatuses.includes(getCellStatus(prov.id, pid))
        );
        if (!matchesStatus) return false;
      }

      return true;
    });
  }, [
    providers,
    records,
    currentAccount,
    searchQuery, 
    selectedEntityIds, 
    selectedDisciplines, 
    selectedStates, 
    selectedLocationIds, 
    selectedClinicianIds,
    selectedStaffIds,
    selectedStatuses,
    staffOptions,
    eligiblePayers,
    viewMode,
    activeIndividualPayerId,
    cellOverrides,
    cellCustomNotes
  ]);

  // Set default individual payer if not selected
  useEffect(() => {
    if (eligiblePayers.length > 0 && (!activeIndividualPayerId || !eligiblePayers.some((p) => p.id === activeIndividualPayerId))) {
      setActiveIndividualPayerId(eligiblePayers[0].id);
    }
  }, [eligiblePayers, activeIndividualPayerId]);

  // Change cell status and persist directly to Supabase provider record
  const handleSetCellStatus = (provider: Provider, payer: Payer, newStatus: MatrixStatus) => {
    // Editable Catalight Specialization Restriction
    if (newStatus !== 'No' && newStatus !== 'Not Initiated' && isCatalightPayer(payer.name || payer.id)) {
      const isEligible = isPermittedCatalightSpecialization({
        specialization: (provider as any).specialization,
        disciplines: provider.disciplines,
        providerType: provider.providerType,
        credentials: provider.credentials,
      }, catalightLockConfig);
      if (!isEligible) {
        addToast(getCatalightRestrictionMessage(catalightLockConfig), 'error');
        return;
      }
    }

    const key = `${provider.id}_${payer.id}`;
    if (newStatus === 'Custom') {
      const existingNote = cellCustomNotes[key]?.note || '';
      setCustomNoteModal({
        provider,
        payer,
        noteText: existingNote,
      });
      return;
    }

    setCellOverrides((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

    // Update and persist to Supabase provider payerEnrollments
    const currentEnrollments = Array.isArray(provider.payerEnrollments)
      ? [...provider.payerEnrollments]
      : [];
    const existingIdx = currentEnrollments.findIndex((e) => e.payerId === payer.id);
    const dbStatus =
      newStatus === 'Yes'
        ? 'Approved'
        : newStatus === 'No'
        ? 'Closed'
        : newStatus === 'Not Initiated'
        ? 'Not Initiated'
        : 'Pending';
    const dbApprovalStatus =
      newStatus === 'Yes'
        ? 'Approved'
        : newStatus === 'No'
        ? 'Not Applicable'
        : newStatus === 'Not Initiated'
        ? 'Not Initiated'
        : 'Pending';

    if (existingIdx >= 0) {
      const prevNote = String(currentEnrollments[existingIdx].notes || '').trim();
      const isAutoToggleNote = /^manage\s*insurances?\s*:/i.test(prevNote);
      currentEnrollments[existingIdx] = {
        ...currentEnrollments[existingIdx],
        status: dbStatus,
        approvalStatus: dbApprovalStatus,
        notes: isAutoToggleNote ? undefined : currentEnrollments[existingIdx].notes,
      };
    } else {
      currentEnrollments.push({
        payerId: payer.id,
        payerName: payer.name,
        status: dbStatus,
        approvalStatus: dbApprovalStatus,
      });
    }

    updateProvider(provider.id, {
      payerEnrollments: currentEnrollments,
    });

    addToast(`Set ${provider.firstName} ${provider.lastName} × ${payer.name} to ${newStatus} (Saved to Supabase).`, 'success');
  };

  // Save Custom Note Modal
  const handleSaveCustomNote = () => {
    if (!customNoteModal) return;
    const { provider, payer, noteText } = customNoteModal;
    const key = `${provider.id}_${payer.id}`;

    const existingHistory = cellCustomNotes[key]?.history || [];
    const newEntry = {
      note: noteText.trim(),
      updatedBy: currentAccount?.name || currentUser.name || 'Credentialing Specialist',
      updatedAt: new Date().toISOString(),
    };

    setCellCustomNotes((prev) => ({
      ...prev,
      [key]: {
        note: noteText.trim(),
        updatedBy: newEntry.updatedBy,
        updatedAt: newEntry.updatedAt,
        history: [newEntry, ...existingHistory],
      },
    }));

    setCellOverrides((prev) => ({
      ...prev,
      [key]: 'Custom',
    }));

    setCustomNoteModal(null);
    addToast(`Saved custom explanation for ${provider.firstName} ${provider.lastName} × ${payer.name}.`, 'success');
  };

  // Save Comment Modal
  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCellComment || !newCommentText.trim()) return;

    const newComment: MatrixCellComment = {
      id: `comm-${Date.now()}`,
      providerId: activeCellComment.provider.id,
      payerId: activeCellComment.payer.id,
      comment: newCommentText.trim(),
      authorName: currentAccount?.name || currentUser.name || 'Credentialing User',
      authorRole: currentAccount?.role || 'Staff',
      timestamp: new Date().toISOString(),
      status: activeCellComment.currentStatus,
    };

    setCommentsHistory((prev) => [newComment, ...prev]);
    saveDocument('comments', newComment.id, newComment).catch(console.error);
    setNewCommentText('');
    addToast('Comment logged and synced to 360 profile.', 'success');
  };

  const handleStartEditComment = (comm: MatrixCellComment) => {
    setEditingCommentId(comm.id);
    setEditingCommentText(comm.comment);
  };

  const handleSaveEditComment = (commentId: string) => {
    if (!editingCommentText.trim()) return;
    setCommentsHistory((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, comment: editingCommentText.trim() } : c))
    );
    saveDocument('comments', commentId, {
      id: commentId,
      comment: editingCommentText.trim(),
      updatedAt: new Date().toISOString(),
    }).catch(console.error);
    setEditingCommentId(null);
    setEditingCommentText('');
    addToast('Comment updated successfully.', 'success');
  };

  const handleDeleteComment = (commentId: string) => {
    setCommentsHistory((prev) => prev.filter((c) => c.id !== commentId));
    deleteDocument('comments', commentId).catch(console.error);
    addToast('Comment deleted successfully.', 'success');
  };

  // Open Reminder Modal (strictly defaults to active system-account employee, NEVER clinical staff)
  const handleOpenReminder = (provider: Provider, payer: Payer) => {
    const currentAccEmail = (currentAccount?.email || '').trim().toLowerCase();
    const defaultRecipient =
      (currentAccEmail && eligibleAccountRecipients.some((a) => a.email === currentAccEmail) ? currentAccEmail : '') ||
      eligibleAccountRecipients[0]?.email ||
      '';
    setReminderModal({
      provider,
      payer,
      recipientEmail: defaultRecipient,
      reminderDate: formatDateMMDDYYYY(new Date(Date.now() + 7 * 86400000)),
      reminderTime: '09:00',
      subject: `Credentialing Follow-up Required: ${provider.firstName} ${provider.lastName} × ${payer.name}`,
      body: `Hello,\n\nPlease follow up on the credentialing status for clinician ${provider.firstName} ${provider.lastName} (NPI: ${provider.npi}) with payer ${payer.name}.\n\nCurrent Status: ${getCellStatus(provider.id, payer.id)}\nPortal: ${payer.portalUrl || payer.submissionMethod || 'Online Portal'}\n\nThank you,\nCredentialing Team`,
      isSending: false,
    });
  };

  // Schedule or Send Reminder via AESAS + Resend Engine (PST)
  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderModal) return;

    const cleanRecipient = (reminderModal.recipientEmail || '').trim().toLowerCase();
    if (!cleanRecipient || !cleanRecipient.includes('@')) {
      addToast('Please select a system-account employee email before setting a reminder.', 'error');
      return;
    }
    if (clinicalStaffEmailSet.has(cleanRecipient)) {
      addToast('Mail blocked: Clinical staff added to the system cannot receive reminder emails.', 'error');
      return;
    }
    if (!eligibleAccountRecipients.some((a) => a.email === cleanRecipient)) {
      addToast('Mail blocked: Recipient must be an employee with an active system account.', 'error');
      return;
    }

    setReminderModal((prev) => (prev ? { ...prev, recipientEmail: cleanRecipient, isSending: true } : null));

    try {
      const targetTime = reminderModal.reminderTime || '09:00';
      const queueRes = await safeFetchJson('/api/aesas/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateCode: 'pending_reminder',
          recipientEmail: cleanRecipient,
          subject: reminderModal.subject,
          customBody: reminderModal.body,
          scheduledDate: reminderModal.reminderDate,
          scheduledTime: targetTime,
          employeeId: reminderModal.provider.id,
          employeeName: `${reminderModal.provider.firstName} ${reminderModal.provider.lastName}`,
          payerId: reminderModal.payer.id,
          payerName: reminderModal.payer.name,
          entityId: reminderModal.provider.primaryEntityId || 'ent-1',
          responsiblePerson: currentAccount?.name || currentUser.name || 'Credentialing Specialist',
          createdBy: currentAccount?.name || currentUser.name || 'Credentialing Specialist',
          autoRepeatDaily: false,
        }),
      });

      const resData = queueRes.data || {};
      const isOk = Boolean(queueRes.success && resData.success !== false);
      const isSimulated = Boolean(isOk && resData.simulated);
      const isImmediate = resData.mode === 'immediate';

      const newLog: MatrixReminderLog = {
        id: resData.reminder?.id || `rem-${Date.now()}`,
        providerId: reminderModal.provider.id,
        providerName: `${reminderModal.provider.firstName} ${reminderModal.provider.lastName}`,
        payerId: reminderModal.payer.id,
        payerName: reminderModal.payer.name,
        recipientEmail: cleanRecipient,
        reminderDate: reminderModal.reminderDate,
        reminderTime: targetTime,
        sentAt: new Date().toISOString(),
        sentBy: currentAccount?.name || currentUser.name || 'Credentialing Specialist',
        status: !isOk ? 'Failed' : isSimulated ? 'Simulated' : isImmediate ? 'Sent' : 'Scheduled',
        messageId: resData.scheduledResendId || resData.confirmationResendId || resData.resendId,
        failureReason: !isOk || isSimulated ? (queueRes.error || resData.error) : undefined,
      };
      setReminderLogs((prev) => [newLog, ...prev]);

      if (!isOk) {
        throw new Error(queueRes.error || resData.error || 'Failed to dispatch reminder email via Resend');
      }

      if (isSimulated) {
        setSuccessInfo({
          title: 'Email Key Missing on Server (Simulated)',
          message:
            resData.error ||
            `Reminder saved locally for ${cleanRecipient}, but RESEND_API_KEY is not configured on this deployment so no real email was sent.`,
        });
        setShowSuccessModal(true);
        setReminderModal(null);
        addToast('RESEND_API_KEY not configured on server — logged in simulation mode.', 'error');
        return;
      }

      const scheduleDeliveryNote = resData.advanceScheduled
        ? `Scheduled via Resend to deliver 2 days before (${resData.advanceScheduledDate}) and on ${reminderModal.reminderDate} at ${targetTime} PST to ${cleanRecipient}.`
        : resData.resendScheduled
        ? `Scheduled in Resend Dashboard (ID: ${resData.scheduledResendId}) to deliver ONLY on ${reminderModal.reminderDate} at ${targetTime} PST to ${cleanRecipient}.`
        : `Queued in AESAS to deliver ${resData.advanceScheduledDate ? `2 days before (${resData.advanceScheduledDate}) and ` : ''}on ${reminderModal.reminderDate} at ${targetTime} PST to ${cleanRecipient}.`;

      setSuccessInfo({
        title: isImmediate ? 'AESAS Reminder Dispatched' : 'Reminder Scheduled (No Creation Email Sent)',
        message: isImmediate
          ? `Email reminder successfully dispatched via Resend to ${cleanRecipient}${resData.resendId ? ` (ID: ${resData.resendId})` : ''}.`
          : scheduleDeliveryNote,
      });
      setShowSuccessModal(true);
      setReminderModal(null);
      addToast(
        isImmediate
          ? `Reminder dispatched via Resend to ${cleanRecipient}.`
          : resData.advanceScheduled
          ? `Reminder scheduled for 2 days before (${resData.advanceScheduledDate}) and ${reminderModal.reminderDate} at ${targetTime} PST.`
          : `Reminder scheduled for ${reminderModal.reminderDate} at ${targetTime} PST (${cleanRecipient}).`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || 'Failed to dispatch reminder', 'error');
      setReminderModal((prev) => (prev ? { ...prev, isSending: false } : null));
    }
  };

  const handleClearReminderHistory = async () => {
    setIsClearingHistory(true);
    try {
      const clearRes = await safeFetchJson('/api/aesas/logs', { method: 'DELETE' });
      if (!clearRes.success) {
        throw new Error(clearRes.error || 'Failed to clear server dispatch logs');
      }
      setReminderLogs([]);
      setServerDispatchLogs([]);
      safeStorage.removeItem('cred_manage_reminder_logs');
      addToast('AESAS reminder dispatch history cleared.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Failed to clear reminder history', 'error');
    } finally {
      setIsClearingHistory(false);
    }
  };

  // Save Recredentialing Date
  const handleSaveRecredentialingDate = () => {
    if (!recredModalStaff || !recredInputDate) return;
    updateProvider(recredModalStaff.id, {
      recredentialingDueDate: recredInputDate,
    } as any);

    setSuccessInfo({
      title: 'Recredentialing Date Updated',
      message: `${recredModalStaff.firstName} ${recredModalStaff.lastName}'s recredentialing date set to ${recredInputDate}.`,
    });
    setShowSuccessModal(true);
    setRecredModalStaff(null);
    setRecredInputDate('');
    addToast('Recredentialing date saved successfully.', 'success');
  };

  // Active filter count
  const activeFiltersCount = (
    (searchQuery ? 1 : 0) +
    selectedEntityIds.length +
    selectedDisciplines.length +
    selectedStates.length +
    selectedLocationIds.length +
    selectedClinicianIds.length +
    selectedStaffIds.length +
    selectedPayerIds.length +
    selectedStatuses.length
  );

  const handleClearAllFilters = () => {
    setSelectedEntityIds(entityContextId ? [entityContextId] : []);
    setSelectedDisciplines([]);
    setSelectedStates([]);
    setSelectedLocationIds([]);
    setSelectedClinicianIds([]);
    setSelectedStaffIds([]);
    setSelectedPayerIds([]);
    setSelectedStatuses([]);
    setSearchQuery('');
  };

  const activeIndividualPayer = payers.find((p) => p.id === activeIndividualPayerId) || eligiblePayers[0];

  return (
    <div className="space-y-4 pb-12">
      {/* Top Header Card */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        {onBackToHub && (
          <button
            onClick={onBackToHub}
            className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Clinical Staff Hub</span>
          </button>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <Layers className="w-5 h-5 text-[#2B4C9D]" />
              <span>Manage Insurances &amp; Payer Matrix</span>
            </h2>
            <p className="text-xs text-slate-500">
              Cross-network roster verification, Yes / No / Pending / Not Initiated / Custom status overrides, and AESAS automated reminders (PST).
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowReminderHistory(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-600" />
              <span>Reminders Log ({reminderLogs.length})</span>
            </button>
          </div>
        </div>

        {/* TWO LARGE PROMINENT SELECTION BUTTONS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setViewMode('all_insurances')}
            className={`p-4 rounded-2xl border flex items-center justify-between transition-all cursor-pointer text-left ${
              viewMode === 'all_insurances'
                ? 'bg-blue-50/80 border-[#2B4C9D] ring-2 ring-[#2B4C9D]/20 shadow-xs'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center space-x-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                viewMode === 'all_insurances' ? 'bg-[#2B4C9D] text-white' : 'bg-slate-100 text-slate-600'
              }`}>
                <Table className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">ALL INSURANCES VIEW</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consolidated multi-payer matrix ({eligiblePayers.length} active insurance columns)
                </p>
              </div>
            </div>
            {viewMode === 'all_insurances' && (
              <span className="px-2.5 py-1 bg-[#2B4C9D] text-white text-[10px] font-bold rounded-lg uppercase tracking-wider">
                Active View
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('individual_insurances')}
            className={`p-4 rounded-2xl border flex items-center justify-between transition-all cursor-pointer text-left ${
              viewMode === 'individual_insurances'
                ? 'bg-blue-50/80 border-[#2B4C9D] ring-2 ring-[#2B4C9D]/20 shadow-xs'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center space-x-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                viewMode === 'individual_insurances' ? 'bg-[#2B4C9D] text-white' : 'bg-slate-100 text-slate-600'
              }`}>
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">INDIVIDUAL INSURANCES VIEW</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dedicated per-payer roster breakdown with custom notes &amp; reminders
                </p>
              </div>
            </div>
            {viewMode === 'individual_insurances' && (
              <span className="px-2.5 py-1 bg-[#2B4C9D] text-white text-[10px] font-bold rounded-lg uppercase tracking-wider">
                Active View
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TOP MULTI-SELECT CHECKBOX FILTER SYSTEM */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2.5">
        {/* Row 1: Quick Search + Core Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Search Clinicians
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search staff by name, NPI, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 focus:border-[#2B4C9D]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <MultiSelectDropdown
            label="Entity"
            placeholder="All Entities"
            options={entityOptions}
            selectedValues={selectedEntityIds}
            onChange={setSelectedEntityIds}
          />

          <MultiSelectDropdown
            label="Discipline"
            placeholder="All Disciplines"
            options={disciplineOptions}
            selectedValues={selectedDisciplines}
            onChange={setSelectedDisciplines}
          />

          <MultiSelectDropdown
            label="State"
            placeholder="All States"
            options={stateOptions}
            selectedValues={selectedStates}
            onChange={setSelectedStates}
          />
        </div>

        {/* Row 2: Secondary Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <MultiSelectDropdown
            label="Clinic Location"
            placeholder="All Clinics"
            options={clinicOptions}
            selectedValues={selectedLocationIds}
            onChange={setSelectedLocationIds}
          />

          <MultiSelectDropdown
            label="Clinician"
            placeholder="All Clinicians"
            options={clinicianOptions}
            selectedValues={selectedClinicianIds}
            onChange={setSelectedClinicianIds}
          />

          <MultiSelectDropdown
            label="Credentialing Staff"
            placeholder="All Staff"
            options={staffOptions}
            selectedValues={selectedStaffIds}
            onChange={setSelectedStaffIds}
          />

          <MultiSelectDropdown
            label="Insurance Provider"
            placeholder="All Payers"
            options={payerOptions}
            selectedValues={selectedPayerIds}
            onChange={setSelectedPayerIds}
          />

          <MultiSelectDropdown
            label="Status"
            placeholder="All Statuses"
            options={statusOptions}
            selectedValues={selectedStatuses}
            onChange={setSelectedStatuses}
          />
        </div>

        {/* Filter Summary & Clear All */}
        <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
          <div>
            Showing <strong>{filteredStaff.length}</strong> clinicians across{' '}
            <strong>{eligiblePayers.length}</strong> eligible insurance providers
            {activeFiltersCount > 0 && (
              <span className="text-[#2B4C9D] font-bold ml-2">
                ({activeFiltersCount} filter criteria applied)
              </span>
            )}
          </div>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear All Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. ALL INSURANCES VIEW (CONSOLIDATED MATRIX)                              */}
      {/* ========================================================================= */}
      {viewMode === 'all_insurances' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto max-h-[700px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200 uppercase tracking-wider text-[10px] text-slate-600 font-bold shadow-xs">
                <tr>
                  <th className="py-3 px-4 sticky left-0 z-30 bg-slate-50 border-r border-slate-200 min-w-[220px]">
                    Clinical Staff
                  </th>
                  <th className="py-3 px-3 border-r border-slate-200 text-center min-w-[130px]">
                    Recredentialing Date
                  </th>
                  {eligiblePayers.map((payer) => (
                    <th key={payer.id} className="py-3 px-3 border-r border-slate-200 text-center min-w-[140px]">
                      <div className="truncate max-w-[130px]" title={payer.name}>
                        {payer.name}
                      </div>
                      <span className="text-[9px] font-mono text-slate-500 font-normal block truncate">
                        {payer.type} &bull; {payer.submissionMethod || 'Online'}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={eligiblePayers.length + 2} className="py-12 text-center text-slate-400">
                      No clinical staff matched the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((staff) => {
                    const recredDate = staff.recredentialingDueDate || staff.licenseExpirationDate || 'Not Set';
                    const recredComparable = recredDate !== 'Not Set' ? toComparableDateKey(recredDate) : '';
                    const plus60Comparable = toComparableDateKey(new Date(Date.now() + 60 * 86400000));
                    const isRecredDue = Boolean(recredComparable && plus60Comparable && recredComparable < plus60Comparable);

                    return (
                      <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Clinician Sticky Info */}
                        <td className="py-2.5 px-4 sticky left-0 z-10 bg-white border-r border-slate-200">
                          <div className="font-bold text-slate-900 truncate">
                            {staff.firstName} {staff.lastName}
                            {staff.credentials && <span className="text-slate-500 font-normal ml-1">({staff.credentials})</span>}
                          </div>
                          <div className="flex items-center space-x-2 text-[10px] text-slate-500 mt-0.5">
                            <span className="font-mono text-slate-700 font-bold">{staff.npi || 'No NPI'}</span>
                            <span>&bull;</span>
                            <span className="px-1.5 py-0.2 bg-slate-100 rounded text-slate-700 font-medium">
                              {getProviderDisciplineCode(staff)}
                            </span>
                          </div>
                        </td>

                        {/* Recredentialing Date Column */}
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center">
                          <button
                            onClick={() => {
                              setRecredModalStaff(staff);
                              setRecredInputDate(staff.recredentialingDueDate || '');
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer inline-flex items-center space-x-1 ${
                              isRecredDue
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                            title="Click to update recredentialing date"
                          >
                            <Calendar className="w-3 h-3 text-slate-400" />
                            <span>{recredDate}</span>
                          </button>
                        </td>

                        {/* Payer Matrix Cells */}
                        {eligiblePayers.map((payer) => {
                          const status = getCellStatus(staff.id, payer.id);
                          const cellKey = `${staff.id}_${payer.id}`;
                          const customNote = cellCustomNotes[cellKey]?.note;
                          const cellCommentsCount = commentsHistory.filter(
                            (c) => c.providerId === staff.id && c.payerId === payer.id
                          ).length;

                          const isCatalight = isCatalightPayer(payer.name || payer.id);
                          const isEligibleForCatalight = !isCatalight || isPermittedCatalightSpecialization({
                            specialization: (staff as any).specialization,
                            disciplines: staff.disciplines,
                            providerType: staff.providerType,
                            credentials: staff.credentials,
                          }, catalightLockConfig);

                          return (
                            <td key={payer.id} className="py-2 px-2.5 border-r border-slate-100 text-center">
                              <div className="flex flex-col items-center justify-center space-y-1">
                                <div className="flex items-center justify-center space-x-1">
                                  {isCatalight && !isEligibleForCatalight ? (
                                    <button
                                      type="button"
                                      title={`${getCatalightRestrictionMessage(catalightLockConfig)}${(canUserEdit(currentAccount) || isAdmin) ? ' Click to edit lock.' : ''}`}
                                      onClick={() => {
                                        if (canUserEdit(currentAccount) || isAdmin) {
                                          setShowCatalightLockModal(true);
                                        } else {
                                          addToast(getCatalightRestrictionMessage(catalightLockConfig), 'error');
                                        }
                                      }}
                                      className={`inline-flex items-center px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-semibold ${
                                        (canUserEdit(currentAccount) || isAdmin) ? 'hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 cursor-pointer' : 'cursor-not-allowed'
                                      }`}
                                    >
                                      <Lock className="w-3 h-3 mr-1" />
                                      <span>Restricted</span>
                                    </button>
                                  ) : (
                                    /* Status Switcher Pill */
                                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[10px]">
                                      <button
                                        onClick={() => handleSetCellStatus(staff, payer, 'Yes')}
                                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                                          status === 'Yes'
                                            ? 'bg-emerald-600 text-white shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                        title="Yes (Approved / In-Network)"
                                      >
                                        YES
                                      </button>
                                      <button
                                        onClick={() => handleSetCellStatus(staff, payer, 'No')}
                                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                                          status === 'No'
                                            ? 'bg-rose-600 text-white shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                        title="No (Excluded / Not Contracted)"
                                      >
                                        NO
                                      </button>
                                      <button
                                        onClick={() => handleSetCellStatus(staff, payer, 'Pending')}
                                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                                          status === 'Pending'
                                            ? 'bg-amber-500 text-white shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                        title="Pending (In Review)"
                                      >
                                        PENDING
                                      </button>
                                      <button
                                        onClick={() => handleSetCellStatus(staff, payer, 'Not Initiated')}
                                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer whitespace-nowrap ${
                                          status === 'Not Initiated'
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                        title="Not Initiated (Not Started)"
                                      >
                                        NOT INITIATED
                                      </button>
                                      <button
                                        onClick={() => handleSetCellStatus(staff, payer, 'Custom')}
                                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                                          status === 'Custom'
                                            ? 'bg-sky-600 text-white shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                        }`}
                                        title="Custom Explanation"
                                      >
                                        CUSTOM
                                      </button>
                                    </div>
                                  )}

                                {/* Comment Popup Trigger */}
                                <button
                                  onClick={() => {
                                    setActiveCellComment({
                                      provider: staff,
                                      payer,
                                      currentStatus: status,
                                    });
                                  }}
                                  className={`p-1 rounded hover:bg-slate-100 transition-colors cursor-pointer relative ${
                                    cellCommentsCount > 0 ? 'text-[#2B4C9D]' : 'text-slate-300 hover:text-slate-500'
                                  }`}
                                  title={`View / Add Comments (${cellCommentsCount})`}
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  {cellCommentsCount > 0 && (
                                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#2B4C9D] text-white text-[8px] rounded-full flex items-center justify-center font-bold">
                                      {cellCommentsCount}
                                    </span>
                                  )}
                                </button>

                                {/* Reminder Button */}
                                <button
                                  onClick={() => handleOpenReminder(staff, payer)}
                                  className="p-1 text-slate-300 hover:text-amber-600 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                                  title="Add AESAS Reminder"
                                >
                                  <BellRing className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Custom Note Snippet if present */}
                              {status === 'Custom' && customNote && (
                                <div
                                  onClick={() => handleSetCellStatus(staff, payer, 'Custom')}
                                  className="mt-1 text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 truncate max-w-[130px] cursor-pointer hover:bg-sky-100"
                                  title={customNote}
                                >
                                  {customNote}
                                </div>
                              )}

                              {isCatalight && !isEligibleForCatalight && status === 'Yes' && (
                                <div
                                  className="text-[9px] text-amber-700 bg-amber-50 border border-amber-200 px-1 py-0.5 rounded flex items-center space-x-1 mt-0.5"
                                  title={getCatalightRestrictionMessage(catalightLockConfig)}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  <span>Legacy Ineligible</span>
                                </div>
                              )}
                            </div>
                          </td>

                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. INDIVIDUAL INSURANCES VIEW                                             */}
      {/* ========================================================================= */}
      {viewMode === 'individual_insurances' && (
        <div className="space-y-4">
          {/* Prominent Tab/Button Row for each Eligible Insurance Provider */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-1">
              Select Payer Network Roster:
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-[160px] overflow-y-auto p-1">
              {eligiblePayers.map((payer) => {
                const isSelected = payer.id === activeIndividualPayerId;
                return (
                  <button
                    key={payer.id}
                    onClick={() => setActiveIndividualPayerId(payer.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                      isSelected
                        ? 'bg-[#2B4C9D] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{payer.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                    }`}>
                      {payer.type}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Payer Banner */}
          {activeIndividualPayer && (
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#2B4C9D] flex items-center justify-center font-bold text-sm">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{activeIndividualPayer.name}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                    <span>Type: <strong className="text-slate-700">{activeIndividualPayer.type}</strong></span>
                    <span>&bull;</span>
                    <div className="inline-flex items-center space-x-1.5">
                      <span className="font-semibold text-slate-700">Submission Mode:</span>
                      {canUserEdit(currentAccount) || isAdmin ? (
                        <select
                          value={activeIndividualPayer.submissionMethod || 'Online Portal'}
                          onChange={async (e) => {
                            const newMode = e.target.value;
                            try {
                              await updatePayer(activeIndividualPayer.id, { submissionMethod: newMode as any });
                              addToast(`Submission Mode set to "${newMode}" for ${activeIndividualPayer.name} and saved to Supabase.`, 'success');
                            } catch (err: any) {
                              addToast(`Failed to update Submission Mode: ${err.message || 'Error'}`, 'error');
                            }
                          }}
                          className="px-2 py-0.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2B4C9D] cursor-pointer"
                        >
                          <option value="Online Portal">Online Portal</option>
                          <option value="Portal">Portal</option>
                          <option value="Availity">Availity</option>
                          <option value="Email">Email</option>
                          <option value="State Portal / PAVE">State Portal / PAVE</option>
                          {activeIndividualPayer.submissionMethod &&
                            !['Online Portal', 'Portal', 'Availity', 'Email', 'State Portal / PAVE'].includes(activeIndividualPayer.submissionMethod) && (
                              <option value={activeIndividualPayer.submissionMethod}>{activeIndividualPayer.submissionMethod}</option>
                            )}
                        </select>
                      ) : (
                        <strong className="text-slate-800">{activeIndividualPayer.submissionMethod || 'Online Portal'}</strong>
                      )}
                    </div>
                    <span>&bull;</span>
                    <span>States: {(activeIndividualPayer.statesServed || ['CA']).join(', ')}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-xs">
                {isCatalightPayer(activeIndividualPayer.name || activeIndividualPayer.id) && (canUserEdit(currentAccount) || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => setShowCatalightLockModal(true)}
                    className={`px-3 py-1.5 rounded-xl font-bold border flex items-center space-x-1.5 cursor-pointer transition-colors ${
                      catalightLockConfig.lockEnabled
                        ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    }`}
                    title={getCatalightRestrictionMessage(catalightLockConfig)}
                  >
                    {catalightLockConfig.lockEnabled ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>
                      {catalightLockConfig.lockEnabled
                        ? `Edit Lock (${catalightLockConfig.allowedSpecializations.join(', ')})`
                        : 'Lock: Unlocked (Edit)'}
                    </span>
                  </button>
                )}
                {activeIndividualPayer.portalUrl && (
                  <a
                    href={activeIndividualPayer.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 border border-slate-200 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 flex items-center space-x-1.5"
                  >
                    <span>Payer Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Dedicated Staff Table for Selected Payer */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase tracking-wider text-[10px] text-slate-600 font-bold">
                  <tr>
                    <th className="py-3 px-4">Clinical Staff</th>
                    <th className="py-3 px-3">Discipline</th>
                    <th className="py-3 px-3">Primary Entity</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3">Custom Explanation</th>
                    <th className="py-3 px-3">Recredentialing Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No clinical personnel match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStaff.map((staff) => {
                      if (!activeIndividualPayer) return null;
                      const status = getCellStatus(staff.id, activeIndividualPayer.id);
                      const cellKey = `${staff.id}_${activeIndividualPayer.id}`;
                      const customNote = cellCustomNotes[cellKey]?.note;
                      const cellCommentsCount = commentsHistory.filter(
                        (c) => c.providerId === staff.id && c.payerId === activeIndividualPayer.id
                      ).length;
                      const recredDate = staff.recredentialingDueDate || staff.licenseExpirationDate || 'Not Set';
                      const entityObj = entities.find((e) => e.id === staff.primaryEntityId);

                      return (
                        <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">
                              {staff.firstName} {staff.lastName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              NPI: {staff.npi || '—'}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-semibold text-[11px]">
                              {getProviderDisciplineCode(staff)}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-slate-600">
                            {entityObj?.dba || entityObj?.legalName || '—'}
                          </td>

                          <td className="py-3 px-3 text-center">
                            {(() => {
                              const isCatalight = isCatalightPayer(activeIndividualPayer.name || activeIndividualPayer.id);
                              const isEligibleForCatalight = !isCatalight || isPermittedCatalightSpecialization({
                                specialization: (staff as any).specialization,
                                disciplines: staff.disciplines,
                                providerType: staff.providerType,
                                credentials: staff.credentials,
                              }, catalightLockConfig);

                              if (isCatalight && !isEligibleForCatalight) {
                                return (
                                  <div className="flex flex-col items-center justify-center space-y-1">
                                    <button
                                      type="button"
                                      title={`${getCatalightRestrictionMessage(catalightLockConfig)}${(canUserEdit(currentAccount) || isAdmin) ? ' Click to edit lock.' : ''}`}
                                      onClick={() => {
                                        if (canUserEdit(currentAccount) || isAdmin) {
                                          setShowCatalightLockModal(true);
                                        } else {
                                          addToast(getCatalightRestrictionMessage(catalightLockConfig), 'error');
                                        }
                                      }}
                                      className={`inline-flex items-center px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-semibold ${
                                        (canUserEdit(currentAccount) || isAdmin) ? 'hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 cursor-pointer' : 'cursor-not-allowed'
                                      }`}
                                    >
                                      <Lock className="w-3 h-3 mr-1" />
                                      <span>Restricted</span>
                                    </button>
                                    {status === 'Yes' && (
                                      <div
                                        className="text-[9px] text-amber-700 bg-amber-50 border border-amber-200 px-1 py-0.5 rounded flex items-center space-x-1"
                                        title={getCatalightRestrictionMessage(catalightLockConfig)}
                                      >
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        <span>Legacy Ineligible</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }

                              return (
                                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[10px]">
                                  <button
                                    onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Yes')}
                                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                                      status === 'Yes' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                  >
                                    YES
                                  </button>
                                  <button
                                    onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'No')}
                                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                                      status === 'No' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                  >
                                    NO
                                  </button>
                                  <button
                                    onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Pending')}
                                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                                      status === 'Pending' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                  >
                                    PENDING
                                  </button>
                                  <button
                                    onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Not Initiated')}
                                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all whitespace-nowrap ${
                                      status === 'Not Initiated' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                  >
                                    NOT INITIATED
                                  </button>
                                  <button
                                    onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Custom')}
                                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                                      status === 'Custom' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                  >
                                    CUSTOM
                                  </button>
                                </div>
                              );
                            })()}
                          </td>


                          <td className="py-3 px-3">
                            {status === 'Custom' && customNote ? (
                              <button
                                onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Custom')}
                                className="text-left text-sky-700 bg-sky-50 hover:bg-sky-100 px-2 py-1 rounded border border-sky-200 text-xs truncate max-w-[200px] cursor-pointer"
                              >
                                {customNote}
                              </button>
                            ) : status === 'Custom' ? (
                              <button
                                onClick={() => handleSetCellStatus(staff, activeIndividualPayer, 'Custom')}
                                className="text-xs text-slate-400 hover:text-sky-600 underline cursor-pointer"
                              >
                                Add Note
                              </button>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <button
                              onClick={() => {
                                setRecredModalStaff(staff);
                                setRecredInputDate(staff.recredentialingDueDate || '');
                              }}
                              className="text-slate-700 hover:text-slate-900 font-semibold cursor-pointer flex items-center space-x-1"
                            >
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>{recredDate}</span>
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              <button
                                onClick={() => {
                                  setActiveCellComment({
                                    provider: staff,
                                    payer: activeIndividualPayer,
                                    currentStatus: status,
                                  });
                                }}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>Comments ({cellCommentsCount})</span>
                              </button>

                              <button
                                onClick={() => handleOpenReminder(staff, activeIndividualPayer)}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                              >
                                <BellRing className="w-3.5 h-3.5 text-amber-600" />
                                <span>Remind</span>
                              </button>
                            </div>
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
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: CUSTOM NOTE / EXPLANATION MODAL                                 */}
      {/* ========================================================================= */}
      {customNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Custom Status Explanation</h3>
                <p className="text-xs text-slate-500">
                  {customNoteModal.provider.firstName} {customNoteModal.provider.lastName} &times; {customNoteModal.payer.name}
                </p>
              </div>
              <button
                onClick={() => setCustomNoteModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Enter Custom Explanation / Condition:
              </label>
              <textarea
                rows={3}
                value={customNoteModal.noteText}
                onChange={(e) => setCustomNoteModal((prev) => (prev ? { ...prev, noteText: e.target.value } : null))}
                placeholder="e.g. Group contract billing only; Waiting on CAQH attestation; Delegated credentialing..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800"
              />
            </div>

            {/* Edit History */}
            {(() => {
              const key = `${customNoteModal.provider.id}_${customNoteModal.payer.id}`;
              const history = cellCustomNotes[key]?.history || [];
              if (history.length === 0) return null;

              return (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500">Edit History:</span>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-[11px]">
                    {history.map((h, i) => (
                      <div key={i} className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                        <p className="text-slate-800 font-medium">{h.note}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {h.updatedBy} &bull; {formatDateMMDDYYYY(h.updatedAt, '—')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setCustomNoteModal(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveCustomNote}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#2B4C9D] hover:bg-[#223E80] shadow-xs cursor-pointer"
              >
                Save Custom Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: CELL COMMENT & HISTORY MODAL                                     */}
      {/* ========================================================================= */}
      {activeCellComment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Matrix Cell Comments</h3>
                <p className="text-xs text-slate-500">
                  {activeCellComment.provider.firstName} {activeCellComment.provider.lastName} &times; {activeCellComment.payer.name}
                </p>
              </div>
              <button
                onClick={() => setActiveCellComment(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Comment List */}
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {(() => {
                const comments = commentsHistory.filter(
                  (c) => c.providerId === activeCellComment.provider.id && c.payerId === activeCellComment.payer.id
                );

                if (comments.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No comments logged yet for this clinician/payer combination.
                    </div>
                  );
                }

                return comments.map((comm) => (
                  <div key={comm.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1.5 group">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-bold text-slate-800">{comm.authorName} ({comm.authorRole})</span>
                      <div className="flex items-center space-x-2">
                        <span>{formatDateTimeMMDDYYYY(comm.timestamp, '—')}</span>
                        {(canUserEdit(currentAccount) || isAdmin) && editingCommentId !== comm.id && (
                          <div className="flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditComment(comm)}
                              className="p-1 text-slate-400 hover:text-[#2B4C9D] rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
                              title="Edit comment"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comm.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete comment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {editingCommentId === comm.id ? (
                      <div className="space-y-2 mt-1">
                        <input
                          type="text"
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-[#2B4C9D] rounded-lg text-xs text-slate-800 focus:outline-none"
                          autoFocus
                        />
                        <div className="flex justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => { setEditingCommentId(null); setEditingCommentText(''); }}
                            className="px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditComment(comm.id)}
                            className="px-2.5 py-1 text-[11px] bg-[#2B4C9D] text-white font-semibold rounded cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-700">{comm.comment}</p>
                    )}
                  </div>
                ));
              })()}
            </div>

            {/* Add New Comment */}
            <form onSubmit={handleAddComment} className="pt-2 border-t border-slate-100 space-y-2">
              <input
                type="text"
                placeholder="Add a new audit comment..."
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 text-slate-800"
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setActiveCellComment(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={!newCommentText.trim()}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-[#2B4C9D] hover:bg-[#223E80] rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
                >
                  Post Comment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: AESAS EMAIL REMINDER MODAL                                       */}
      {/* ========================================================================= */}
      {reminderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Schedule AESAS Automated Reminder</h3>
                  <p className="text-xs text-slate-500">Dispatched via Resend API integration</p>
                </div>
              </div>
              <button
                onClick={() => setReminderModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendReminder} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Recipient Email (System-Account Employees Only):
                </label>
                <select
                  required
                  value={reminderModal.recipientEmail}
                  onChange={(e) => setReminderModal((prev) => (prev ? { ...prev, recipientEmail: e.target.value } : null))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800"
                >
                  <option value="">Select employee with system account...</option>
                  {eligibleAccountRecipients.map((acc) => (
                    <option key={acc.email} value={acc.email}>
                      {acc.name} ({acc.email}) — {acc.role}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Mail is sent ONLY at the scheduled PST date &amp; time and only to employees with system accounts (never to clinical staff).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Date of Reminding:
                  </label>
                  <DateInputMMDDYYYY
                    required
                    value={reminderModal.reminderDate}
                    onChange={(val) => setReminderModal((prev) => (prev ? { ...prev, reminderDate: val } : null))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Time of getting email (PST):
                  </label>
                  <input
                    type="time"
                    required
                    value={reminderModal.reminderTime}
                    onChange={(e) => setReminderModal((prev) => (prev ? { ...prev, reminderTime: e.target.value } : null))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Email Subject:
                </label>
                <input
                  type="text"
                  required
                  value={reminderModal.subject}
                  onChange={(e) => setReminderModal((prev) => (prev ? { ...prev, subject: e.target.value } : null))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Message Content:
                </label>
                <textarea
                  rows={4}
                  required
                  value={reminderModal.body}
                  onChange={(e) => setReminderModal((prev) => (prev ? { ...prev, body: e.target.value } : null))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReminderModal(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reminderModal.isSending}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{reminderModal.isSending ? 'Sending...' : 'Dispatch Reminder'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: RECREDENTIALING DATE EDIT MODAL                                  */}
      {/* ========================================================================= */}
      {recredModalStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Update Recredentialing Date</h3>
                <p className="text-xs text-slate-500">
                  {recredModalStaff.firstName} {recredModalStaff.lastName}
                </p>
              </div>
              <button
                onClick={() => setRecredModalStaff(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Recredentialing Due Date:
              </label>
              <DateInputMMDDYYYY
                value={recredInputDate}
                onChange={(val) => setRecredInputDate(val)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setRecredModalStaff(null)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRecredentialingDate}
                disabled={!recredInputDate}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
              >
                Save Date
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DRAWER: REMINDERS HISTORY                                                 */}
      {/* ========================================================================= */}
      {showReminderHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <BellRing className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">AESAS Reminder Dispatch History</h3>
                  <p className="text-xs text-slate-500">Live integration tracking via Resend API (PST)</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {(reminderLogs.length > 0 || serverDispatchLogs.length > 0) && (
                  <button
                    type="button"
                    disabled={isClearingHistory}
                    onClick={handleClearReminderHistory}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isClearingHistory ? 'Clearing...' : 'Clear History'}</span>
                  </button>
                )}
                <button
                  onClick={() => setShowReminderHistory(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-2 pr-1 text-xs">
              {reminderLogs.length === 0 && serverDispatchLogs.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  No automated reminders dispatched yet.
                </div>
              ) : (
                <>
                  {reminderLogs.map((log) => (
                    <div key={log.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {log.providerName} &times; {log.payerName}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'Sent'
                            ? 'bg-emerald-100 text-emerald-800'
                            : log.status === 'Scheduled'
                            ? 'bg-amber-100 text-amber-800'
                            : log.status === 'Simulated'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {log.status}
                        </span>
                      </div>
                      <div className="text-slate-600 text-[11px]">
                        Recipient: <strong className="text-slate-800">{log.recipientEmail}</strong> &bull; Scheduled For: {log.reminderDate || 'Immediate'} at {log.reminderTime || '09:00'} PST
                      </div>
                      {log.messageId && (
                        <div className="text-[10px] font-mono text-slate-500">
                          Resend ID: {log.messageId}
                        </div>
                      )}
                      {log.failureReason && (
                        <div className="text-[10px] text-rose-600">{log.failureReason}</div>
                      )}
                      <div className="text-slate-400 text-[10px]">
                        Initiated by {log.sentBy} on {formatDateTimeMMDDYYYY(log.sentAt, '—')}
                      </div>
                    </div>
                  ))}
                  {serverDispatchLogs
                    .filter((sl) => !reminderLogs.some((rl) => rl.messageId && rl.messageId === sl.resendId))
                    .map((sl) => (
                      <div key={sl.id} className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 truncate max-w-[380px]">
                            {sl.subject || sl.templateCode}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            sl.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-800'
                              : sl.status === 'scheduled'
                              ? 'bg-amber-100 text-amber-800'
                              : sl.status === 'simulated'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {sl.status}
                          </span>
                        </div>
                        <div className="text-slate-600 text-[11px]">
                          To: <strong className="text-slate-800">{sl.recipientEmail || sl.to || '—'}</strong>
                        </div>
                        {sl.resendId && (
                          <div className="text-[10px] font-mono text-slate-500">
                            Resend ID: {sl.resendId}
                          </div>
                        )}
                        {(sl.error || sl.note) && (
                          <div className={`text-[10px] ${sl.status === 'failed' || sl.error ? 'text-rose-600' : 'text-slate-500'}`}>
                            {sl.error || sl.note}
                          </div>
                        )}
                        <div className="text-slate-400 text-[10px]">
                          AESAS Dispatch &bull; {sl.timestamp || sl.sentAtPst || formatDateTimeMMDDYYYY(sl.sentAt, '—')}
                        </div>
                      </div>
                    ))}
                </>
              )}
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              {(reminderLogs.length > 0 || serverDispatchLogs.length > 0) ? (
                <button
                  type="button"
                  disabled={isClearingHistory}
                  onClick={handleClearReminderHistory}
                  className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isClearingHistory ? 'Clearing...' : 'Clear All History'}
                </button>
              ) : (
                <div />
              )}
              <button
                onClick={() => setShowReminderHistory(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Animated Success Modal */}
      <AnimatedSuccessModal
        isOpen={showSuccessModal}
        title={successInfo.title}
        message={successInfo.message}
        onClose={() => setShowSuccessModal(false)}
      />

      {/* Catalight Lock Configuration Modal */}
      <CatalightLockModal
        isOpen={showCatalightLockModal}
        onClose={() => setShowCatalightLockModal(false)}
      />
    </div>
  );
};
