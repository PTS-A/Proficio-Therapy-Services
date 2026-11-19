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
  ExternalLink
} from 'lucide-react';
import { safeStorage } from '../../utils/safeStorage';
import { safeFetchJson } from '../../utils/safeFetch';
import { DateInputMMDDYYYY } from '../common/DateInputMMDDYYYY';
import { formatDateMMDDYYYY, formatDateTimeMMDDYYYY, isValidMMDDYYYY } from '../../utils/dateFormat';

export type MatrixStatus = 'Yes' | 'No' | 'Pending' | 'Not Initiated';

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

export interface MatrixReminderLog {
  id: string;
  providerId: string;
  providerName: string;
  payerId: string;
  payerName: string;
  recipientEmail: string;
  sentAt: string;
  sentBy: string;
  status: 'Sent' | 'Simulated' | 'Failed';
  messageId?: string;
  failureReason?: string;
}

export const InsuranceMatrixView: React.FC = () => {
  const { 
    providers, 
    payers, 
    records, 
    entities, 
    locations, 
    currentUser, 
    currentAccount,
    accounts,
    updateProvider,
    updateCredentialingRecord,
    showToast
  } = useCredentialing();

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

  // Discipline selection: ABA, Speech, OT
  const [selectedDiscipline, setSelectedDiscipline] = useState<'ABA' | 'Speech' | 'OT'>('ABA');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntityId, setSelectedEntityId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MatrixStatus>('all');

  // Matrix cell overrides state: key is `${providerId}_${payerId}`
  const [cellOverrides, setCellOverrides] = useState<Record<string, MatrixStatus>>(() => {
    try {
      const saved = safeStorage.getItem('cred_matrix_cell_overrides');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Cell comments state
  const [commentsHistory, setCommentsHistory] = useState<MatrixCellComment[]>(() => {
    try {
      const saved = safeStorage.getItem('cred_matrix_comments_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Reminders state
  const [reminderLogs, setReminderLogs] = useState<MatrixReminderLog[]>(() => {
    try {
      const saved = safeStorage.getItem('cred_matrix_reminder_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Modal / Drawer state for Commenting / Status Editing
  const [activeCell, setActiveCell] = useState<{
    provider: Provider;
    payer: Payer;
    currentStatus: MatrixStatus;
  } | null>(null);
  const [editingStatus, setEditingStatus] = useState<MatrixStatus>('Pending');
  const [newCommentText, setNewCommentText] = useState('');

  // Recredentialing Date edit modal
  const [recredModalStaff, setRecredModalStaff] = useState<Provider | null>(null);
  const [recredInputDate, setRecredInputDate] = useState('');
  const [recredDateError, setRecredDateError] = useState<string | null>(null);

  // Email Reminder Modal state
  const [reminderModal, setReminderModal] = useState<{
    provider: Provider;
    payer: Payer;
    recipientEmail: string;
    subject: string;
    body: string;
    isSending: boolean;
    resultMessage?: string;
  } | null>(null);

  // Reminders Log Drawer toggle
  const [showReminderHistory, setShowReminderHistory] = useState(false);

  // Save changes to safeStorage
  useEffect(() => {
    safeStorage.setItem('cred_matrix_cell_overrides', JSON.stringify(cellOverrides));
  }, [cellOverrides]);

  useEffect(() => {
    safeStorage.setItem('cred_matrix_comments_history', JSON.stringify(commentsHistory));
  }, [commentsHistory]);

  useEffect(() => {
    safeStorage.setItem('cred_matrix_reminder_logs', JSON.stringify(reminderLogs));
  }, [reminderLogs]);

  // Discipline specific Payers (strictly active, non-legacy Supabase payers)
  const filteredPayers = useMemo(() => {
    return payers.filter((p) => {
      if (p.active === false || p.status === 'Legacy' || p.isApproved === false) return false;
      // If payer has explicit discipline tags or supported disciplines
      const pDisciplines = (p as any).disciplines || (p as any).supportedDisciplines;
      if (Array.isArray(pDisciplines) && pDisciplines.length > 0) {
        if (!pDisciplines.includes(selectedDiscipline)) return false;
      }
      return true;
    });
  }, [payers, selectedDiscipline]);

  // Discipline specific Staff
  const filteredStaff = useMemo(() => {
    return providers.filter((p) => {
      // 1. Discipline check
      const matchDisc = (p.disciplines && p.disciplines.includes(selectedDiscipline)) ||
        (selectedDiscipline === 'ABA' && (p.providerType === 'BCBA' || p.providerType === 'RBT')) ||
        (selectedDiscipline === 'Speech' && (p.providerType === 'SLP' || p.providerType === 'SLPA')) ||
        (selectedDiscipline === 'OT' && (p.providerType === 'OTR/L' || p.providerType === 'COTA'));
      if (!matchDisc) return false;

      // 2. Entity check
      if (selectedEntityId !== 'all') {
        const matchesEntity = p.primaryEntityId === selectedEntityId || (p.entityIds && p.entityIds.includes(selectedEntityId));
        if (!matchesEntity) return false;
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
        const npi = (p.npi || '').toLowerCase();
        if (!fullName.includes(q) && !npi.includes(q)) return false;
      }

      return true;
    });
  }, [providers, selectedDiscipline, selectedEntityId, searchQuery]);

  // Helper to calculate cell status (Supabase provider enrollments & records take precedence)
  const getCellStatus = (providerId: string, payerId: string): MatrixStatus => {
    // 1. Check live Supabase provider's payerEnrollments
    const prov = providers.find((p) => p.id === providerId);
    const enr = prov?.payerEnrollments?.find((e) => e.payerId === payerId);
    if (enr) {
      const statusLower = (enr.status || enr.approvalStatus || '').toLowerCase();
      if (statusLower.includes('not initiated') || statusLower === 'not_initiated' || statusLower.includes('not enrolled')) {
        return 'Not Initiated';
      }
      if (statusLower.includes('in-network') || statusLower.includes('effective') || statusLower.includes('approved') || statusLower.includes('contracted')) {
        return 'Yes';
      }
      if (statusLower.includes('pending') || statusLower.includes('review') || statusLower.includes('in progress') || statusLower.includes('submitted')) {
        return 'Pending';
      }
      if (statusLower.includes('closed') || statusLower.includes('not applicable') || statusLower.includes('terminated')) {
        return 'No';
      }
    }

    // 2. Check live Supabase credentialing records
    const rec = records.find((r) => r.providerId === providerId && r.payerId === payerId);
    if (rec) {
      if (['Approved', 'Linked', 'Effective'].includes(rec.stage)) {
        return 'Yes';
      }
      if (['Documents Pending', 'Documents Complete', 'CAQH Pending', 'PAVE Pending', 'Application Preparation', 'Application Submitted', 'Resubmitted', 'Payer Review', 'Linking Pending'].includes(rec.stage)) {
        return 'Pending';
      }
      if (rec.stage === 'Intake') {
        return 'Not Initiated';
      }
    }

    const overrideKey = `${providerId}_${payerId}`;
    if (cellOverrides[overrideKey]) {
      return cellOverrides[overrideKey];
    }

    return 'Not Initiated';
  };

  const displayedStaff = useMemo(() => {
    if (statusFilter === 'all') return filteredStaff;
    return filteredStaff.filter((staff) =>
      filteredPayers.some((pyr) => getCellStatus(staff.id, pyr.id) === statusFilter)
    );
  }, [filteredStaff, filteredPayers, statusFilter, providers, records, cellOverrides]);

  // Open modal for cell inspection and commenting
  const handleOpenCellDetail = (provider: Provider, payer: Payer) => {
    const current = getCellStatus(provider.id, payer.id);
    setActiveCell({
      provider,
      payer,
      currentStatus: current,
    });
    setEditingStatus(current);
    setNewCommentText('');
  };

  // Save status change & comment
  const handleSaveCellDetail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCell) return;

    const cellKey = `${activeCell.provider.id}_${activeCell.payer.id}`;
    
    // Clear any stale local override since Supabase payerEnrollments is the source of truth
    setCellOverrides((prev) => {
      if (!(cellKey in prev)) return prev;
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });

    // Persist status change to Supabase provider record payerEnrollments
    const currentEnrollments = Array.isArray(activeCell.provider.payerEnrollments)
      ? [...activeCell.provider.payerEnrollments]
      : [];
    const existingEnrollmentIdx = currentEnrollments.findIndex(
      (enr) => enr.payerId === activeCell.payer.id
    );

    const mappedStatus =
      editingStatus === 'Yes'
        ? 'Approved'
        : editingStatus === 'Pending'
        ? 'Application In Progress'
        : editingStatus === 'Not Initiated'
        ? 'Not Initiated'
        : 'Closed';
    const noteText = newCommentText.trim() ? newCommentText.trim() : `Status updated to ${editingStatus}`;

    if (existingEnrollmentIdx >= 0) {
      currentEnrollments[existingEnrollmentIdx] = {
        ...currentEnrollments[existingEnrollmentIdx],
        status: mappedStatus,
        approvalStatus: editingStatus === 'Not Initiated' ? 'Not Initiated' : editingStatus === 'Yes' ? 'Approved' : editingStatus === 'Pending' ? 'Pending' : 'Not Applicable',
        notes: noteText,
      };
    } else {
      currentEnrollments.push({
        payerId: activeCell.payer.id,
        payerName: activeCell.payer.name,
        status: mappedStatus,
        approvalStatus: editingStatus === 'Not Initiated' ? 'Not Initiated' : editingStatus === 'Yes' ? 'Approved' : editingStatus === 'Pending' ? 'Pending' : 'Not Applicable',
        notes: noteText,
      });
    }

    updateProvider(activeCell.provider.id, {
      payerEnrollments: currentEnrollments,
    });

    // If comment was provided, record it
    if (newCommentText.trim()) {
      const newComment: MatrixCellComment = {
        id: `com-mat-${Date.now()}`,
        providerId: activeCell.provider.id,
        payerId: activeCell.payer.id,
        comment: newCommentText.trim(),
        authorName: currentAccount?.name || currentUser.name || 'Credentialing Specialist',
        authorRole: currentAccount?.systemRole || currentUser.role || 'Specialist',
        timestamp: new Date().toISOString(),
        status: editingStatus,
      };
      setCommentsHistory((prev) => [newComment, ...prev]);
    }

    showToast(`Status for ${activeCell.provider.firstName} ${activeCell.provider.lastName} - ${activeCell.payer.name} updated to ${editingStatus} and saved to Supabase.`, 'success');
    setActiveCell(null);
  };

  // Open Recredentialing Date Modal
  const handleOpenRecredModal = (staff: Provider) => {
    setRecredModalStaff(staff);
    setRecredInputDate(formatDateMMDDYYYY(staff.recredentialingDate || '', ''));
    setRecredDateError(null);
  };

  const handleSaveRecredDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recredModalStaff) return;

    const normalizedDate = formatDateMMDDYYYY(recredInputDate, '');
    if (recredInputDate && !isValidMMDDYYYY(normalizedDate)) {
      setRecredDateError('Please enter a valid date in MM-DD-YYYY format.');
      return;
    }

    updateProvider(recredModalStaff.id, {
      recredentialingDate: normalizedDate || undefined,
    });

    showToast(`Updated Recredentialing Date for ${recredModalStaff.firstName} ${recredModalStaff.lastName} to ${normalizedDate || 'None'}.`, 'success');
    setRecredModalStaff(null);
  };

  // Open Email Reminder Modal (strictly defaults to system-account employee, NEVER clinical staff)
  const handleOpenReminderModal = (provider: Provider, payer: Payer) => {
    const currentAccEmail = (currentAccount?.email || '').trim().toLowerCase();
    const recipient =
      (currentAccEmail && eligibleAccountRecipients.some((a) => a.email === currentAccEmail) ? currentAccEmail : '') ||
      eligibleAccountRecipients[0]?.email ||
      '';

    setReminderModal({
      provider,
      payer,
      recipientEmail: recipient,
      subject: `Credentialing Status Follow-Up: ${provider.firstName} ${provider.lastName} (${provider.providerType}) - ${payer.name}`,
      body: `Dear Credentialing Team,\n\nWe are following up regarding the in-progress credentialing application and panel enrollment for rendering clinician ${provider.firstName} ${provider.lastName}, ${provider.credentials} (NPI: ${provider.npi || 'Pending'}) with ${payer.name}.\n\nPlease confirm if any additional documentation or signatures are required to finalize network approval and effective status.\n\nThank you,\n${currentAccount?.name || currentUser.name || 'AGES & Proficio Credentialing Operations'}\ncredentialing@ageslearningsolutions.com`,
      isSending: false,
    });
  };

  // Execute Email Reminder via backend Resend integration
  const handleExecuteSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderModal) return;

    const cleanRecipient = (reminderModal.recipientEmail || '').trim().toLowerCase();
    if (!cleanRecipient || !cleanRecipient.includes('@')) {
      setReminderModal((prev) =>
        prev ? { ...prev, isSending: false, resultMessage: 'Please select a system-account employee email address.' } : null
      );
      return;
    }
    if (clinicalStaffEmailSet.has(cleanRecipient) || !eligibleAccountRecipients.some((a) => a.email === cleanRecipient)) {
      setReminderModal((prev) =>
        prev
          ? {
              ...prev,
              isSending: false,
              resultMessage: 'Blocked: Emails can ONLY be sent to employees with active system accounts (never to clinical staff).',
            }
          : null
      );
      return;
    }

    setReminderModal((prev) => (prev ? { ...prev, recipientEmail: cleanRecipient, isSending: true, resultMessage: undefined } : null));

    try {
      const sendRes = await safeFetchJson('/api/aesas/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: cleanRecipient,
          subject: reminderModal.subject,
          body: reminderModal.body,
          templateCode: 'matrix_reminder',
          metadata: {
            providerId: reminderModal.provider.id,
            payerId: reminderModal.payer.id,
            initiatedBy: currentAccount?.name || currentUser.name,
          },
        }),
      });

      const resData = sendRes.data || {};
      const isSent = Boolean(sendRes.success && resData.success !== false);
      const isSimulated = Boolean(isSent && resData.simulated);

      const newLog: MatrixReminderLog = {
        id: `rem-${Date.now()}`,
        providerId: reminderModal.provider.id,
        providerName: `${reminderModal.provider.firstName} ${reminderModal.provider.lastName}`,
        payerId: reminderModal.payer.id,
        payerName: reminderModal.payer.name,
        recipientEmail: cleanRecipient,
        sentAt: new Date().toISOString(),
        sentBy: currentAccount?.name || currentUser.name || 'Credentialing User',
        status: !isSent ? 'Failed' : isSimulated ? 'Simulated' : 'Sent',
        messageId: resData.resendId,
        failureReason: sendRes.error || resData.error,
      };

      setReminderLogs((prev) => [newLog, ...prev]);

      if (isSent) {
        showToast(
          isSimulated
            ? `Reminder logged in simulation mode for ${cleanRecipient}. Set Resend API Key in AESAS Alerts for live email delivery.`
            : `Email reminder successfully dispatched via Resend to ${cleanRecipient}.`,
          isSimulated ? 'info' : 'success'
        );
        setReminderModal(null);
      } else {
        setReminderModal((prev) => prev ? { ...prev, isSending: false, resultMessage: sendRes.error || resData.error || 'Failed to dispatch email.' } : null);
      }
    } catch (err: any) {
      setReminderModal((prev) => prev ? { ...prev, isSending: false, resultMessage: err.message || 'Network error dispatching email.' } : null);
    }
  };

  const handleClearReminderLogs = async () => {
    try {
      await safeFetchJson('/api/aesas/logs', { method: 'DELETE' });
      setReminderLogs([]);
      safeStorage.removeItem('cred_matrix_reminder_logs');
      showToast('Reminder dispatch history cleared.', 'info');
    } catch {
      showToast('Failed to clear reminder logs.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Discipline Selector */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#2B4C9D]/10 text-[#2B4C9D] flex items-center justify-center font-bold">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <span>Insurance Matrix Directory</span>
                  <span className="text-xs px-2.5 py-0.5 bg-blue-50 text-blue-700 font-bold rounded-full border border-blue-200">
                    Discipline Specific
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Clinical staff rows mapped against insurance providers with inline Yes / No / Pending / Not Initiated statuses, audit comments, and one-click reminders.
                </p>
              </div>
            </div>
          </div>

          {/* Discipline Navigation Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(['ABA', 'Speech', 'OT'] as const).map((disc) => (
              <button
                key={disc}
                onClick={() => setSelectedDiscipline(disc)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedDiscipline === disc
                    ? 'bg-[#2B4C9D] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {disc} ({providers.filter((p) => p.disciplines?.includes(disc) || (disc === 'ABA' && (p.providerType === 'BCBA' || p.providerType === 'RBT'))).length})
              </button>
            ))}
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search clinician name or NPI..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
            />
          </div>

          <div>
            <select
              value={selectedEntityId}
              onChange={(e) => setSelectedEntityId(e.target.value)}
              className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
            >
              <option value="all">All Legal Entities</option>
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.legalName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | MatrixStatus)}
              className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
            >
              <option value="all">All Statuses</option>
              <option value="Yes">Yes (Approved)</option>
              <option value="Pending">Pending (In Review)</option>
              <option value="Not Initiated">Not Initiated</option>
              <option value="No">No (Not Enrolled)</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => setShowReminderHistory(!showReminderHistory)}
              className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>Reminder Logs ({reminderLogs.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Reminder History Drawer / Panel */}
      {showReminderHistory && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#2B4C9D]" />
              <span>Resend Reminder Dispatch Audit Trail</span>
            </h3>
            <div className="flex items-center gap-2">
              {reminderLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearReminderLogs}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                >
                  Clear History
                </button>
              )}
              <button onClick={() => setShowReminderHistory(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {reminderLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No email reminders have been sent yet. Click the reminder bell in any matrix cell to initiate a follow-up.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-60 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                  <tr>
                    <th className="py-2 px-3">Date / Time</th>
                    <th className="py-2 px-3">Clinician</th>
                    <th className="py-2 px-3">Insurance Network</th>
                    <th className="py-2 px-3">Recipient</th>
                    <th className="py-2 px-3">Sent By</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reminderLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        {formatDateTimeMMDDYYYY(log.sentAt, '—')}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">{log.providerName}</td>
                      <td className="py-2 px-3 text-slate-700">{log.payerName}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{log.recipientEmail}</td>
                      <td className="py-2 px-3 text-slate-600">{log.sentBy}</td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'Sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {log.status} {log.messageId ? `(ID: ${log.messageId.slice(0, 8)})` : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Primary Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-2">
            <span>{selectedDiscipline} Matrix: {displayedStaff.length} Clinical Staff × {filteredPayers.length} Insurance Payers</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-semibold">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Yes (Approved)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Pending (In Review)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span> Not Initiated
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span> No (Not Enrolled)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[650px] overflow-y-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100/90 sticky top-0 z-20 backdrop-blur-xs text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 min-w-[220px] sticky left-0 bg-slate-100 z-30 shadow-xs">
                  Clinical Staff Member
                </th>
                <th className="py-3 px-3 min-w-[140px] whitespace-nowrap">
                  Recredentialing Date
                </th>
                {filteredPayers.map((pyr) => (
                  <th key={pyr.id} className="py-3 px-3 min-w-[150px] text-center border-l border-slate-200">
                    <div className="font-bold text-slate-800 truncate" title={pyr.name}>{pyr.name}</div>
                    <div className="text-[10px] text-slate-500 font-medium">{pyr.type || 'Commercial'}</div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {displayedStaff.length === 0 ? (
                <tr>
                  <td colSpan={filteredPayers.length + 2} className="py-12 text-center text-slate-400 text-xs">
                    No clinical staff found for discipline {selectedDiscipline} matching your filters.
                  </td>
                </tr>
              ) : (
                displayedStaff.map((staff) => {
                  const entity = entities.find((e) => e.id === staff.primaryEntityId || staff.entityIds?.[0]);
                  return (
                    <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Left Header Column: Staff Name & Metadata */}
                      <td className="py-3 px-4 sticky left-0 bg-white z-10 font-medium text-slate-900 border-r border-slate-100 shadow-2xs">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-7 h-7 rounded-lg bg-[#2B4C9D]/10 text-[#2B4C9D] flex items-center justify-center font-bold text-xs shrink-0">
                            {staff.firstName[0]}{staff.lastName[0]}
                          </div>
                          <div className="truncate">
                            <div className="font-bold text-slate-900 truncate">
                              {staff.firstName} {staff.lastName}
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 truncate">
                              <span className="font-semibold text-slate-700">{staff.providerType || 'BCBA'}</span>
                              <span>•</span>
                              <span>{staff.npiRequired === false ? 'NPI: Not Required' : (staff.npi ? `NPI: ${staff.npi}` : 'NPI: Missing')}</span>
                            </div>
                            {entity && (
                              <div className="text-[9px] text-blue-700 truncate font-medium">
                                {entity.dba || entity.legalName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Recredentialing Date (Replaces Expiry Date) */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          onClick={() => handleOpenRecredModal(staff)}
                          className="flex items-center space-x-1.5 px-2.5 py-1 bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
                          title="Click to edit Recredentialing Date"
                        >
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{staff.recredentialingDate || 'Set Date'}</span>
                        </button>
                      </td>

                      {/* Payers Matrix Cells */}
                      {filteredPayers.map((pyr) => {
                        const status = getCellStatus(staff.id, pyr.id);
                        const cellKey = `${staff.id}_${pyr.id}`;
                        const cellComments = commentsHistory.filter((c) => c.providerId === staff.id && c.payerId === pyr.id);
                        const hasComments = cellComments.length > 0;

                        return (
                          <td key={pyr.id} className="py-2.5 px-2 text-center border-l border-slate-100">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Status Badge Button */}
                              <button
                                onClick={() => handleOpenCellDetail(staff, pyr)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center space-x-1 ${
                                  status === 'Yes'
                                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : status === 'Pending'
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                                    : status === 'Not Initiated'
                                    ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200'
                                }`}
                                title={`Click to change status or add comment for ${staff.firstName} - ${pyr.name}`}
                              >
                                {status === 'Yes' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                                {status === 'Pending' && <Clock className="w-3.5 h-3.5 text-amber-600" />}
                                {status === 'Not Initiated' && <Clock className="w-3.5 h-3.5 text-indigo-500" />}
                                {status === 'No' && <XCircle className="w-3.5 h-3.5 text-slate-400" />}
                                <span>{status}</span>
                              </button>

                              {/* Comment indicator badge if comments exist */}
                              {hasComments && (
                                <button
                                  onClick={() => handleOpenCellDetail(staff, pyr)}
                                  className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[10px] font-bold hover:bg-amber-200 transition-colors"
                                  title={`${cellComments.length} comment(s) on file`}
                                >
                                  {cellComments.length}
                                </button>
                              )}

                              {/* Inline Send Reminder Button for Pending / Action items */}
                              {status === 'Pending' && (
                                <button
                                  onClick={() => handleOpenReminderModal(staff, pyr)}
                                  className="p-1 rounded-md text-blue-600 hover:text-blue-800 hover:bg-blue-50 transition-colors cursor-pointer"
                                  title="Send Email Reminder via Resend"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                </button>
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

      {/* Cell Detail / Status Edit & Commenting Modal */}
      {activeCell && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Staff Credentialing Status & Notes
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeCell.provider.firstName} {activeCell.provider.lastName} ➔ {activeCell.payer.name}
                </p>
              </div>
              <button onClick={() => setActiveCell(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCellDetail} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Matrix Status *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Yes', 'Pending', 'Not Initiated', 'No'] as MatrixStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditingStatus(st)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        editingStatus === st
                          ? st === 'Yes'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : st === 'Pending'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : st === 'Not Initiated'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-700 text-white border-slate-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {editingStatus === st && <Check className="w-3.5 h-3.5" />}
                      <span>{st}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Add Clinical Note / Status Comment
                </label>
                <textarea
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  placeholder="Record verification updates, committee follow-up notes, or pending items..."
                  rows={3}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
                />
              </div>

              {/* Comment History for this cell */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-700">Audit & Change History</div>
                {commentsHistory
                  .filter((c) => c.providerId === activeCell.provider.id && c.payerId === activeCell.payer.id)
                  .map((c) => (
                    <div key={c.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-bold text-slate-700">{c.authorName} ({c.authorRole})</span>
                        <span>{formatDateTimeMMDDYYYY(c.timestamp, '—')}</span>
                      </div>
                      <p className="text-slate-700">{c.comment}</p>
                    </div>
                  ))}
                {commentsHistory.filter((c) => c.providerId === activeCell.provider.id && c.payerId === activeCell.payer.id).length === 0 && (
                  <div className="text-[11px] text-slate-400 italic">No notes recorded for this relationship yet.</div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  Save Status & Notes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recredentialing Date Modal (Replaces Expiry Date) */}
      {recredModalStaff && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Update Recredentialing Date
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {recredModalStaff.firstName} {recredModalStaff.lastName} ({recredModalStaff.providerType || 'BCBA'})
                </p>
              </div>
              <button onClick={() => setRecredModalStaff(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRecredDate} className="p-5 space-y-4">
              {recredDateError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{recredDateError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Recredentialing Date (MM-DD-YYYY) *
                </label>
                <DateInputMMDDYYYY
                  value={recredInputDate}
                  onChange={(val) => {
                    setRecredInputDate(val);
                    setRecredDateError(null);
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D] font-medium"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Scheduled cycle recredentialing date for payer contracts and state licenses.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRecredModalStaff(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  Save Recredentialing Date
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Reminder Modal */}
      {reminderModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <Mail className="w-5 h-5 text-[#2B4C9D]" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Dispatch Insurance Reminder
                  </h3>
                  <p className="text-xs text-slate-500">
                    Via Resend Healthcare Operations API
                  </p>
                </div>
              </div>
              <button onClick={() => setReminderModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteSendReminder} className="p-5 space-y-4">
              {reminderModal.resultMessage && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{reminderModal.resultMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Recipient System-Account Employee *
                </label>
                <select
                  value={reminderModal.recipientEmail}
                  onChange={(e) => setReminderModal({ ...reminderModal, recipientEmail: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D]"
                  required
                >
                  <option value="">Select employee with system account...</option>
                  {eligibleAccountRecipients.map((acc) => (
                    <option key={acc.email} value={acc.email}>
                      {acc.name} ({acc.email}) — {acc.role}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Restricted strictly to employees with active system accounts (never clinical staff).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Email Subject *
                </label>
                <input
                  type="text"
                  value={reminderModal.subject}
                  onChange={(e) => setReminderModal({ ...reminderModal, subject: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D] font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Message Body *
                </label>
                <textarea
                  value={reminderModal.body}
                  onChange={(e) => setReminderModal({ ...reminderModal, body: e.target.value })}
                  rows={6}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#2B4C9D] font-mono leading-relaxed"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReminderModal(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50"
                  disabled={reminderModal.isSending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reminderModal.isSending}
                  className="flex items-center space-x-1.5 px-5 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{reminderModal.isSending ? 'Sending via Resend...' : 'Send Reminder Email'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InsuranceMatrixView;
