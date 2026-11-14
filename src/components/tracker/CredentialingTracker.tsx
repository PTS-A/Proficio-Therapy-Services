import React, { useState, useMemo } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { 
  CredentialingRecord, 
  CredentialingStage, 
  Discipline 
} from '../../types';
import { 
  AlertCircle, 
  AlertTriangle, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  Download, 
  Eye, 
  FileText,
  Grid, 
  Layers, 
  Link2, 
  Plus, 
  Search, 
  ShieldAlert, 
  ShieldCheck, 
  Table, 
  X,
  Filter
} from 'lucide-react';
import { AdminApproveModal } from '../modals/AdminApproveModal';
import { MultiSelectDropdown, MultiSelectOption } from '../common/MultiSelectDropdown';
import { isCredentialingStaffAccount } from '../../utils/rbac';
import { formatDateMMDDYYYY, getTodayMMDDYYYY } from '../../utils/dateFormat';

interface CredentialingTrackerProps {
  onSelectRecord: (recordId: string) => void;
  onOpenNewApplication: () => void;
}

export const CredentialingTracker: React.FC<CredentialingTrackerProps> = ({
  onSelectRecord,
  onOpenNewApplication,
}) => {
  const {
    records,
    providers,
    payers,
    entities,
    locations,
    isAdmin,
    filters,
    setFilters,
    resetFilters,
    getFilteredRecords,
    stageConfigs,
    currentAccount,
    accounts,
    users,
  } = useCredentialing();

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [adminApproveRecord, setAdminApproveRecord] = useState<CredentialingRecord | null>(null);

  const filteredRecords = getFilteredRecords();

  // Compute entity-scoped base records for category switch tabs
  const baseScopedRecords = useMemo(() => {
    return records.filter((rec) => {
      const provider = providers.find((p) => p.id === rec.providerId);
      const norm = (id?: string) => (!id ? '' : id === 'ent-2' ? 'ent-pstg-inc' : id);
      const isProviderLinkedToEntity = (targetId: string): boolean => {
        if (!provider) return false;
        const nTarget = norm(targetId);
        if (norm(provider.primaryEntityId) === nTarget) return true;
        if (provider.entityIds && provider.entityIds.some((eid) => norm(eid) === nTarget)) return true;
        return false;
      };

      if (filters.entityIds && filters.entityIds.length > 0) {
        return filters.entityIds.some((id) => {
          const nId = norm(id);
          const recEnt = norm(rec.entityId) || norm(provider?.primaryEntityId);
          return isProviderLinkedToEntity(id) && recEnt === nId;
        });
      } else if (filters.entityId && filters.entityId !== 'All') {
        const nId = norm(filters.entityId);
        const recEnt = norm(rec.entityId) || norm(provider?.primaryEntityId);
        return isProviderLinkedToEntity(filters.entityId) && recEnt === nId;
      }
      return true;
    });
  }, [records, providers, filters.entityIds, filters.entityId]);

  // Status Category Totals for Quick-Switch Tabs (Scoped to active entity)
  const approvedTotalCount = baseScopedRecords.filter(r => ['Approved', 'Linked', 'Effective'].includes(r.stage)).length;
  const pendingTotalCount = baseScopedRecords.filter(r => ['Intake', 'Documents Pending', 'Documents Complete', 'CAQH Pending', 'PAVE Pending', 'Application Preparation', 'Linking Pending', 'Payer Review', 'Application Submitted', 'Resubmitted'].includes(r.stage) && !r.isOverdue).length;
  const requiringActionTotalCount = baseScopedRecords.filter(r => ['Action Required', 'Additional Documents Requested', 'Correction Required', 'Overdue', 'Recredentialing Due'].includes(r.stage) || r.isOverdue).length;
  const overdueTotalCount = baseScopedRecords.filter(r => r.isOverdue || r.stage === 'Overdue').length;

  const STAGES: CredentialingStage[] = stageConfigs?.map((s) => s.name) || [
    'Intake',
    'Documents Pending',
    'Documents Complete',
    'CAQH Pending',
    'PAVE Pending',
    'Application Preparation',
    'Application Submitted',
    'Payer Review',
    'Additional Documents Requested',
    'Correction Required',
    'Resubmitted',
    'Approved',
    'Linking Pending',
    'Linked',
    'Effective',
    'Closed / Not Contracted',
    'Recredentialing Due',
    'Overdue',
  ];

  const getStageBadge = (stage: CredentialingStage, isOverdue: boolean) => {
    if (isOverdue || stage === 'Overdue') {
      return (
        <span className="inline-flex items-center space-x-1 bg-rose-100 text-rose-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-rose-200">
          <ShieldAlert className="w-3 h-3 text-rose-700" />
          <span>{stage === 'Overdue' ? 'Overdue' : 'Overdue Follow-up'}</span>
        </span>
      );
    }

    switch (stage) {
      case 'Approved':
      case 'Linked':
      case 'Effective':
        return (
          <span className="inline-flex items-center space-x-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-700" />
            <span>{stage}</span>
          </span>
        );
      case 'Linking Pending':
        return (
          <span className="inline-flex items-center space-x-1 bg-purple-100 text-purple-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-purple-200">
            <Link2 className="w-3 h-3 text-purple-700" />
            <span>Linking Pending</span>
          </span>
        );
      case 'CAQH Pending':
        return (
          <span className="inline-flex items-center space-x-1 bg-indigo-100 text-indigo-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-indigo-200">
            <Layers className="w-3 h-3 text-indigo-700" />
            <span>CAQH Pending</span>
          </span>
        );
      case 'PAVE Pending':
        return (
          <span className="inline-flex items-center space-x-1 bg-violet-100 text-violet-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-violet-200">
            <Layers className="w-3 h-3 text-violet-700" />
            <span>PAVE Pending</span>
          </span>
        );
      case 'Resubmitted':
        return (
          <span className="inline-flex items-center space-x-1 bg-indigo-100 text-indigo-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-indigo-200">
            <Clock className="w-3 h-3 text-indigo-700" />
            <span>Resubmitted</span>
          </span>
        );
      case 'Additional Documents Requested':
      case 'Correction Required':
        return (
          <span className="inline-flex items-center space-x-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-amber-200">
            <AlertTriangle className="w-3 h-3 text-amber-700" />
            <span>{stage}</span>
          </span>
        );
      case 'Application Submitted':
      case 'Payer Review':
        return (
          <span className="inline-flex items-center space-x-1 bg-sky-100 text-sky-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-sky-200">
            <Clock className="w-3 h-3 text-sky-700" />
            <span>{stage}</span>
          </span>
        );
      case 'Recredentialing Due':
        return (
          <span className="inline-flex items-center space-x-1 bg-pink-100 text-pink-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-pink-200">
            <Calendar className="w-3 h-3 text-pink-700" />
            <span>Recredentialing Due</span>
          </span>
        );
      case 'Closed / Not Contracted':
        return (
          <span className="inline-flex items-center space-x-1 bg-slate-200 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-300">
            <span>Closed / Not Contracted</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1 bg-slate-100 text-slate-700 text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-200">
            <span>{stage}</span>
          </span>
        );
    }
  };

  // Multi-select option lists
  const entityOptions: MultiSelectOption[] = useMemo(() => {
    return entities.map((e) => ({
      value: e.id,
      label: e.dba || e.legalName,
      badge: e.taxId ? `EIN: ${e.taxId}` : undefined,
    }));
  }, [entities]);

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
    return payers.filter((p) => p.active !== false && p.status !== 'Legacy').map((p) => ({
      value: p.id,
      label: p.name,
      badge: p.type,
    }));
  }, [payers]);

  const stageOptions: MultiSelectOption[] = useMemo(() => {
    return STAGES.map((s) => ({
      value: s,
      label: s,
    }));
  }, [STAGES]);

  const clinicianOptions: MultiSelectOption[] = useMemo(() => {
    return providers.map((p) => ({
      value: p.id,
      label: `${p.firstName} ${p.lastName}`,
      badge: p.npi,
    }));
  }, [providers]);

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

  const submissionModeOptions: MultiSelectOption[] = [
    { value: 'Online Portal', label: 'Online Portal' },
    { value: 'Availity', label: 'Availity' },
    { value: 'Email', label: 'Email' },
    { value: 'Mail', label: 'Mail' },
  ];

  const activeFiltersCount = (
    (filters.searchQuery ? 1 : 0) +
    (filters.entityIds?.length || 0) +
    (filters.disciplines?.length || 0) +
    (filters.states?.length || 0) +
    (filters.locationIds?.length || 0) +
    (filters.payerIds?.length || 0) +
    (filters.stages?.length || 0) +
    (filters.providerIds?.length || 0) +
    (filters.specialistIds?.length || 0) +
    (filters.submissionMethods?.length || 0) +
    (filters.statusCategory !== 'All' ? 1 : 0)
  );

  const exportToCSV = () => {
    const headers = [
      'Application ID',
      'Staff Name',
      'NPI',
      'Discipline',
      'Payer Name',
      'Legal Entity',
      'Location',
      'Application Type',
      'Stage',
      'Intake Date',
      'Submission Date',
      'Next Follow-up Date',
      'Approval Date',
      'Effective Date',
      'Linking Status',
      'Assigned Specialist',
    ];

    const rows = filteredRecords.map((r) => {
      const provider = providers.find((p) => p.id === r.providerId);
      const payer = payers.find((p) => p.id === r.payerId);
      const entity = entities.find((e) => e.id === r.entityId);
      const location = locations.find((l) => l.id === r.locationId);

      return [
        `"${r.id}"`,
        `"${provider?.firstName || ''} ${provider?.lastName || ''}"`,
        `"${provider?.npi || ''}"`,
        `"${r.discipline}"`,
        `"${payer?.name || ''}"`,
        `"${entity?.legalName || ''}"`,
        `"${location?.name || ''}"`,
        `"${r.applicationType}"`,
        `"${r.stage}"`,
        `"${formatDateMMDDYYYY(r.intakeDate, '')}"`,
        `"${formatDateMMDDYYYY(r.submissionDate, '')}"`,
        `"${formatDateMMDDYYYY(r.nextFollowUpDate, '')}"`,
        `"${formatDateMMDDYYYY(r.approvalDate, '')}"`,
        `"${formatDateMMDDYYYY(r.effectiveDate, '')}"`,
        `"${r.linkingStatus}"`,
        `"${r.assignedSpecialistName}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Credentialing_Tracker_Export_${getTodayMMDDYYYY()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Header & Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <Layers className="w-5 h-5 text-[#2B4C9D]" />
              <span>Clinical Staff × Payer Credentialing Pipeline</span>
            </h2>
            <p className="text-xs text-slate-500">
              Showing <strong>{filteredRecords.length}</strong> of {records.length} applications
            </p>
          </div>

          <div className="flex items-center space-x-2">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md flex items-center space-x-1 transition-all cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-[#2B4C9D] shadow-xs font-bold' : 'text-slate-600'
                }`}
                title="Table View"
              >
                <Table className="w-4 h-4" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 rounded-md flex items-center space-x-1 transition-all cursor-pointer ${
                  viewMode === 'kanban' ? 'bg-white text-[#2B4C9D] shadow-xs font-bold' : 'text-slate-600'
                }`}
                title="Kanban Board View"
              >
                <Grid className="w-4 h-4" />
                <span className="hidden sm:inline">Kanban</span>
              </button>
            </div>

            {/* Export */}
            <button
              onClick={exportToCSV}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            {/* New Application */}
            <button
              onClick={onOpenNewApplication}
              className="bg-[#2B4C9D] hover:bg-[#223E80] text-white text-xs font-bold px-3.5 py-1.5 rounded-lg flex items-center space-x-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Application</span>
            </button>
          </div>
        </div>

        {/* Primary Status Category Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, statusCategory: 'All', stage: 'All', isOverdueOnly: false, needsActionOnly: false }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              filters.statusCategory === 'All' && !filters.isOverdueOnly && !filters.needsActionOnly
                ? 'bg-[#2B4C9D] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>All Applications</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              filters.statusCategory === 'All' && !filters.isOverdueOnly && !filters.needsActionOnly ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {baseScopedRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, statusCategory: 'Approved', stage: 'All', isOverdueOnly: false, needsActionOnly: false }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              filters.statusCategory === 'Approved'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approved</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              filters.statusCategory === 'Approved' ? 'bg-white/20 text-white' : 'bg-emerald-200 text-emerald-900'
            }`}>
              {approvedTotalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, statusCategory: 'Pending', stage: 'All', isOverdueOnly: false, needsActionOnly: false }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              filters.statusCategory === 'Pending'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              filters.statusCategory === 'Pending' ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-900'
            }`}>
              {pendingTotalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, statusCategory: 'Requiring Action', stage: 'All', isOverdueOnly: false, needsActionOnly: false }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              filters.statusCategory === 'Requiring Action'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Requiring Action</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              filters.statusCategory === 'Requiring Action' ? 'bg-white/20 text-white' : 'bg-orange-200 text-orange-900'
            }`}>
              {requiringActionTotalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilters((prev) => ({ ...prev, statusCategory: 'Overdue', stage: 'All', isOverdueOnly: true, needsActionOnly: false }))}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
              filters.statusCategory === 'Overdue' || filters.isOverdueOnly
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Overdue</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              filters.statusCategory === 'Overdue' || filters.isOverdueOnly ? 'bg-white/20 text-white' : 'bg-rose-200 text-rose-900'
            }`}>
              {overdueTotalCount}
            </span>
          </button>
        </div>

        {/* Global Multi-Select Checkbox Filter Bar */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          {/* Row 1: Search & Core Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {/* Search */}
            <div className="relative lg:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Quick Search
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search provider, NPI, payer, or ID..."
                  value={filters.searchQuery}
                  onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 focus:border-[#2B4C9D]"
                />
                {filters.searchQuery && (
                  <button
                    onClick={() => setFilters((prev) => ({ ...prev, searchQuery: '' }))}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Entity Multi-Select */}
            <MultiSelectDropdown
              label="Legal Entity"
              placeholder="All Entities"
              options={entityOptions}
              selectedValues={filters.entityIds || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, entityIds: values }))}
            />

            {/* Discipline Multi-Select */}
            <MultiSelectDropdown
              label="Discipline"
              placeholder="All Disciplines"
              options={disciplineOptions}
              selectedValues={filters.disciplines || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, disciplines: values }))}
            />

            {/* State Multi-Select (CA, UT) */}
            <MultiSelectDropdown
              label="State"
              placeholder="All States"
              options={stateOptions}
              selectedValues={filters.states || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, states: values }))}
            />
          </div>

          {/* Row 2: Secondary Multi-Select Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {/* Clinic / Location Multi-Select */}
            <MultiSelectDropdown
              label="Clinic Location"
              placeholder="All Clinics"
              options={clinicOptions}
              selectedValues={filters.locationIds || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, locationIds: values }))}
            />

            {/* Insurance Provider Multi-Select */}
            <MultiSelectDropdown
              label="Insurance Provider"
              placeholder="All Payers"
              options={payerOptions}
              selectedValues={filters.payerIds || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, payerIds: values }))}
            />

            {/* Credentialing Status / Workflow Stage Multi-Select */}
            <MultiSelectDropdown
              label="Credentialing Status"
              placeholder="All Stages"
              options={stageOptions}
              selectedValues={filters.stages || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, stages: values }))}
            />

            {/* Clinician Multi-Select */}
            <MultiSelectDropdown
              label="Clinician"
              placeholder="All Clinicians"
              options={clinicianOptions}
              selectedValues={filters.providerIds || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, providerIds: values }))}
            />

            {/* Credentialing Staff Multi-Select */}
            <MultiSelectDropdown
              label="Credentialing Staff"
              placeholder="All Staff"
              options={staffOptions}
              selectedValues={filters.specialistIds || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, specialistIds: values }))}
            />

            {/* Submission Mode Multi-Select */}
            <MultiSelectDropdown
              label="Submission Mode"
              placeholder="All Modes"
              options={submissionModeOptions}
              selectedValues={filters.submissionMethods || []}
              onChange={(values) => setFilters((prev) => ({ ...prev, submissionMethods: values }))}
            />
          </div>

          {/* Filter Status Summary & Clear All Action */}
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <div className="flex items-center space-x-2">
              <span className="font-medium">
                {activeFiltersCount > 0 ? (
                  <span className="text-[#2B4C9D] font-bold">
                    {activeFiltersCount} active filter criteria applied
                  </span>
                ) : (
                  'No filters active (showing all applications)'
                )}
              </span>
            </div>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear All Filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: DATA TABLE */}
      {viewMode === 'table' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/90 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Application ID</th>
                  <th className="py-3 px-3">Clinical Staff</th>
                  <th className="py-3 px-3">Discipline</th>
                  <th className="py-3 px-3">Payer & Type</th>
                  <th className="py-3 px-3">Legal Entity & Location</th>
                  <th className="py-3 px-3">Application Type</th>
                  <th className="py-3 px-3">Stage & SLA Status</th>
                  <th className="py-3 px-3">Next Follow-up</th>
                  <th className="py-3 px-3">Validation</th>
                  <th className="py-3 px-3">Specialist</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-normal">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-16 text-center text-slate-400">
                      <FileText className="w-9 h-9 mx-auto text-slate-300 mb-2.5" />
                      <p className="font-bold text-slate-700 text-xs">No Credentialing Applications Found</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                        {records.length === 0 
                          ? "Your application tracking pipeline is clean and ready. Click '+ New Application' to begin logging credentialing submissions."
                          : "No applications match your selected filter criteria. Try clearing search filters."}
                      </p>
                      {records.length === 0 && (
                        <button
                          type="button"
                          onClick={onOpenNewApplication}
                          className="mt-4 inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#2B4C9D] text-white rounded-xl text-xs font-bold hover:bg-blue-800 transition-colors shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create First Application</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => {
                    const provider = providers.find((p) => p.id === rec.providerId);
                    const payer = payers.find((p) => p.id === rec.payerId);
                    const entity = entities.find((e) => e.id === rec.entityId);
                    const location = locations.find((l) => l.id === rec.locationId);

                    const errorCount = (rec.validationIssues || []).filter((i) => i.severity === 'Error').length;
                    const warningCount = (rec.validationIssues || []).filter((i) => i.severity === 'Warning').length;

                    return (
                      <tr
                        key={rec.id}
                        onClick={() => onSelectRecord(rec.id)}
                        className={`hover:bg-sky-50/40 transition-colors cursor-pointer ${
                          rec.isOverdue ? 'bg-rose-50/20' : ''
                        }`}
                      >
                        {/* ID */}
                        <td className="py-3 px-4 font-mono font-bold text-sky-700 whitespace-nowrap">
                          {rec.id}
                        </td>

                        {/* Staff */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            {provider ? `${provider.firstName} ${provider.lastName}` : 'Unknown Staff'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            NPI: {provider?.npi}
                          </div>
                        </td>

                        {/* Discipline */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              rec.discipline === 'ABA'
                                ? 'bg-sky-100 text-sky-800'
                                : rec.discipline === 'Speech'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {rec.discipline}
                          </span>
                        </td>

                        {/* Payer */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900">{payer?.name}</div>
                          <div className="text-[10px] text-slate-400">{payer?.type}</div>
                        </td>

                        {/* Entity & Location */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-slate-800 font-medium truncate max-w-[160px]" title={entity?.legalName}>
                            {entity?.dba || entity?.legalName}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                            {location?.name} ({location?.city}, {location?.state})
                          </div>
                        </td>

                        {/* Application Type */}
                        <td className="py-3 px-3 whitespace-nowrap text-slate-700 font-medium">
                          {rec.applicationType}
                        </td>

                        {/* Stage Badge */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {getStageBadge(rec.stage, rec.isOverdue)}
                        </td>

                        {/* Next Follow-up */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {rec.nextFollowUpDate ? (
                            <div className="flex items-center space-x-1">
                              <span className={`font-semibold ${rec.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}`}>
                                {formatDateMMDDYYYY(rec.nextFollowUpDate, '—')}
                              </span>
                              {rec.isOverdue && (
                                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping"></span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">None Scheduled</span>
                          )}
                        </td>

                        {/* Entity / DBA Validation Status (FR-016) */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {errorCount > 0 ? (
                            <span className="inline-flex items-center space-x-1 bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3 text-rose-600" />
                              <span>{errorCount} Error{errorCount > 1 ? 's' : ''}</span>
                            </span>
                          ) : warningCount > 0 ? (
                            <span className="inline-flex items-center space-x-1 bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>{warningCount} Warning</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Validated</span>
                            </span>
                          )}
                        </td>

                        {/* Specialist */}
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {rec.assignedSpecialistName}
                        </td>

                        {/* Action */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end space-x-1.5">
                            {isAdmin && !['Approved', 'Linked', 'Effective'].includes(rec.stage) && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAdminApproveRecord(rec);
                                }}
                                className="text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 p-1.5 rounded-lg transition-colors cursor-pointer flex items-center space-x-1 text-xs font-bold border border-emerald-200"
                                title="Admin: Fast-Track Verify & Approve"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="hidden sm:inline">Approve</span>
                              </button>
                            )}

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectRecord(rec.id);
                              }}
                              className="text-sky-600 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 p-1.5 rounded-lg transition-colors cursor-pointer"
                              title="Open Credentialing Workspace"
                            >
                              <Eye className="w-4 h-4" />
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
      )}

      {/* VIEW MODE 2: KANBAN PIPELINE */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 overflow-x-auto pb-4">
          {[
            { id: 'intake', title: '1. Intake & Prep', stages: ['Intake', 'Documents Pending', 'Documents Complete', 'Application Preparation'] },
            { id: 'submitted', title: '2. Submitted / Payer Review', stages: ['Application Submitted', 'Payer Review', 'Resubmitted'] },
            { id: 'action', title: '3. Action Required / RFI', stages: ['Additional Documents Requested', 'Correction Required', 'Action Required', 'Overdue', 'Recredentialing Due'] },
            { id: 'linking', title: '4. Approved & Linking', stages: ['Approved', 'Linking Pending'] },
            { id: 'effective', title: '5. Linked & Effective', stages: ['Linked', 'Effective'] },
          ].map((column) => {
            const colRecords = filteredRecords.filter((r) => 
              column.stages.includes(r.stage) || (column.id === 'action' && (r.isOverdue || r.stage === 'Overdue'))
            );

            return (
              <div key={column.id} className="bg-slate-100/70 p-3 rounded-2xl border border-slate-200 flex flex-col max-h-[750px]">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 mb-3">
                  <h3 className="text-xs font-bold text-slate-800">{column.title}</h3>
                  <span className="bg-white text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-slate-200">
                    {colRecords.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {colRecords.map((rec) => {
                    const provider = providers.find((p) => p.id === rec.providerId);
                    const payer = payers.find((p) => p.id === rec.payerId);
                    const entity = entities.find((e) => e.id === rec.entityId);

                    return (
                      <div
                        key={rec.id}
                        onClick={() => onSelectRecord(rec.id)}
                        className={`p-3 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-sky-400 hover:shadow-md transition-all cursor-pointer ${
                          rec.isOverdue ? 'border-rose-300 ring-1 ring-rose-200' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold text-sky-700">{rec.id}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                              rec.discipline === 'ABA'
                                ? 'bg-sky-100 text-sky-800'
                                : rec.discipline === 'Speech'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {rec.discipline}
                          </span>
                        </div>

                        <h4 className="text-xs font-bold text-slate-900 mt-1.5">
                          {provider?.firstName} {provider?.lastName}
                        </h4>

                        <div className="text-[11px] text-slate-600 mt-1">
                          Payer: <strong className="text-slate-800">{payer?.name}</strong>
                        </div>

                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          {entity?.dba || entity?.legalName}
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                          {getStageBadge(rec.stage, rec.isOverdue)}
                          <div className="flex items-center space-x-1">
                            {isAdmin && !['Approved', 'Linked', 'Effective'].includes(rec.stage) && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAdminApproveRecord(rec);
                                }}
                                className="text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded text-[9px] font-bold border border-emerald-200"
                                title="Admin: Approve"
                              >
                                Approve
                              </button>
                            )}
                            <span className="text-slate-400 font-medium">{rec.assignedSpecialistName.split(' ')[0]}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Approve Modal */}
      {adminApproveRecord && (
        <AdminApproveModal
          isOpen={!!adminApproveRecord}
          onClose={() => setAdminApproveRecord(null)}
          record={adminApproveRecord}
        />
      )}
    </div>
  );
};
