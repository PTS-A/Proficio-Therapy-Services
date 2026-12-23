import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { 
  CheckCircle2, 
  Clock, 
  Download, 
  FileSpreadsheet, 
  Printer, 
  RefreshCw, 
  AlertCircle, 
  AlertTriangle, 
  UserCheck, 
  Building2, 
  TrendingUp, 
  Award, 
  CalendarDays, 
  FileCheck, 
  ArrowRight, 
  Plus,
  FileUp, 
  Filter, 
  Check, 
  HelpCircle, 
  ShieldCheck, 
  Layers, 
  Sparkles,
  ExternalLink,
  Eye,
  RotateCcw,
  Save,
  Edit3,
  X,
  ChevronDown,
  CheckCheck,
  Copy,
  Link2,
  Calendar,
  History,
  FileText,
  Settings,
  Code,
  Terminal,
  BookOpen,
  LogOut,
  Trash2,
  MessageSquare,
  ShieldAlert
} from 'lucide-react';
import { Discipline, CredentialingRecord } from '../../types';
import { ProficioLogo } from '../common/ProficioLogo';
import { MultiSelectDropdown } from '../common/MultiSelectDropdown';
import { DateInputMMDDYYYY } from '../common/DateInputMMDDYYYY';
import { AiReportMaker } from './AiReportMaker';
import {
  parseDocxReportFile,
  DocxParseResult,
  ExtractedDocxRecord
} from '../../services/docxReportParser';
import { triggerFileDownload } from '../../utils/reportExportUtils';
import {
  dateToMMDDYYYY,
  formatDateMMDDYYYY,
  formatDateTimeMMDDYYYY,
  getNowDateTimeMMDDYYYY,
  getTodayMMDDYYYY,
  toComparableDateKey
} from '../../utils/dateFormat';
import { logAuditEvent } from '../../lib/supabase';
import {
  isAdminAccount,
  isDeveloper,
  canUserUploadReports,
  canUserFlushReports,
  canViewEntity
} from '../../utils/rbac';
import {
  initGoogleAuth,
  signInWithGoogle,
  signOutGoogle,
  getGoogleAccessToken,
  fetchGoogleSheetsConfig,
  saveGoogleSheetsConfig,
  createCredentialingWorkbook,
  initializeMasterWorkbookDirectly,
  generateClipboardFormattedTsv,
  generateWeeklySheetTsv,
  generateMonthlySheetTsv,
  USER_ATTACHED_WEEKLY_SHEET,
  USER_ATTACHED_MONTHLY_SHEET,
  syncAppToGoogleSheets,
  syncSheetsToApp,
  archiveSnapshotToGoogleSheets,
  fetchReportSnapshots,
  saveReportSnapshot,
  clearReportSnapshots,
  syncToGoogleSheetsViaWebhook,
  testWebhookConnection,
  directPushAllSubsheetsViaGoogleApi,
  ReportSnapshot,
  GoogleSheetsConfig,
  ActiveReportRow,
  ActiveReportDataset,
  SharedReportsState,
  fetchSharedReportsState,
  saveSharedReportDataset,
  flushSharedReportDataset
} from '../../services/googleSheetsService';
import { GOOGLE_APPS_SCRIPT_SOURCE } from '../../services/googleAppsScriptTemplate';
import { buildMultiTabSheetsPayload, getFollowUpMonthLabel } from '../../services/googleSheetsSyncPayload';
import { User } from 'firebase/auth';

interface SavedReportTabFilters {
  selectedDisciplines: string[];
  selectedEntities: string[];
  selectedClinics: string[];
  selectedPayers: string[];
  selectedStages: string[];
  appliedPeriod: string;
  appliedDateField: string;
  appliedStartDate: string;
  appliedEndDate: string;
  tableSearchQuery: string;
  filterStage: string;
}

const getTabFilterStorageKey = (tab: 'weekly' | 'monthly') => `pts_reports_filters_${tab}_v1`;

const readSavedTabFilters = (tab: 'weekly' | 'monthly'): Partial<SavedReportTabFilters> | null => {
  try {
    const raw = localStorage.getItem(getTabFilterStorageKey(tab));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const writeSavedTabFilters = (tab: 'weekly' | 'monthly', filters: SavedReportTabFilters) => {
  try {
    localStorage.setItem(getTabFilterStorageKey(tab), JSON.stringify(filters));
  } catch {}
};

const clearSavedTabFilters = (tab: 'weekly' | 'monthly') => {
  try {
    localStorage.removeItem(getTabFilterStorageKey(tab));
  } catch {}
};

export const ReportsView: React.FC = () => {
  const { 
    records, 
    providers, 
    payers, 
    entities, 
    locations, 
    kpis, 
    currentAccount, 
    currentUser, 
    updateRecord, 
    addRecord, 
    addToast,
    refreshFromCloud,
  } = useCredentialing();

  const canUploadReports = canUserUploadReports(currentAccount);
  const canFlushReports = canUserFlushReports(currentAccount);

  const isAuthorized = Boolean(
    isAdminAccount(currentAccount) || 
    isDeveloper(currentAccount) || 
    currentAccount?.canAccessAdmin ||
    currentAccount?.systemRole?.includes('Lead') ||
    currentAccount?.systemRole?.includes('Administrator') ||
    currentAccount?.systemRole?.includes('Manager')
  );

  // Clinical staff check: clinical staff need NOT login or link to worksheet (strictly admin/developer only)
  const isClinicalStaff = Boolean(
    currentAccount?.role === 'clinical_staff' ||
    currentAccount?.systemRole?.toLowerCase().includes('clinician') ||
    currentAccount?.systemRole?.toLowerCase().includes('therapist') ||
    (currentAccount?.systemRole?.toLowerCase().includes('staff') && !isDeveloper(currentAccount) && !isAdminAccount(currentAccount))
  );

  // Only Administrator or Developer accounts can connect or synchronize the Google Sheets workbook
  const canManageSheetsWorkbook = isAuthorized && !isClinicalStaff;

  // Main Tabs & Shared Persistent Weekly / Monthly Datasets
  const [activeTab, setActiveTab] = useState<'weekly' | 'monthly'>('weekly');
  const [showAiReportMaker, setShowAiReportMaker] = useState<boolean>(false);
  const [sharedReportsState, setSharedReportsState] = useState<SharedReportsState>({ weekly: null, monthly: null });
  const [isLoadingSharedState, setIsLoadingSharedState] = useState<boolean>(true);
  const [isRefreshingSharedState, setIsRefreshingSharedState] = useState<boolean>(false);
  const [isFlushing, setIsFlushing] = useState<boolean>(false);
  const [selectedMonthlyDiscipline, setSelectedMonthlyDiscipline] = useState<'Consolidated' | 'Speech' | 'ABA' | 'OT'>('Consolidated');
  
  // Generation & Loading state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [generationProgress, setGenerationProgress] = useState<number>(100);

  // --------------------------------------------------------------------------
  // GOOGLE SHEETS WORKSPACE INTEGRATION STATE
  // --------------------------------------------------------------------------
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>({
    spreadsheetId: null,
    spreadsheetUrl: null,
    sheetTitle: 'Proficio Therapy Services — Credentialing Master Workbook',
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncDirection, setSyncDirection] = useState<'export' | 'import' | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState<'export' | 'import' | null>(null);
  const [conflictList, setConflictList] = useState<any[]>([]);
  const [showLinkSheetModal, setShowLinkSheetModal] = useState(false);
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [webhookWeeklyInput, setWebhookWeeklyInput] = useState('');
  const [webhookMonthlyInput, setWebhookMonthlyInput] = useState('');
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [webhookStatusMessage, setWebhookStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [customSheetInput, setCustomSheetInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedData, setCopiedData] = useState(false);
  const [copiedWeeklyData, setCopiedWeeklyData] = useState(false);
  const [copiedMonthlyData, setCopiedMonthlyData] = useState(false);
  const [isSyncingWeekly, setIsSyncingWeekly] = useState(false);
  const [isSyncingMonthly, setIsSyncingMonthly] = useState(false);
  const [showSyncConfirmModal, setShowSyncConfirmModal] = useState(false);
  const [pendingSyncTarget, setPendingSyncTarget] = useState<'weekly' | 'monthly' | null>(null);
  const [isExecutingConfirmedSync, setIsExecutingConfirmedSync] = useState(false);
  const [sheetSubsheetTab, setSheetSubsheetTab] = useState<string>('about');

  // Dynamically group records into active follow-up months
  const activeFollowUpMonths = useMemo(() => {
    const map: Record<string, CredentialingRecord[]> = {};
    records.forEach((r) => {
      const m = getFollowUpMonthLabel(r.nextFollowUpDate);
      if (m !== 'None') {
        if (!map[m]) map[m] = [];
        map[m].push(r);
      }
    });
    return Object.keys(map)
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
      .map((monthKey) => ({
        key: monthKey,
        label: monthKey,
        count: map[monthKey].length,
        records: map[monthKey],
      }));
  }, [records]);

  const noFollowUpRecords = useMemo(() => {
    return records.filter((r) => getFollowUpMonthLabel(r.nextFollowUpDate) === 'None');
  }, [records]);

  // Dedicated attached sheets provided by user
  const weeklySheet = sheetsConfig.weeklySheet || USER_ATTACHED_WEEKLY_SHEET;
  const monthlySheet = sheetsConfig.monthlySheet || USER_ATTACHED_MONTHLY_SHEET;

  // Verify whether a genuine Google Sheet has been linked or system-attached
  const isSystemAttachedWorkbook = true; // User's workbooks are directly attached
  const isExternalGoogleSheetLinked = Boolean(
    sheetsConfig.spreadsheetId &&
    sheetsConfig.spreadsheetId.length > 20 &&
    !sheetsConfig.spreadsheetId.startsWith('1PTS-') &&
    !sheetsConfig.spreadsheetId.includes('master-workbook-attached') &&
    !sheetsConfig.spreadsheetId.includes('system-master-workbook')
  );
  const isRealSpreadsheetLinked = true; // Always true with user's attached sheets

  // --------------------------------------------------------------------------
  // PERIOD & DATE FILTERING STATE (Weekly cycle & Monthly)
  // --------------------------------------------------------------------------
  const now = new Date();
  const pstDateParts = now.toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles' }).split('/');
  const pstMonthIdx = Math.max(0, (parseInt(pstDateParts[0] || '1', 10) || 1) - 1);
  const pstDayNum = parseInt(pstDateParts[1] || String(now.getDate()), 10) || now.getDate();
  const currentYear = parseInt(pstDateParts[2] || String(now.getFullYear()), 10) || now.getFullYear();
  const currentWeekNum = Math.ceil(pstDayNum / 7);

  // Helper to calculate weekly cycle dates (MM-DD-YYYY)
  const getWeeklyDates = (weekIndex: number, year: number) => {
    // 7-day cadence calculation matching Proficio's standard weekly reporting
    const start = new Date(year, pstMonthIdx, (weekIndex - 1) * 7 + 1);
    const end = new Date(year, pstMonthIdx, weekIndex * 7);
    return {
      startStr: dateToMMDDYYYY(start),
      endStr: dateToMMDDYYYY(end),
      label: `Week ${weekIndex} • Current Year ${year}`,
    };
  };

  const getMonthlyDates = (monthName: string, year: number) => {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const mIdx = monthNames.findIndex(m => monthName.toLowerCase().startsWith(m.toLowerCase()));
    const validIdx = mIdx === -1 ? now.getMonth() : mIdx;
    const start = new Date(year, validIdx, 1);
    const end = new Date(year, validIdx + 1, 0);
    return {
      startStr: dateToMMDDYYYY(start),
      endStr: dateToMMDDYYYY(end),
      label: `${monthNames[validIdx]} ${year}`,
    };
  };

  const defaultWeekly = getWeeklyDates(currentWeekNum, currentYear);
  const initialWeeklyFilters = readSavedTabFilters('weekly');

  // Configuration (controls input before Apply)
  const [configuredPeriod, setConfiguredPeriod] = useState<string>(initialWeeklyFilters?.appliedPeriod || defaultWeekly.label);
  const [configuredDateField, setConfiguredDateField] = useState<string>(initialWeeklyFilters?.appliedDateField || 'all');
  const [configuredStartDate, setConfiguredStartDate] = useState<string>(initialWeeklyFilters?.appliedStartDate || defaultWeekly.startStr);
  const [configuredEndDate, setConfiguredEndDate] = useState<string>(initialWeeklyFilters?.appliedEndDate || defaultWeekly.endStr);

  // Applied filter state (applied when user clicks "Apply")
  const [appliedPeriod, setAppliedPeriod] = useState<string>(initialWeeklyFilters?.appliedPeriod || defaultWeekly.label);
  const [appliedDateField, setAppliedDateField] = useState<string>(initialWeeklyFilters?.appliedDateField || 'all');
  const [appliedStartDate, setAppliedStartDate] = useState<string>(initialWeeklyFilters?.appliedStartDate || defaultWeekly.startStr);
  const [appliedEndDate, setAppliedEndDate] = useState<string>(initialWeeklyFilters?.appliedEndDate || defaultWeekly.endStr);

  const hasUnappliedFilters = 
    configuredPeriod !== appliedPeriod ||
    configuredDateField !== appliedDateField ||
    configuredStartDate !== appliedStartDate ||
    configuredEndDate !== appliedEndDate;

  // --------------------------------------------------------------------------
  // HISTORICAL SNAPSHOT STATE
  // --------------------------------------------------------------------------
  const [savedSnapshots, setSavedSnapshots] = useState<ReportSnapshot[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('live');
  const [isSavingSnapshot, setIsSavingSnapshot] = useState(false);
  const [showSaveSnapshotModal, setShowSaveSnapshotModal] = useState(false);
  const [snapshotNote, setSnapshotNote] = useState('');
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');

  // Global Multi-Select Filters (persisted per tab until flush or new docs)
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>(initialWeeklyFilters?.selectedDisciplines || []);
  const [selectedEntities, setSelectedEntities] = useState<string[]>(initialWeeklyFilters?.selectedEntities || []);
  const [selectedClinics, setSelectedClinics] = useState<string[]>(initialWeeklyFilters?.selectedClinics || []);
  const [selectedPayers, setSelectedPayers] = useState<string[]>(initialWeeklyFilters?.selectedPayers || []);
  const [selectedStages, setSelectedStages] = useState<string[]>(initialWeeklyFilters?.selectedStages || []);

  // DOCX Report Parser State
  const [isParsingDocx, setIsParsingDocx] = useState(false);
  const [isImportingFromSystem, setIsImportingFromSystem] = useState(false);
  const [docxParseResult, setDocxParseResult] = useState<DocxParseResult | null>(null);
  const [editableDocxRecords, setEditableDocxRecords] = useState<ExtractedDocxRecord[]>([]);
  const [showDocxConfirmModal, setShowDocxConfirmModal] = useState(false);
  const docxFileInputRef = useRef<HTMLInputElement>(null);

  // Table filters & search (persisted per tab until flush or new docs)
  const [tableSearchQuery, setTableSearchQuery] = useState(initialWeeklyFilters?.tableSearchQuery || '');
  const [filterStage, setFilterStage] = useState<string>(initialWeeklyFilters?.filterStage || 'ALL');

  const todayStr = getTodayMMDDYYYY();

  // Active shared dataset for the currently selected tab (Weekly Status vs Monthly Review)
  const activeDataset: ActiveReportDataset | null = useMemo(() => {
    return activeTab === 'weekly' ? sharedReportsState.weekly : sharedReportsState.monthly;
  }, [activeTab, sharedReportsState]);

  // Persist active tab filters automatically so navigation/reload keeps filters until Flush or new docs added
  useEffect(() => {
    writeSavedTabFilters(activeTab, {
      selectedDisciplines,
      selectedEntities,
      selectedClinics,
      selectedPayers,
      selectedStages,
      appliedPeriod,
      appliedDateField,
      appliedStartDate,
      appliedEndDate,
      tableSearchQuery,
      filterStage,
    });
  }, [
    activeTab,
    selectedDisciplines,
    selectedEntities,
    selectedClinics,
    selectedPayers,
    selectedStages,
    appliedPeriod,
    appliedDateField,
    appliedStartDate,
    appliedEndDate,
    tableSearchQuery,
    filterStage,
  ]);

  // Helper to refresh shared reports state from server/Supabase
  const syncSharedReportsFromServer = async (showToastMsg = false) => {
    setIsRefreshingSharedState(true);
    try {
      const state = await fetchSharedReportsState();
      setSharedReportsState(state);
      if (showToastMsg) {
        addToast('Refreshed shared Weekly & Monthly reports.', 'info');
      }
    } finally {
      setIsLoadingSharedState(false);
      setIsRefreshingSharedState(false);
    }
  };

  // --------------------------------------------------------------------------
  // INITIALIZATION & AUTH LISTENERS
  // --------------------------------------------------------------------------
  useEffect(() => {
    // 1. Initialize Firebase Google Auth listener
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
      }
    );

    // 2. Fetch Google Sheets configuration from database
    fetchGoogleSheetsConfig().then((cfg) => {
      setSheetsConfig(cfg);
      if (cfg.weeklyWebhookUrl || cfg.defaultWebhookUrl) {
        setWebhookWeeklyInput(cfg.weeklyWebhookUrl || cfg.defaultWebhookUrl || '');
      }
      if (cfg.monthlyWebhookUrl || cfg.defaultWebhookUrl) {
        setWebhookMonthlyInput(cfg.monthlyWebhookUrl || cfg.defaultWebhookUrl || '');
      }
    });

    // 3. Fetch saved snapshots & shared persistent Weekly/Monthly report state
    fetchReportSnapshots().then((snaps) => {
      setSavedSnapshots(snaps);
    });
    syncSharedReportsFromServer(false);

    const handleWindowFocus = () => {
      fetchSharedReportsState().then((st) => setSharedReportsState(st)).catch(() => {});
    };
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // Switch between completely separate Weekly Status & Monthly Review datasets & filters
  const handleSwitchReportTab = (nextTab: 'weekly' | 'monthly') => {
    setShowAiReportMaker(false);
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setSelectedSnapshotId('live');

    const saved = readSavedTabFilters(nextTab);
    const defaultDates =
      nextTab === 'weekly'
        ? getWeeklyDates(currentWeekNum, currentYear)
        : getMonthlyDates(new Date().toLocaleString('en-US', { month: 'long', timeZone: 'America/Los_Angeles' }), currentYear);

    const nextPeriod = saved?.appliedPeriod || defaultDates.label;
    const nextDateField = saved?.appliedDateField || 'all';
    const nextStart = saved?.appliedStartDate || defaultDates.startStr;
    const nextEnd = saved?.appliedEndDate || defaultDates.endStr;

    setConfiguredPeriod(nextPeriod);
    setConfiguredDateField(nextDateField);
    setConfiguredStartDate(nextStart);
    setConfiguredEndDate(nextEnd);

    setAppliedPeriod(nextPeriod);
    setAppliedDateField(nextDateField);
    setAppliedStartDate(nextStart);
    setAppliedEndDate(nextEnd);

    setSelectedDisciplines(saved?.selectedDisciplines || []);
    setSelectedEntities(saved?.selectedEntities || []);
    setSelectedClinics(saved?.selectedClinics || []);
    setSelectedPayers(saved?.selectedPayers || []);
    setSelectedStages(saved?.selectedStages || []);
    setTableSearchQuery(saved?.tableSearchQuery || '');
    setFilterStage(saved?.filterStage || 'ALL');
  };

  // Update dates when switching period presets
  const handlePeriodPresetChange = (newPeriod: string) => {
    setConfiguredPeriod(newPeriod);
    if (activeTab === 'weekly') {
      const match = newPeriod.match(/Week\s+(\d+)/i);
      const weekIdx = match ? parseInt(match[1]) : currentWeekNum;
      const dates = getWeeklyDates(weekIdx, currentYear);
      setConfiguredStartDate(dates.startStr);
      setConfiguredEndDate(dates.endStr);
    } else {
      const dates = getMonthlyDates(newPeriod, currentYear);
      setConfiguredStartDate(dates.startStr);
      setConfiguredEndDate(dates.endStr);
    }
  };

  const handleApplyFilters = () => {
    setAppliedPeriod(configuredPeriod);
    setAppliedDateField(configuredDateField);
    setAppliedStartDate(configuredStartDate);
    setAppliedEndDate(configuredEndDate);
    if (selectedSnapshotId !== 'live') {
      setSelectedSnapshotId('live');
    }
    addToast('Report filters updated.', 'success');
  };

  const handleResetFilters = () => {
    const dates = activeTab === 'weekly' 
      ? getWeeklyDates(currentWeekNum, currentYear) 
      : getMonthlyDates(new Date().toLocaleString('en-US', { month: 'long', timeZone: 'America/Los_Angeles' }), currentYear);
    
    setConfiguredPeriod(dates.label);
    setConfiguredDateField('all');
    setConfiguredStartDate(dates.startStr);
    setConfiguredEndDate(dates.endStr);

    setAppliedPeriod(dates.label);
    setAppliedDateField('all');
    setAppliedStartDate(dates.startStr);
    setAppliedEndDate(dates.endStr);
    setSelectedSnapshotId('live');
    addToast('Reset to default reporting period.', 'info');
  };

  const handleClearAllMultiFilters = () => {
    setSelectedDisciplines([]);
    setSelectedEntities([]);
    setSelectedClinics([]);
    setSelectedPayers([]);
    setSelectedStages([]);
    setTableSearchQuery('');
    setFilterStage('ALL');
    clearSavedTabFilters(activeTab);
    addToast('All Entity, Insurance, and stage filters cleared.', 'info');
  };

  const resetActiveTabFiltersForNewDoc = (tab: 'weekly' | 'monthly') => {
    clearSavedTabFilters(tab);
    setSelectedDisciplines([]);
    setSelectedEntities([]);
    setSelectedClinics([]);
    setSelectedPayers([]);
    setSelectedStages([]);
    setTableSearchQuery('');
    setFilterStage('ALL');
    setConfiguredDateField('all');
    setAppliedDateField('all');
  };

  const handleDocxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUploadReports) {
      addToast('You do not have permission to upload or import report documents.', 'error');
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingDocx(true);
    try {
      const result = await parseDocxReportFile(file);
      setDocxParseResult(result);
      setEditableDocxRecords(result.records);
      setShowDocxConfirmModal(true);
      addToast(`Extracted ${result.records.length} records from ${activeTab === 'weekly' ? 'Weekly' : 'Monthly'} DOCX report (${result.stats.effectiveDatesFound} effective dates found).`, 'info');
    } catch (err: any) {
      addToast(err?.message || 'Failed to parse DOCX file.', 'error');
    } finally {
      setIsParsingDocx(false);
      if (docxFileInputRef.current) docxFileInputRef.current.value = '';
    }
  };

  const handleImportFromSystem = async () => {
    if (!canUploadReports) {
      addToast('You do not have permission to import new reports from the system.', 'error');
      return;
    }
    setIsImportingFromSystem(true);
    try {
      await refreshFromCloud();

      const systemRows: ActiveReportRow[] = records.map((r) => {
        const prov = providers.find((p) => p.id === r.providerId);
        const pay = payers.find((p) => p.id === r.payerId);
        const ent = entities.find((e) => e.id === r.entityId);
        const loc = locations.find((l) => l.id === r.locationId);
        const clinicianName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`.trim()) : 'Unknown Clinician';
        const legalEntity = ent?.dba || ent?.legalName || ent?.name || 'Unassigned Entity';

        const notesParts: string[] = [];
        if (r.internalNotes?.trim()) notesParts.push(r.internalNotes.trim());
        const latestCommentLog = prov?.commentLogs?.[0];
        if (latestCommentLog?.comment?.trim() && !notesParts.some((n) => n.includes(latestCommentLog.comment.trim()))) {
          notesParts.push(latestCommentLog.comment.trim());
        }

        return {
          recordId: r.id,
          clinicianName,
          npi: prov?.npi || '—',
          discipline: r.discipline || prov?.disciplines?.[0] || 'ABA',
          entityId: r.entityId,
          legalEntity,
          payerId: r.payerId,
          payerName: pay?.name || 'Unspecified Insurance',
          stage: r.stage,
          submitted: r.submissionDate ? formatDateMMDDYYYY(r.submissionDate, '—') : '—',
          approved: r.approvalDate ? formatDateMMDDYYYY(r.approvalDate, '—') : '—',
          effective: r.effectiveDate ? formatDateMMDDYYYY(r.effectiveDate, '—') : '—',
          days: r.daysInCurrentStage || 0,
          nextFollowUp: r.nextFollowUpDate ? formatDateMMDDYYYY(r.nextFollowUpDate, '—') : '—',
          recredentialingDate: r.recredentialingDueDate ? formatDateMMDDYYYY(r.recredentialingDueDate, '') : '',
          notes: notesParts.join(' | '),
          locationName: loc?.name || '',
        };
      });

      const dataset: ActiveReportDataset = {
        reportType: activeTab,
        source: 'system',
        fileName: `Live Supabase System Import (${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'})`,
        importedAt: getNowDateTimeMMDDYYYY(),
        importedBy: currentAccount?.name || currentAccount?.email || 'Authorized User',
        reportingPeriod: appliedPeriod,
        rows: systemRows,
      };

      const updatedState = await saveSharedReportDataset(activeTab, dataset);
      setSharedReportsState(updatedState);
      setSelectedSnapshotId('live');
      resetActiveTabFiltersForNewDoc(activeTab);

      await logAuditEvent({
        actor_email: currentAccount?.email || 'system',
        action: 'IMPORT',
        table_name: 'reports',
        record_id: activeTab,
        new_values: {
          summary: `Published ${activeTab} system import (${systemRows.length} rows) for all report viewers`,
          rowCount: systemRows.length,
        },
      }).catch(() => {});

      addToast(
        `Published ${systemRows.length} system rows to ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'}. Visible to all users with Reports access until flushed or replaced.`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || 'Failed to import live data from Supabase.', 'error');
    } finally {
      setIsImportingFromSystem(false);
    }
  };

  const handleFlushReports = async () => {
    if (!canFlushReports) {
      addToast('You do not have permission to flush reports.', 'error');
      return;
    }
    setIsFlushing(true);
    try {
      const updatedState = await flushSharedReportDataset(activeTab);
      setSharedReportsState(updatedState);
      setSelectedSnapshotId('live');
      setDocxParseResult(null);
      setEditableDocxRecords([]);
      resetActiveTabFiltersForNewDoc(activeTab);

      await logAuditEvent({
        actor_email: currentAccount?.email || 'system',
        action: 'DELETE',
        table_name: 'reports',
        record_id: activeTab,
        new_values: {
          summary: `Flushed shared ${activeTab} report view`,
        },
      }).catch(() => {});

      addToast(
        `${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} report flushed cleanly. Ready for new document upload or system import.`,
        'info'
      );
    } catch (err: any) {
      addToast(err?.message || 'Failed to flush reports.', 'error');
    } finally {
      setIsFlushing(false);
    }
  };

  const handleConfirmDocxImport = async () => {
    if (!canUploadReports) {
      addToast('You do not have permission to upload or confirm report documents.', 'error');
      return;
    }
    if (editableDocxRecords.length === 0) return;
    try {
      let updatedCount = 0;
      const replacedRows: ActiveReportRow[] = [];

      for (let i = 0; i < editableDocxRecords.length; i++) {
        const extracted = editableDocxRecords[i];
        const provMatch = providers.find((p) => {
          const pName = (p as any).fullName || `${p.firstName} ${p.lastName}`;
          if (extracted.npi && p.npi && p.npi.replace(/\D/g, '') === extracted.npi.replace(/\D/g, '')) {
            return true;
          }
          return (
            pName &&
            extracted.clinicianName &&
            (pName.toLowerCase().includes(extracted.clinicianName.toLowerCase()) ||
              extracted.clinicianName.toLowerCase().includes(pName.toLowerCase()))
          );
        });

        const matchedEntityByName = extracted.entityName
          ? entities.find((e) => {
              const eNames = [e.dba, e.legalName, e.name].filter(Boolean).map((n) => n.toLowerCase());
              const target = extracted.entityName!.toLowerCase();
              return eNames.some((n) => n.includes(target) || target.includes(n));
            })
          : undefined;

        const matchedPayerByName = extracted.payerName
          ? payers.find(
              (p) =>
                p.name.toLowerCase().includes(extracted.payerName.toLowerCase()) ||
                extracted.payerName.toLowerCase().includes(p.name.toLowerCase())
            )
          : undefined;

        // Match existing record by clinician name/NPI, payer, and entity if present
        const match = records.find((r) => {
          const prov = providers.find((p) => p.id === r.providerId);
          const pay = payers.find((p) => p.id === r.payerId);
          const pName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : '';
          const isNpiMatch = extracted.npi && prov?.npi && prov.npi.replace(/\D/g, '') === extracted.npi.replace(/\D/g, '');
          const isProvMatch = isNpiMatch || (
            pName && extracted.clinicianName && (
              pName.toLowerCase().includes(extracted.clinicianName.toLowerCase()) ||
              extracted.clinicianName.toLowerCase().includes(pName.toLowerCase())
            )
          );
          const isPayMatch = pay?.name && extracted.payerName && (
            pay.name.toLowerCase().includes(extracted.payerName.toLowerCase()) ||
            extracted.payerName.toLowerCase().includes(pay.name.toLowerCase())
          );
          const isEntMatch = !matchedEntityByName || r.entityId === matchedEntityByName.id;
          return isProvMatch && (isPayMatch || !extracted.payerName) && isEntMatch;
        });

        const formattedSub = extracted.submittedDate ? formatDateMMDDYYYY(extracted.submittedDate, '') : '';
        const formattedAppr = extracted.approvalDate ? formatDateMMDDYYYY(extracted.approvalDate, '') : '';
        const formattedEff = extracted.effectiveDate ? formatDateMMDDYYYY(extracted.effectiveDate, '') : '';
        const formattedFollowUp = extracted.nextFollowUpDate ? formatDateMMDDYYYY(extracted.nextFollowUpDate, '') : '';
        const formattedRecred = extracted.recredentialingDate ? formatDateMMDDYYYY(extracted.recredentialingDate, '') : '';

        if (match) {
          const updates: Partial<CredentialingRecord> = {};
          if (formattedSub) updates.submissionDate = formattedSub;
          if (formattedAppr) updates.approvalDate = formattedAppr;
          if (formattedEff) updates.effectiveDate = formattedEff;
          if (formattedFollowUp) updates.nextFollowUpDate = formattedFollowUp;
          if (formattedRecred) updates.recredentialingDueDate = formattedRecred;
          if (extracted.standardizedStage) updates.stage = extracted.standardizedStage;
          if (extracted.comments.length > 0) {
            const commentPrefix = `[DOCX ${activeTab.toUpperCase()} - ${getTodayMMDDYYYY()}]: `;
            updates.internalNotes = (match.internalNotes ? match.internalNotes + '\n' : '') +
              commentPrefix + extracted.comments.join('; ');
          }
          await updateRecord(match.id, updates);
          updatedCount++;
        }

        const matchedProv = match ? providers.find((p) => p.id === match.providerId) : provMatch;
        const matchedEnt =
          matchedEntityByName ||
          (match ? entities.find((e) => e.id === match.entityId) : undefined) ||
          (matchedProv?.primaryEntityId ? entities.find((e) => e.id === matchedProv.primaryEntityId) : undefined);

        const resolvedLegalEntity =
          matchedEnt?.dba ||
          matchedEnt?.legalName ||
          matchedEnt?.name ||
          extracted.entityName ||
          'Unassigned Entity';
        const resolvedPayerName =
          matchedPayerByName?.name ||
          extracted.payerName ||
          (match ? payers.find((p) => p.id === match.payerId)?.name : '') ||
          'Unspecified Insurance';

        replacedRows.push({
          recordId: match?.id || `docx-${activeTab}-${Date.now()}-${i}`,
          clinicianName: extracted.clinicianName || 'Unknown Clinician',
          npi: extracted.npi || matchedProv?.npi || '—',
          discipline: extracted.discipline || match?.discipline || matchedProv?.disciplines?.[0] || 'ABA',
          entityId: matchedEnt?.id || match?.entityId,
          legalEntity: resolvedLegalEntity,
          payerId: matchedPayerByName?.id || match?.payerId,
          payerName: resolvedPayerName,
          stage: extracted.standardizedStage || match?.stage || 'Application Submitted',
          submitted: formattedSub || (match?.submissionDate ? formatDateMMDDYYYY(match.submissionDate, '—') : '—'),
          approved:
            formattedAppr ||
            (match?.approvalDate
              ? formatDateMMDDYYYY(match.approvalDate, '—')
              : extracted.standardizedStage === 'Approved'
              ? formattedEff || '—'
              : '—'),
          effective: formattedEff || (match?.effectiveDate ? formatDateMMDDYYYY(match.effectiveDate, '—') : '—'),
          days: typeof extracted.daysInStage === 'number' ? extracted.daysInStage : (match?.daysInCurrentStage || 0),
          nextFollowUp:
            formattedFollowUp ||
            formattedRecred ||
            (match?.nextFollowUpDate ? formatDateMMDDYYYY(match.nextFollowUpDate, '—') : '—'),
          recredentialingDate: formattedRecred || (match?.recredentialingDueDate ? formatDateMMDDYYYY(match.recredentialingDueDate, '') : ''),
          notes: extracted.comments.join('; ') || match?.internalNotes || '',
          locationName: extracted.locationName || '',
        });
      }

      const dataset: ActiveReportDataset = {
        reportType: activeTab,
        source: 'docx',
        fileName: docxParseResult?.fileName || `Imported_${activeTab}_Report.docx`,
        importedAt: getNowDateTimeMMDDYYYY(),
        importedBy: currentAccount?.name || currentAccount?.email || 'Authorized User',
        reportingPeriod: appliedPeriod,
        rows: replacedRows,
      };

      const updatedState = await saveSharedReportDataset(activeTab, dataset);
      setSharedReportsState(updatedState);
      setSelectedSnapshotId('live');
      resetActiveTabFiltersForNewDoc(activeTab);

      setShowDocxConfirmModal(false);
      setDocxParseResult(null);
      setEditableDocxRecords([]);

      await logAuditEvent({
        actor_email: currentAccount?.email || 'system',
        action: 'DOCUMENT_UPLOAD',
        table_name: 'reports',
        record_id: activeTab,
        new_values: {
          summary: `Published ${activeTab} DOCX report "${dataset.fileName}" (${replacedRows.length} rows, ${updatedCount} Supabase updates)`,
          fileName: dataset.fileName,
          rowCount: replacedRows.length,
        },
      }).catch(() => {});

      addToast(
        `Published ${replacedRows.length} rows to ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} for all tagged report viewers (${updatedCount} Supabase records updated).`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || 'Error applying DOCX updates.', 'error');
    }
  };

  // --------------------------------------------------------------------------
  // ACTIVE DATA RESOLUTION (Shared Weekly/Monthly Dataset vs Historical Snapshot)
  // --------------------------------------------------------------------------
  const activeSnapshot = useMemo(() => {
    if (selectedSnapshotId === 'live') return null;
    return savedSnapshots.find((s) => s.id === selectedSnapshotId) || null;
  }, [selectedSnapshotId, savedSnapshots]);

  // Entities the current user account is permitted to view
  const accessibleEntities = useMemo(() => {
    return entities.filter((e) => canViewEntity(currentAccount, e.id));
  }, [entities, currentAccount]);

  const hasMultipleLinkedEntities = accessibleEntities.length > 1;

  // Base rows for the active tab before filters (strictly scoped by entity access)
  const baseActiveRows: ActiveReportRow[] = useMemo(() => {
    const rawRows: ActiveReportRow[] = activeSnapshot
      ? activeSnapshot.rows.map((r) => ({ ...r }))
      : activeDataset?.rows || [];

    const matchesEntityRecord = (row: ActiveReportRow, ent: (typeof entities)[number]) => {
      if (row.entityId && row.entityId === ent.id) return true;
      const rowEntName = (row.legalEntity || '').toLowerCase().trim();
      if (!rowEntName) return false;
      const candidates = [ent.dba, ent.legalName, ent.name, ent.id]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase().trim());
      return candidates.some((c) => c === rowEntName || rowEntName.includes(c) || c.includes(rowEntName));
    };

    return rawRows.filter((row) => {
      // Single-entity accounts strictly see only their 1 linked entity
      if (accessibleEntities.length === 1) {
        return matchesEntityRecord(row, accessibleEntities[0]);
      }

      if (row.entityId) {
        return canViewEntity(currentAccount, row.entityId);
      }

      // If row came from DOCX without an entityId, check allowedEntities by entity name if account is entity-restricted
      if (
        currentAccount &&
        !isAdminAccount(currentAccount) &&
        !isDeveloper(currentAccount) &&
        Array.isArray(currentAccount.allowedEntities) &&
        currentAccount.allowedEntities.length > 0
      ) {
        return accessibleEntities.some((ent) => matchesEntityRecord(row, ent));
      }

      return true;
    });
  }, [activeSnapshot, activeDataset, currentAccount, entities, accessibleEntities]);

  // Dynamic Entity & Insurance filter options combining DB entities/payers and rows in activeDataset
  const entityFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    accessibleEntities.forEach((e) => {
      const label = e.dba || e.legalName || e.name;
      if (label) map.set(label.toLowerCase(), label);
    });
    if (hasMultipleLinkedEntities) {
      baseActiveRows.forEach((row) => {
        if (row.legalEntity && row.legalEntity !== '—') {
          const key = row.legalEntity.toLowerCase();
          if (!map.has(key)) map.set(key, row.legalEntity);
        }
      });
    }
    return Array.from(map.values())
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ value: name, label: name }));
  }, [accessibleEntities, hasMultipleLinkedEntities, baseActiveRows]);

  const payerFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    payers
      .filter((p) => p.active !== false && p.status !== 'Legacy' && p.isApproved !== false)
      .forEach((p) => {
        if (p.name) map.set(p.name.toLowerCase(), p.name);
      });
    baseActiveRows.forEach((row) => {
      if (row.payerName && row.payerName !== '—') {
        const key = row.payerName.toLowerCase();
        if (!map.has(key)) map.set(key, row.payerName);
      }
    });
    return Array.from(map.values())
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ value: name, label: name }));
  }, [payers, baseActiveRows]);

  const stageFilterOptions = useMemo(() => {
    const defaults = [
      'Intake',
      'Documents Pending',
      'Documents Complete',
      'Application Preparation',
      'CAQH Pending',
      'PAVE Pending',
      'Application Submitted',
      'Payer Review',
      'Resubmitted',
      'Additional Documents Requested',
      'Correction Required',
      'Approved',
      'Linking Pending',
      'Linked',
      'Effective',
      'Recredentialing Due',
      'Overdue',
      'Closed / Not Contracted',
    ];
    const set = new Set<string>(defaults);
    baseActiveRows.forEach((r) => {
      if (r.stage) set.add(r.stage);
    });
    return Array.from(set).map((s) => ({ value: s, label: s }));
  }, [baseActiveRows]);

  // Helper to resolve a date string from ActiveReportRow by appliedDateField
  const getRowDateForField = (row: ActiveReportRow, field: string): string => {
    if (field === 'submissionDate') return row.submitted;
    if (field === 'approvalDate') return row.approved;
    if (field === 'effectiveDate') return row.effective;
    if (field === 'nextFollowUpDate') return row.nextFollowUp;
    if (field === 'recredentialingDueDate') return row.recredentialingDate || row.nextFollowUp;
    return row.effective !== '—' ? row.effective : row.submitted;
  };

  // Filtered rows (applies Entity, Insurance, Discipline, Stage, Date Range, Quick Chip, and Search to BOTH DOCX and System imports)
  const displayedTableRows: ActiveReportRow[] = useMemo(() => {
    const startKey = appliedStartDate ? toComparableDateKey(appliedStartDate) : '';
    const endKey = appliedEndDate ? toComparableDateKey(appliedEndDate) : '';

    return baseActiveRows.filter((row) => {
      // 1. Date filtering
      if (appliedDateField !== 'all') {
        const dateVal = getRowDateForField(row, appliedDateField);
        if (!dateVal || dateVal === '—') return false;
        const dateKey = toComparableDateKey(String(dateVal));
        if (!dateKey) return false;
        if (startKey && dateKey < startKey) return false;
        if (endKey && dateKey > endKey) return false;
      }

      // 2. Discipline filter
      if (selectedDisciplines.length > 0) {
        const rowDisc = (row.discipline || '').toUpperCase();
        if (!selectedDisciplines.some((d) => rowDisc.includes(d.toUpperCase()))) {
          return false;
        }
      }

      // 3. Entity filter (only applied when account has >1 linked entity)
      if (hasMultipleLinkedEntities && selectedEntities.length > 0) {
        const rowEntLower = (row.legalEntity || '').toLowerCase();
        const matchesEnt = selectedEntities.some(
          (sel) => sel.toLowerCase() === rowEntLower || sel === row.entityId
        );
        if (!matchesEnt) return false;
      }

      // 4. Clinic Location filter
      if (selectedClinics.length > 0 && row.locationName) {
        if (!selectedClinics.some((c) => row.locationName!.toLowerCase().includes(c.toLowerCase()))) {
          return false;
        }
      }

      // 5. Insurance Payer filter
      if (selectedPayers.length > 0) {
        const rowPayLower = (row.payerName || '').toLowerCase();
        const matchesPay = selectedPayers.some(
          (sel) => sel.toLowerCase() === rowPayLower || sel === row.payerId
        );
        if (!matchesPay) return false;
      }

      // 6. Stage multi-select
      if (selectedStages.length > 0 && !selectedStages.includes(row.stage)) {
        return false;
      }

      // 7. Quick Stage chip
      if (filterStage !== 'ALL') {
        if (filterStage === 'SUBMITTED' && !['Application Submitted', 'Resubmitted', 'Payer Review'].includes(row.stage)) return false;
        if (filterStage === 'APPROVED' && !['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(row.stage)) return false;
        if (filterStage === 'INTAKE' && !['Intake', 'Documents Pending', 'Documents Complete'].includes(row.stage)) return false;
        if (filterStage === 'OVERDUE' && row.stage !== 'Overdue') return false;
        if (filterStage === 'FOLLOW_UP' && (!row.nextFollowUp || row.nextFollowUp === '—')) return false;
      }

      // 8. Search query across Clinician, NPI, Insurance, Entity, Discipline, Stage, Notes/Comments
      if (tableSearchQuery.trim()) {
        const q = tableSearchQuery.toLowerCase();
        return (
          row.clinicianName.toLowerCase().includes(q) ||
          row.npi.toLowerCase().includes(q) ||
          row.payerName.toLowerCase().includes(q) ||
          row.discipline.toLowerCase().includes(q) ||
          row.legalEntity.toLowerCase().includes(q) ||
          row.stage.toLowerCase().includes(q) ||
          (row.notes || '').toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [
    baseActiveRows,
    appliedDateField,
    appliedStartDate,
    appliedEndDate,
    selectedDisciplines,
    selectedEntities,
    hasMultipleLinkedEntities,
    selectedClinics,
    selectedPayers,
    selectedStages,
    filterStage,
    tableSearchQuery,
  ]);

  // Group filtered rows: Per Legal Entity -> First by Insurance Payer -> Clinicians under credentialing
  const groupedReportByEntity = useMemo(() => {
    const entityMap = new Map<
      string,
      {
        entityName: string;
        payerMap: Map<string, ActiveReportRow[]>;
        totalClinicians: number;
        approvedCount: number;
        submittedCount: number;
        overdueCount: number;
      }
    >();

    displayedTableRows.forEach((row) => {
      const entityName = row.legalEntity || 'Unassigned Entity';
      const payerName = row.payerName || 'Unspecified Insurance';

      if (!entityMap.has(entityName)) {
        entityMap.set(entityName, {
          entityName,
          payerMap: new Map<string, ActiveReportRow[]>(),
          totalClinicians: 0,
          approvedCount: 0,
          submittedCount: 0,
          overdueCount: 0,
        });
      }

      const entBucket = entityMap.get(entityName)!;
      if (!entBucket.payerMap.has(payerName)) {
        entBucket.payerMap.set(payerName, []);
      }
      entBucket.payerMap.get(payerName)!.push(row);

      entBucket.totalClinicians += 1;
      if (['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(row.stage)) {
        entBucket.approvedCount += 1;
      } else if (['Application Submitted', 'Resubmitted', 'Payer Review'].includes(row.stage)) {
        entBucket.submittedCount += 1;
      } else if (row.stage === 'Overdue') {
        entBucket.overdueCount += 1;
      }
    });

    return Array.from(entityMap.values())
      .sort((a, b) => a.entityName.localeCompare(b.entityName))
      .map((ent) => ({
        entityName: ent.entityName,
        totalClinicians: ent.totalClinicians,
        approvedCount: ent.approvedCount,
        submittedCount: ent.submittedCount,
        overdueCount: ent.overdueCount,
        payers: Array.from(ent.payerMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([payerName, rows]) => ({
            payerName,
            rows: [...rows].sort((a, b) => a.clinicianName.localeCompare(b.clinicianName)),
            approvedCount: rows.filter((r) => ['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(r.stage)).length,
            submittedCount: rows.filter((r) => ['Application Submitted', 'Resubmitted', 'Payer Review'].includes(r.stage)).length,
            overdueCount: rows.filter((r) => r.stage === 'Overdue').length,
          })),
      }));
  }, [displayedTableRows]);

  // --------------------------------------------------------------------------
  // DYNAMIC KPI CALCULATIONS (Updates live from filtered Weekly/Monthly rows)
  // --------------------------------------------------------------------------
  const computedKpis = useMemo(() => {
    if (activeSnapshot && selectedEntities.length === 0 && selectedPayers.length === 0 && selectedDisciplines.length === 0 && selectedStages.length === 0 && !tableSearchQuery.trim()) {
      return activeSnapshot.kpis;
    }

    const rows = displayedTableRows;
    const activeIntakes = rows.filter((r) => ['Intake', 'Documents Pending', 'Documents Complete'].includes(r.stage)).length;
    const appPrep = rows.filter((r) => r.stage === 'Application Preparation').length;
    const submittedToPayers = rows.filter((r) => ['Application Submitted', 'Resubmitted', 'Payer Review'].includes(r.stage)).length;
    const followUpsDue = rows.filter((r) => r.nextFollowUp && r.nextFollowUp !== '—' && !['Approved', 'Linked', 'Effective', 'Closed / Not Contracted'].includes(r.stage)).length;
    const approvedActive = rows.filter((r) => ['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(r.stage)).length;
    const overdueDelayed = rows.filter((r) => r.stage === 'Overdue').length;
    const totalDays = rows.reduce((sum, r) => sum + (r.days || 0), 0);

    return {
      activeIntakes,
      appPrep,
      submittedToPayers,
      followUpsDue,
      approvedActive,
      overdueDelayed,
      totalRecords: rows.length,
      averageCycleDays: rows.length > 0 ? Math.round(totalDays / rows.length) : 0,
    };
  }, [activeSnapshot, displayedTableRows, selectedEntities, selectedPayers, selectedDisciplines, selectedStages, tableSearchQuery]);

  // Missing date count helper
  const missingDateCount = useMemo(() => {
    if (appliedDateField === 'all') return 0;
    return baseActiveRows.filter((r) => {
      const val = getRowDateForField(r, appliedDateField);
      return !val || val === '—';
    }).length;
  }, [baseActiveRows, appliedDateField]);

  // --------------------------------------------------------------------------
  // GOOGLE SHEETS ACTIONS
  // --------------------------------------------------------------------------
  const handleConnectGoogle = async (): Promise<boolean> => {
    try {
      setIsConnectingGoogle(true);
      const res = await signInWithGoogle();
      if (res) {
        setGoogleUser(res.user);
        setGoogleToken(res.accessToken);
        addToast(`Connected to Google as ${res.user.email}! Direct Google Sheets synchronization is ready.`, 'success');
        return true;
      }
      return false;
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.message?.toLowerCase().includes('popup')
      ) {
        addToast('Browser popup blocked. Please allow popups for Google sign-in to authorize spreadsheet access.', 'warning');
      } else {
        addToast(err?.message || 'Failed to authenticate with Google.', 'error');
      }
      return false;
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await signOutGoogle();
      setGoogleUser(null);
      setGoogleToken(null);
      addToast('Disconnected Google account.', 'info');
    } catch {
      addToast('Error disconnecting Google account.', 'error');
    }
  };

  const handleInstantInitializeMasterWorkbook = async () => {
    try {
      setIsSyncing(true);
      const conf = await initializeMasterWorkbookDirectly();
      setSheetsConfig(conf);
      setActiveTab('weekly');
      setShowLinkSheetModal(false);
      addToast('Master Workbook created and attached by system! All 5 subsheets with company logo formula and live records are active.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Failed to auto-attach workbook.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOpenGoogleSheetsNew = () => {
    try {
      const tsv = generateClipboardFormattedTsv(records, providers, payers, entities);
      navigator.clipboard.writeText(tsv);
      window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
      addToast('Opened sheets.new and copied all formatted data to clipboard! Click cell A1 and press Ctrl+V.', 'success');
    } catch {
      window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
      addToast('Opened sheets.new! In your new sheet, use "Copy Formatted Data" to paste into cell A1.', 'info');
    }
  };

  const handleCopyFormattedSheetData = () => {
    try {
      const tsv = generateClipboardFormattedTsv(records, providers, payers, entities);
      navigator.clipboard.writeText(tsv);
      setCopiedData(true);
      addToast('Ready-to-paste spreadsheet data copied to clipboard (includes company logo formula & all records)!', 'success');
      setTimeout(() => setCopiedData(false), 3000);
    } catch {
      addToast('Failed to copy spreadsheet data to clipboard.', 'error');
    }
  };

  const handleCopyWeeklySheetData = () => {
    try {
      const tsv = generateWeeklySheetTsv(records, providers, payers, entities, appliedPeriod);
      navigator.clipboard.writeText(tsv);
      setCopiedWeeklyData(true);
      addToast('Weekly Sheet data copied to clipboard! (Includes logo formula, 7-day cadence KPIs & records). In your weekly sheet, click cell A1 and press Ctrl+V.', 'success');
      setTimeout(() => setCopiedWeeklyData(false), 3000);
    } catch {
      addToast('Failed to copy weekly spreadsheet data.', 'error');
    }
  };

  const handleCopyMonthlySheetData = () => {
    try {
      const tsv = generateMonthlySheetTsv(records, providers, payers, entities, appliedPeriod);
      navigator.clipboard.writeText(tsv);
      setCopiedMonthlyData(true);
      addToast('Monthly Review data copied to clipboard! (Includes logo formula, executive KPI pipeline & records). In your monthly sheet, click cell A1 and press Ctrl+V.', 'success');
      setTimeout(() => setCopiedMonthlyData(false), 3000);
    } catch {
      addToast('Failed to copy monthly spreadsheet data.', 'error');
    }
  };

  const handleCopyAppsScriptCode = () => {
    try {
      navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_SOURCE);
      setCopiedScript(true);
      addToast('Google Apps Script code copied to clipboard! Paste it into Extensions > Apps Script in your sheet.', 'success');
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      addToast('Failed to copy code to clipboard.', 'error');
    }
  };

  const handleSaveAndTestWebhook = async (targetType: 'weekly' | 'monthly' | 'both') => {
    const urlToTest = targetType === 'monthly' ? webhookMonthlyInput : webhookWeeklyInput;
    if (!urlToTest || !urlToTest.trim() || !urlToTest.startsWith('http')) {
      setWebhookStatusMessage({
        type: 'error',
        text: 'Please paste a valid Webhook URL starting with https://script.google.com/...',
      });
      return;
    }

    setIsTestingWebhook(true);
    setWebhookStatusMessage(null);
    try {
      const testRes = await testWebhookConnection(urlToTest.trim(), targetType === 'monthly' ? 'monthly' : 'weekly');
      if (testRes.success) {
        const updated = await saveGoogleSheetsConfig({
          weeklyWebhookUrl: targetType === 'monthly' ? sheetsConfig.weeklyWebhookUrl : urlToTest.trim(),
          monthlyWebhookUrl: targetType === 'weekly' ? sheetsConfig.monthlyWebhookUrl : (targetType === 'both' ? urlToTest.trim() : (webhookMonthlyInput.trim() || urlToTest.trim())),
          defaultWebhookUrl: urlToTest.trim(),
        });
        setSheetsConfig(updated);
        setWebhookStatusMessage({
          type: 'success',
          text: 'Google Apps Script Webhook connected successfully! 1-Click automated sync is now active.',
        });
        addToast('Webhook connected and verified! You can now use 1-Click Auto-Sync.', 'success');
      } else {
        setWebhookStatusMessage({
          type: 'error',
          text: testRes.message || 'Could not reach the Apps Script Webhook. Make sure it is deployed as "Web app" with access: "Anyone".',
        });
      }
    } catch (err: any) {
      setWebhookStatusMessage({
        type: 'error',
        text: err?.message || 'Error testing webhook endpoint.',
      });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const handleRequestSync = async (target: 'weekly' | 'monthly') => {
    if (!googleToken) {
      addToast('Please connect your Google Account to authorize direct spreadsheet synchronization.', 'info');
      const connected = await handleConnectGoogle();
      if (!connected) return;
    }
    setPendingSyncTarget(target);
    setShowSyncConfirmModal(true);
  };

  const handleSyncWeeklySheet = () => handleRequestSync('weekly');
  const handleSyncMonthlySheet = () => handleRequestSync('monthly');

  const handleExecuteConfirmedSync = async () => {
    if (!pendingSyncTarget) return;
    const target = pendingSyncTarget;
    const targetSheet = target === 'weekly' ? weeklySheet : monthlySheet;
    const userEmail = googleUser?.email || currentUser?.email || currentAccount?.email || 'Joel Mathew Reji';

    setIsExecutingConfirmedSync(true);
    if (target === 'weekly') setIsSyncingWeekly(true);
    else setIsSyncingMonthly(true);

    try {
      // 1. Primary Direct Push via Google Sheets REST API v4 using OAuth access token
      if (googleToken) {
        const directRes = await directPushAllSubsheetsViaGoogleApi(
          googleToken,
          target,
          records,
          providers,
          payers,
          entities,
          targetSheet.spreadsheetId,
          userEmail
        );

        if (directRes.success) {
          const refreshed = await fetchGoogleSheetsConfig();
          setSheetsConfig(refreshed);
          setShowSyncConfirmModal(false);
          addToast(`Direct Google Sheets Sync Success! Pushed ${records.length} records and ${activeFollowUpMonths.length} active month subsheets directly to "${targetSheet.sheetTitle}".`, 'success');
          return;
        } else {
          if (directRes.error?.includes('401') || directRes.error?.toLowerCase().includes('expired')) {
            setGoogleToken(null);
            addToast('Google session expired. Please sign in with Google again.', 'warning');
            setShowSyncConfirmModal(false);
            return;
          }
          throw new Error(directRes.message || 'Direct Google Sheets sync failed.');
        }
      }

      // 2. Fallback to Google Apps Script Webhook
      const targetWebhook = target === 'weekly'
        ? (sheetsConfig.weeklyWebhookUrl || sheetsConfig.defaultWebhookUrl)
        : (sheetsConfig.monthlyWebhookUrl || sheetsConfig.defaultWebhookUrl);

      const result = await syncToGoogleSheetsViaWebhook(
        target,
        records,
        providers,
        payers,
        entities,
        targetWebhook || undefined,
        userEmail
      );

      if (result.success && result.mode === 'webhook_executed') {
        const refreshed = await fetchGoogleSheetsConfig();
        setSheetsConfig(refreshed);
        setShowSyncConfirmModal(false);
        addToast(`1-Click Auto-Sync Success! Pushed ${records.length} records and active month subsheets directly to your Google Sheet.`, 'success');
      } else if (result.mode === 'webhook_needed' || !targetWebhook) {
        setShowSyncConfirmModal(false);
        setWebhookStatusMessage({
          type: 'info',
          text: 'Connect via Direct Google Account Sync above, or paste your deployed Apps Script Webhook URL for 1-click sync.',
        });
        setShowWebhookModal(true);
      } else {
        setShowSyncConfirmModal(false);
        addToast(result.message || 'Auto-sync completed.', 'info');
      }
    } catch (err: any) {
      addToast(err?.message || 'Failed to auto-sync Google Sheet.', 'error');
    } finally {
      setIsExecutingConfirmedSync(false);
      setIsSyncingWeekly(false);
      setIsSyncingMonthly(false);
    }
  };

  const handleDirectGoogleSignInAndSync = async (target: 'weekly' | 'monthly') => {
    try {
      let activeToken = googleToken;
      if (!activeToken) {
        setIsConnectingGoogle(true);
        const res = await signInWithGoogle();
        if (!res?.accessToken) {
          addToast('Could not acquire Google authorization token.', 'error');
          return;
        }
        activeToken = res.accessToken;
        setGoogleUser(res.user);
        setGoogleToken(res.accessToken);
        addToast(`Connected to Google as ${res.user.email}!`, 'success');
      }

      if (target === 'weekly') {
        setIsSyncingWeekly(true);
        const directRes = await directPushAllSubsheetsViaGoogleApi(
          activeToken,
          'weekly',
          records,
          providers,
          payers,
          entities,
          weeklySheet.spreadsheetId,
          currentUser?.email || currentAccount?.email || 'Joel Mathew Reji'
        );
        if (directRes.success) {
          const refreshed = await fetchGoogleSheetsConfig();
          setSheetsConfig(refreshed);
          setShowWebhookModal(false);
          addToast(`Direct Google API Sync Succeeded! Updated About, Dashboard, 19-col Master, and ${activeFollowUpMonths.length} active month subsheets in your Weekly Sheet.`, 'success');
        } else {
          addToast(directRes.message || 'Direct sync failed.', 'error');
        }
      } else {
        setIsSyncingMonthly(true);
        const directRes = await directPushAllSubsheetsViaGoogleApi(
          activeToken,
          'monthly',
          records,
          providers,
          payers,
          entities,
          monthlySheet.spreadsheetId,
          currentUser?.email || currentAccount?.email || 'Joel Mathew Reji'
        );
        if (directRes.success) {
          const refreshed = await fetchGoogleSheetsConfig();
          setSheetsConfig(refreshed);
          setShowWebhookModal(false);
          addToast(`Direct Google API Sync Succeeded! Updated About, Dashboard, 19-col Master, and ${activeFollowUpMonths.length} active month subsheets in your Monthly Sheet.`, 'success');
        } else {
          addToast(directRes.message || 'Direct sync failed.', 'error');
        }
      }
    } catch (err: any) {
      addToast(err?.message || 'Direct Google sync failed.', 'error');
    } finally {
      setIsConnectingGoogle(false);
      setIsSyncingWeekly(false);
      setIsSyncingMonthly(false);
    }
  };

  const handleCreateWorkbook = async () => {
    setIsSyncing(true);
    try {
      if (googleToken) {
        const wb = await createCredentialingWorkbook(googleToken, googleUser?.email || currentAccount?.email);
        setSheetsConfig((prev) => ({
          ...prev,
          spreadsheetId: wb.spreadsheetId,
          spreadsheetUrl: wb.spreadsheetUrl,
          lastSyncedAt: new Date().toISOString(),
        }));
        await syncAppToGoogleSheets(
          googleToken,
          wb.spreadsheetId,
          records,
          providers,
          payers,
          entities,
          googleUser?.email || currentAccount?.email
        );
        addToast('New Google Sheets workbook initialized and live records synchronized!', 'success');
      } else {
        setShowLinkSheetModal(true);
      }
    } catch (err: any) {
      addToast(err.message || 'Failed to create workbook.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLinkCustomSheet = async () => {
    if (!customSheetInput.trim()) return;
    let sheetId = customSheetInput.trim();
    const match = sheetId.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      sheetId = match[1];
    }
    if (sheetId.length < 20 || sheetId.startsWith('1PTS-')) {
      addToast('Please provide a valid Google Sheet URL from your browser address bar (e.g., https://docs.google.com/spreadsheets/d/...)', 'error');
      return;
    }
    const sheetUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;
    try {
      setIsSyncing(true);
      const updated = await saveGoogleSheetsConfig({
        spreadsheetId: sheetId,
        spreadsheetUrl: sheetUrl,
        sheetTitle: 'Proficio Therapy Services — Credentialing Master Workbook',
        lastSyncedAt: new Date().toISOString(),
        lastSyncStatus: 'SUCCESS',
        lastSyncMessage: 'Google Sheet linked successfully with two-way sync active.',
      });
      setSheetsConfig(updated);
      setShowLinkSheetModal(false);
      setCustomSheetInput('');
      addToast('Google Sheets workbook linked successfully!', 'success');

      await syncAppToGoogleSheets(
        googleToken,
        sheetId,
        records,
        providers,
        payers,
        entities,
        googleUser?.email || currentAccount?.email
      );
      addToast('Exported live credentialing records to linked spreadsheet!', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Failed to link Google Sheets workbook.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopySheetLink = () => {
    const url = sheetsConfig.spreadsheetUrl || (sheetsConfig.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${sheetsConfig.spreadsheetId}/edit` : '');
    if (url) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      addToast('Google Sheets link copied to clipboard!', 'info');
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleSyncToSheets = async () => {
    if (!isRealSpreadsheetLinked || !sheetsConfig.spreadsheetId) {
      setShowLinkSheetModal(true);
      addToast('Please link your Google Sheet URL first.', 'info');
      return;
    }
    const targetSheetId = sheetsConfig.spreadsheetId;
    setIsSyncing(true);
    setSyncDirection('export');
    setShowConfirmModal(null);
    try {
      const res = await syncAppToGoogleSheets(
        googleToken,
        targetSheetId,
        records,
        providers,
        payers,
        entities,
        googleUser?.email || currentAccount?.email
      );
      if (res.success) {
        setSheetsConfig((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          lastSyncStatus: 'SUCCESS',
        }));
        addToast(`Exported ${res.recordsSynced} records to Google Sheets Live_Records!`, 'success');
      } else {
        addToast(res.error || 'Export failed.', 'error');
      }
    } catch (err: any) {
      addToast(err.message || 'Export failed.', 'error');
    } finally {
      setIsSyncing(false);
      setSyncDirection(null);
    }
  };

  const handlePullFromSheets = async () => {
    if (!isRealSpreadsheetLinked || !sheetsConfig.spreadsheetId) {
      setShowLinkSheetModal(true);
      addToast('Please link your Google Sheet URL first.', 'info');
      return;
    }
    const targetSheetId = sheetsConfig.spreadsheetId;
    setIsSyncing(true);
    setSyncDirection('import');
    setShowConfirmModal(null);
    try {
      const res = await syncSheetsToApp(
        googleToken,
        targetSheetId,
        records,
        googleUser?.email || currentAccount?.email
      );
      if (res.success) {
        if (res.updatedRecords && res.updatedRecords.length > 0) {
          for (const rec of res.updatedRecords) {
            updateRecord(rec.id, rec);
          }
        }
        if (res.addedRecords && res.addedRecords.length > 0) {
          for (const rec of res.addedRecords) {
            addRecord(rec);
          }
        }
        if (res.conflicts && res.conflicts.length > 0) {
          setConflictList(res.conflicts);
        }
        setSheetsConfig((prev) => ({
          ...prev,
          lastSyncedAt: new Date().toISOString(),
          lastSyncStatus: res.conflicts && res.conflicts.length > 0 ? 'CONFLICT_DETECTED' : 'SUCCESS',
        }));
        addToast(
          `Import complete: Data in sheet verified & reflected on application! (${res.recordsSynced || 0} records synchronized).`,
          'success'
        );
      } else {
        addToast(res.error || 'Import from Sheets failed.', 'error');
      }
    } catch (err: any) {
      addToast(err.message || 'Import from Sheets failed.', 'error');
    } finally {
      setIsSyncing(false);
      setSyncDirection(null);
    }
  };

  // --------------------------------------------------------------------------
  // MANUAL SNAPSHOT CREATION & HISTORICAL CORRECTIONS
  // --------------------------------------------------------------------------
  const handleSaveReportSnapshot = async () => {
    if (!isAuthorized) {
      addToast('Only authorized credentialing managers or administrators can save snapshots.', 'error');
      return;
    }

    setIsSavingSnapshot(true);
    try {
      const snapPayload: Omit<ReportSnapshot, 'id' | 'createdAt' | 'version'> = {
        reportType: activeTab === 'weekly' ? 'weekly' : 'monthly',
        reportingPeriod: appliedPeriod,
        reportDate: todayStr,
        entityScope: 'PTS LLC & PSTG INC',
        dateField: appliedDateField,
        startDate: appliedStartDate,
        endDate: appliedEndDate,
        kpis: computedKpis,
        rows: displayedTableRows,
        createdBy: currentAccount?.name || currentAccount?.email || 'Authorized Lead',
        correctionNote: snapshotNote.trim() || undefined,
      };

      const saved = await saveReportSnapshot(snapPayload);
      setSavedSnapshots((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)]);
      setSelectedSnapshotId(saved.id);
      setShowSaveSnapshotModal(false);
      setSnapshotNote('');

      // Also archive snapshot to Google Sheets if connected
      if (googleToken && sheetsConfig.spreadsheetId) {
        archiveSnapshotToGoogleSheets(
          googleToken,
          sheetsConfig.spreadsheetId,
          saved,
          googleUser?.email || currentAccount?.email
        ).then((res) => {
          if (res.success) {
            addToast(`Snapshot archived to Google Sheets tab "${res.sheetName}"!`, 'info');
          }
        }).catch(console.warn);
      }

      addToast(`Report snapshot "${saved.reportingPeriod}" successfully preserved in database!`, 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to save snapshot.', 'error');
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  const handleSaveCorrection = async () => {
    if (!activeSnapshot || !isAuthorized) return;
    if (!correctionReason.trim()) {
      addToast('Please enter an audit reason for the historical correction.', 'error');
      return;
    }

    setIsSavingSnapshot(true);
    try {
      const revised = await saveReportSnapshot({
        ...activeSnapshot,
        id: activeSnapshot.id,
        isCorrection: true,
        correctionNote: correctionReason.trim(),
        createdBy: currentAccount?.name || currentAccount?.email || 'Authorized Lead',
      });

      setSavedSnapshots((prev) => [revised, ...prev.filter((s) => s.id !== revised.id)]);
      setSelectedSnapshotId(revised.id);
      setShowCorrectionModal(false);
      setCorrectionReason('');

      // Archive revision to Google Sheets if connected
      if (googleToken && sheetsConfig.spreadsheetId) {
        archiveSnapshotToGoogleSheets(
          googleToken,
          sheetsConfig.spreadsheetId,
          revised,
          googleUser?.email || currentAccount?.email
        ).catch(console.warn);
      }

      addToast(`Audited revision v${revised.version} saved with preserved historical trail.`, 'success');
    } catch (err: any) {
      addToast(err.message || 'Failed to save correction.', 'error');
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  // Export CSV (Grouped cleanly by Entity -> Insurance -> Clinician)
  const handleExportCsv = () => {
    const headers = [
      'Report Type',
      'Legal Entity',
      'Insurance Payer',
      'Clinician Name',
      'NPI',
      'Discipline',
      'Stage',
      'Submitted Date',
      'Approval Date',
      'Effective Date',
      'Next Follow-Up Date',
      'Days in Stage',
      'Notes / Comments',
    ];
    const sortedRows = [...displayedTableRows].sort(
      (a, b) =>
        a.legalEntity.localeCompare(b.legalEntity) ||
        a.payerName.localeCompare(b.payerName) ||
        a.clinicianName.localeCompare(b.clinicianName)
    );
    const rows = sortedRows.map((r) => [
      activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review',
      `"${(r.legalEntity || '').replace(/"/g, '""')}"`,
      `"${(r.payerName || '').replace(/"/g, '""')}"`,
      `"${(r.clinicianName || '').replace(/"/g, '""')}"`,
      r.npi,
      r.discipline,
      `"${(r.stage || '').replace(/"/g, '""')}"`,
      r.submitted,
      r.approved,
      r.effective,
      r.nextFollowUp,
      r.days,
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [
      `# PROFICIO THERAPY SERVICES - ${activeTab === 'weekly' ? 'WEEKLY STATUS' : 'MONTHLY REVIEW'} CREDENTIALING REPORT`,
      `# Period: ${appliedPeriod} | Date: ${todayStr} | Published: ${activeDataset?.importedAt || todayStr}`,
      headers.join(','),
      ...rows.map((row) => row.join(',')),
    ].join('\n');

    triggerFileDownload(
      csvContent,
      `Proficio_${activeTab === 'weekly' ? 'Weekly_Status' : 'Monthly_Review'}_Report_${todayStr}.csv`
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const hasVisibleReportData = Boolean(activeDataset || activeSnapshot);

  return (
    <div className="space-y-6 pb-16">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & SEPARATE WEEKLY / MONTHLY TAB SWITCHER                    */}
      {/* ========================================================================= */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200/80 text-[#2B4C9D] flex items-center justify-center shadow-xs shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-[#2B4C9D]" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Executive Credentialing Reports
            </h2>
            <p className="text-xs text-slate-500">
              Separate Weekly Status &amp; Monthly Review Reports &bull; Shared Persistent Workspace
            </p>
          </div>
        </div>

        {/* Tab Switcher & Permission-Gated Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Separate Weekly & Monthly Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleSwitchReportTab('weekly')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                !showAiReportMaker && activeTab === 'weekly' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Weekly Status</span>
              {sharedReportsState.weekly && (
                <span className="px-1.5 py-0.2 bg-blue-100 text-[#2B4C9D] rounded text-[10px] font-extrabold">
                  {sharedReportsState.weekly.rows.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchReportTab('monthly')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                !showAiReportMaker && activeTab === 'monthly' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-emerald-600" />
              <span>Monthly Review</span>
              {sharedReportsState.monthly && (
                <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[10px] font-extrabold">
                  {sharedReportsState.monthly.rows.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowAiReportMaker(true)}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                showAiReportMaker ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>AI Report Maker</span>
            </button>
          </div>

          {/* Quick Actions */}
          {!showAiReportMaker && (
          <div className="flex flex-wrap items-center gap-1.5">
            {canUploadReports && (
              <>
                <button
                  type="button"
                  onClick={handleImportFromSystem}
                  disabled={isImportingFromSystem}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
                  title={`Publish live system data into ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} for all report viewers`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isImportingFromSystem ? 'animate-spin' : ''}`} />
                  <span>{isImportingFromSystem ? 'Importing...' : 'Import from System'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => docxFileInputRef.current?.click()}
                  disabled={isParsingDocx}
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
                  title={`Upload ${activeTab === 'weekly' ? 'Weekly' : 'Monthly'} status report (.docx) to publish to all report viewers`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{isParsingDocx ? 'Parsing DOCX...' : 'Import DOCX'}</span>
                </button>
                <input
                  ref={docxFileInputRef}
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={handleDocxFileUpload}
                />
              </>
            )}

            {canFlushReports && (
              <button
                type="button"
                onClick={handleFlushReports}
                disabled={isFlushing || !activeDataset}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                title={`Flush ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} report so new documents can be added`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFlushing ? 'Flushing...' : `Flush ${activeTab === 'weekly' ? 'Weekly' : 'Monthly'}`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => syncSharedReportsFromServer(true)}
              disabled={isRefreshingSharedState}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer transition-colors"
              title="Check for newly published Weekly/Monthly reports"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingSharedState ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={handleExportCsv}
              disabled={!hasVisibleReportData}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Download grouped report data as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={!hasVisibleReportData}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
          )}
        </div>
      </div>

      {/* Standalone AI Report Maker inside Reports tab */}
      {showAiReportMaker ? (
        <AiReportMaker />
      ) : (
        <>
      {/* Published Source Banner for Active Tab (Weekly or Monthly) */}
      {activeDataset && (
        <div
          className={`px-4 py-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs print:hidden ${
            activeDataset.source === 'docx'
              ? 'bg-sky-50 border-sky-200 text-sky-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            <FileCheck className={`w-4 h-4 shrink-0 ${activeDataset.source === 'docx' ? 'text-sky-600' : 'text-emerald-600'}`} />
            <span>
              <strong>
                {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} Published Dataset:
              </strong>{' '}
              {activeDataset.fileName || (activeDataset.source === 'docx' ? 'Imported DOCX' : 'System Roster')} (
              {activeDataset.rows.length} rows &bull; Published {activeDataset.importedAt} by{' '}
              <strong>{activeDataset.importedBy}</strong>). Persisted for all users with Reports access until flushed or replaced.
            </span>
          </div>
          {!canUploadReports && !canFlushReports && (
            <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-slate-700 font-bold text-[11px] shrink-0">
              Read-Only Access
            </span>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. CLEAN EMPTY STATE UNTIL AUTHORIZED USER PUBLISHES WEEKLY OR MONTHLY    */}
      {/* ========================================================================= */}
      {isLoadingSharedState ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-xs text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-[#2B4C9D] animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">
            Loading shared {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} report...
          </p>
        </div>
      ) : !hasVisibleReportData ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 shadow-xs text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 text-[#2B4C9D] flex items-center justify-center mx-auto">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h3 className="text-lg font-bold text-slate-900">
              No {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} Report Published Yet
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {canUploadReports
                ? `This ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} section is completely separate from the ${activeTab === 'weekly' ? 'Monthly Review' : 'Weekly Status'} tab. Upload a formatted .docx report or click Import from System to publish this report for everyone with Reports access.`
                : `No ${activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} report has been published yet. Once an authorized user uploads a .docx report or imports from the system, it will appear here automatically.`}
            </p>
          </div>
          {canUploadReports && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => docxFileInputRef.current?.click()}
                disabled={isParsingDocx}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
              >
                <FileText className="w-4 h-4" />
                <span>{isParsingDocx ? 'Parsing DOCX...' : `Import ${activeTab === 'weekly' ? 'Weekly' : 'Monthly'} DOCX`}</span>
              </button>
              <button
                type="button"
                onClick={handleImportFromSystem}
                disabled={isImportingFromSystem}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-2 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isImportingFromSystem ? 'animate-spin' : ''}`} />
                <span>{isImportingFromSystem ? 'Importing...' : 'Import from System'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2B4C9D] flex items-center justify-center font-bold">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} Filters &amp; Date Engine
              </h3>
              <p className="text-[11px] text-slate-500">
                Filter by Legal Entity, Insurance Payer, Discipline, Stage, and Date (MM-DD-YYYY). Filters stay active until Flush or new docs.
              </p>
            </div>
          </div>

          {/* Historical Snapshot Selector */}
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-slate-700 flex items-center space-x-1">
              <History className="w-3.5 h-3.5 text-slate-500" />
              <span>View Mode:</span>
            </span>
            <select
              value={selectedSnapshotId}
              onChange={(e) => {
                setSelectedSnapshotId(e.target.value);
                if (e.target.value === 'live') {
                  addToast(`Viewing active published ${activeTab} report.`, 'info');
                } else {
                  const snap = savedSnapshots.find((s) => s.id === e.target.value);
                  if (snap) {
                    addToast(`Viewing historical snapshot: ${snap.reportingPeriod}`, 'info');
                  }
                }
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 cursor-pointer"
            >
              <option value="live">
                Published {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} Dataset
              </option>
              {savedSnapshots.length > 0 && (
                <optgroup label="Saved Historical Snapshots">
                  {savedSnapshots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.reportType === 'weekly' ? 'Weekly' : 'Monthly'} • {s.reportingPeriod} {s.isCorrection ? `(v${s.version} Revised)` : `(v${s.version})`}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {selectedSnapshotId !== 'live' && (
              <button
                onClick={() => setSelectedSnapshotId('live')}
                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#2B4C9D] text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Return to Published
              </button>
            )}
          </div>
        </div>

        {/* Filter Form Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
          {/* 1. Reporting Period Preset */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Reporting Period:</label>
            <select
              value={configuredPeriod}
              onChange={(e) => handlePeriodPresetChange(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 cursor-pointer"
            >
              {activeTab === 'weekly' ? (
                <>
                  <option value={`Week ${currentWeekNum} • Current Year ${currentYear}`}>
                    Current Week (Week {currentWeekNum})
                  </option>
                  <option value={`Week ${Math.max(1, currentWeekNum - 1)} • Current Year ${currentYear}`}>
                    Prior Week (Week {Math.max(1, currentWeekNum - 1)})
                  </option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52].map((w) => (
                    <option key={w} value={`Week ${w} • Current Year ${currentYear}`}>
                      Week {w} • {currentYear}
                    </option>
                  ))}
                </>
              ) : (
                <>
                  {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m) => (
                    <option key={m} value={`${m} ${currentYear}`}>
                      {m} {currentYear}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          {/* 2. Date Field Selector */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Evaluate Date Field:</label>
            <select
              value={configuredDateField}
              onChange={(e) => setConfiguredDateField(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 cursor-pointer"
            >
              <option value="all">All Dates (Full Operational Roster)</option>
              <option value="submissionDate">Submission Date (Payer Review)</option>
              <option value="approvalDate">Approval Date (Payer Approved)</option>
              <option value="effectiveDate">Effective Date (In-Network)</option>
              <option value="recredentialingDueDate">Expiration / Re-credentialing Date</option>
              <option value="nextFollowUpDate">Next Follow-Up Date (Cadence)</option>
              <option value="intakeDate">Intake / Creation Date</option>
              <option value="updatedAt">Last Modified Date</option>
            </select>
          </div>

          {/* 3. Start Date (MM-DD-YYYY) */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Start Date (MM-DD-YYYY):</label>
            <DateInputMMDDYYYY
              value={configuredStartDate}
              onChange={setConfiguredStartDate}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          {/* 4. End Date (MM-DD-YYYY) */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">End Date (MM-DD-YYYY):</label>
            <DateInputMMDDYYYY
              value={configuredEndDate}
              onChange={setConfiguredEndDate}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          {/* 5. Action Buttons (Apply, Reset, Save Report) */}
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleApplyFilters}
              className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center space-x-1.5 ${
                hasUnappliedFilters
                  ? 'bg-[#2B4C9D] text-white shadow-md ring-2 ring-blue-300 animate-pulse'
                  : 'bg-[#2B4C9D] text-white shadow-xs hover:bg-[#203a7a]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              className="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-xs cursor-pointer transition-colors"
              title="Reset to default dates"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {isAuthorized && selectedSnapshotId === 'live' && (
              <button
                type="button"
                onClick={() => setShowSaveSnapshotModal(true)}
                className="py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center space-x-1 cursor-pointer shadow-xs transition-colors whitespace-nowrap"
                title="Save current period report as immutable snapshot"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Report</span>
              </button>
            )}

            {isAuthorized && selectedSnapshotId !== 'live' && (
              <button
                type="button"
                onClick={() => setShowCorrectionModal(true)}
                className="py-2 px-3 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs flex items-center space-x-1 cursor-pointer shadow-xs transition-colors whitespace-nowrap"
                title="Record an audited correction to this snapshot"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Revise Snapshot</span>
              </button>
            )}
          </div>
        </div>

        {/* Global Multi-Select Dimension Filters */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
              <Filter className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Multi-Select Dimension Filters:</span>
            </span>
            {(selectedDisciplines.length > 0 || (hasMultipleLinkedEntities && selectedEntities.length > 0) || selectedClinics.length > 0 || selectedPayers.length > 0 || selectedStages.length > 0) && (
              <button
                type="button"
                onClick={handleClearAllMultiFilters}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer inline-flex items-center space-x-1"
              >
                <X className="w-3 h-3" />
                <span>Clear All Multi-Filters</span>
              </button>
            )}
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-2 ${hasMultipleLinkedEntities ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
            <MultiSelectDropdown
              label="Discipline"
              options={[
                { value: 'BCBA', label: 'BCBA' },
                { value: 'BT', label: 'BT' },
                { value: 'RBT', label: 'RBT' },
                { value: 'PS', label: 'PS' },
                { value: 'SLP', label: 'SLP' },
                { value: 'OT', label: 'OT' },
              ]}
              selectedValues={selectedDisciplines}
              onChange={setSelectedDisciplines}
              placeholder="All Disciplines"
            />

            {hasMultipleLinkedEntities && (
              <MultiSelectDropdown
                label="Legal Entity"
                options={entityFilterOptions}
                selectedValues={selectedEntities}
                onChange={setSelectedEntities}
                placeholder="All Entities"
              />
            )}

            <MultiSelectDropdown
              label="Clinic Location"
              options={locations.map((l) => ({
                value: l.name,
                label: l.name,
              }))}
              selectedValues={selectedClinics}
              onChange={setSelectedClinics}
              placeholder="All Clinics"
            />

            <MultiSelectDropdown
              label="Insurance Payer"
              options={payerFilterOptions}
              selectedValues={selectedPayers}
              onChange={setSelectedPayers}
              placeholder="All Insurance Payers"
            />

            <MultiSelectDropdown
              label="Status / Stage"
              options={stageFilterOptions}
              selectedValues={selectedStages}
              onChange={setSelectedStages}
              placeholder="All Stages"
            />
          </div>
        </div>

        {/* Filter Feedback Status & Unapplied Notice */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-slate-500 border-t border-slate-50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700">Applied Filter:</span>
            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2B4C9D] font-mono font-bold">
              {appliedPeriod}
            </span>
            <span className="text-slate-400">&bull;</span>
            <span>
              Field: <strong className="text-slate-700">{appliedDateField === 'all' ? 'All Records' : appliedDateField}</strong> ({appliedStartDate} through {appliedEndDate})
            </span>
            <span className="text-slate-400">&bull;</span>
            <span className="font-semibold text-slate-700">
              Matching Records: <strong className="text-[#2B4C9D] font-bold">{displayedTableRows.length}</strong> of {baseActiveRows.length}
            </span>
            {missingDateCount > 0 && appliedDateField !== 'all' && (
              <span className="text-amber-600 font-medium">
                ({missingDateCount} records without {appliedDateField} excluded from range)
              </span>
            )}
          </div>

          {hasUnappliedFilters && (
            <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200 animate-fadeIn">
              Filter settings changed. Click &quot;Apply&quot; to update date window.
            </span>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. EXECUTIVE REPORT VIEW (Grouped Per Entity -> Insurance -> Clinicians)  */}
      {/* ========================================================================= */}
      <div className="space-y-6">
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          {/* Branded Header with Logo & Metadata Box */}
          <div className="border-b-2 border-slate-900 pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="p-2 bg-slate-50 border border-slate-100 rounded-xl shrink-0">
                <ProficioLogo variant="brand" size="md" />
              </div>
              <div>
                <div className="text-[11px] uppercase font-extrabold text-[#2B4C9D] tracking-wider">
                  Proficio Therapy Services &bull; Proficio Speech Therapy Group
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 tracking-tight">
                  Executive {activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'} Credentialing Report
                </h1>
                <p className="text-xs text-slate-500">
                  Grouped by Legal Entity &rarr; Insurance Payer &rarr; Clinicians Under Credentialing
                </p>
              </div>
            </div>

            {/* Metadata Box */}
            <div className="text-left md:text-right text-xs text-slate-700 bg-slate-50 md:bg-transparent p-3 md:p-0 rounded-xl border md:border-none border-slate-200 space-y-1">
              <div>
                <strong>Report Date:</strong> {activeSnapshot ? formatDateMMDDYYYY(activeSnapshot.reportDate, todayStr) : todayStr}
              </div>
              <div>
                <strong>Reporting Cycle:</strong> {appliedPeriod}
              </div>
              <div>
                <strong>Entities Shown:</strong> {groupedReportByEntity.length} &bull; <strong>Rows:</strong> {displayedTableRows.length}
              </div>
              <div className="pt-1">
                {activeSnapshot ? (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    <History className="w-3 h-3" />
                    <span>
                      Historical Snapshot v{activeSnapshot.version} {activeSnapshot.isCorrection ? '(Audited Revision)' : ''} &bull; Saved {formatDateMMDDYYYY(activeSnapshot.createdAt)}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>
                      {activeDataset?.source === 'docx'
                        ? `Published DOCX (${activeDataset.fileName || 'Report.docx'})`
                        : 'Published System Roster'}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Report Calculations Summary Strip (updates from active tab & Entity/Insurance filters) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="text-[10px] uppercase font-bold text-slate-500">Total Files</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">{computedKpis.totalRecords}</div>
            </div>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="text-[10px] uppercase font-bold text-slate-500">Active Intakes</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">{computedKpis.activeIntakes}</div>
            </div>
            <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200">
              <div className="text-[10px] uppercase font-bold text-indigo-700">App Prep</div>
              <div className="text-lg font-black text-[#2B4C9D] mt-0.5">{computedKpis.appPrep}</div>
            </div>
            <div className="bg-blue-50 p-3 rounded-xl border border-blue-200">
              <div className="text-[10px] uppercase font-bold text-blue-700">Submitted</div>
              <div className="text-lg font-black text-blue-900 mt-0.5">{computedKpis.submittedToPayers}</div>
            </div>
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
              <div className="text-[10px] uppercase font-bold text-amber-700">Follow-ups Due</div>
              <div className="text-lg font-black text-amber-900 mt-0.5">{computedKpis.followUpsDue}</div>
            </div>
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
              <div className="text-[10px] uppercase font-bold text-emerald-700">Approved / Active</div>
              <div className="text-lg font-black text-emerald-900 mt-0.5">{computedKpis.approvedActive}</div>
            </div>
            <div className="bg-rose-50 p-3 rounded-xl border border-rose-200">
              <div className="text-[10px] uppercase font-bold text-rose-700">Overdue / Avg Days</div>
              <div className="text-lg font-black text-rose-900 mt-0.5">
                {computedKpis.overdueDelayed} <span className="text-xs font-semibold text-slate-500">/ {computedKpis.averageCycleDays}d</span>
              </div>
            </div>
          </div>

          {/* ======================================================================= */}
          {/* GROUPED BY LEGAL ENTITY -> INSURANCE FIRST -> CLINICIANS & NOTES        */}
          {/* ======================================================================= */}
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  Credentialing Report by Entity &rarr; Insurance Payer &rarr; Clinician Roster
                </h2>
                <p className="text-[11px] text-slate-400">
                  Showing {displayedTableRows.length} enrollment(s) across {groupedReportByEntity.length} legal entit{groupedReportByEntity.length === 1 ? 'y' : 'ies'}
                </p>
              </div>

              {/* Search & Stage quick filter */}
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <input
                  type="text"
                  placeholder="Search clinician, NPI, insurance, notes..."
                  value={tableSearchQuery}
                  onChange={(e) => setTableSearchQuery(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 w-56 sm:w-64"
                />

                <div className="flex items-center space-x-1">
                  {['ALL', 'SUBMITTED', 'APPROVED', 'OVERDUE', 'FOLLOW_UP'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFilterStage(st)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                        filterStage === st
                          ? 'bg-[#2B4C9D] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st === 'FOLLOW_UP' ? 'FOLLOW-UP' : st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {groupedReportByEntity.length === 0 ? (
              <div className="py-12 text-center border border-slate-200 rounded-2xl bg-slate-50/50 text-slate-500 text-xs space-y-2">
                <p className="font-bold text-slate-700">No enrollments match your selected Entity, Insurance, or Date filters.</p>
                {(selectedEntities.length > 0 || selectedPayers.length > 0 || selectedDisciplines.length > 0 || selectedStages.length > 0 || tableSearchQuery.trim() || filterStage !== 'ALL') && (
                  <button
                    type="button"
                    onClick={handleClearAllMultiFilters}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-[#2B4C9D] hover:bg-slate-50 cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {groupedReportByEntity.map((entityGroup) => (
                  <div
                    key={entityGroup.entityName}
                    className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white"
                  >
                    {/* Entity Header */}
                    <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4 text-blue-300" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black tracking-tight text-white">
                            {entityGroup.entityName}
                          </h3>
                          <p className="text-[11px] text-slate-300">
                            {entityGroup.payers.length} Insurance Payer{entityGroup.payers.length === 1 ? '' : 's'} &bull;{' '}
                            {entityGroup.totalClinicians} Clinician Credentialing File{entityGroup.totalClinicians === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                          Approved: {entityGroup.approvedCount}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 border border-blue-400/30">
                          Submitted / Review: {entityGroup.submittedCount}
                        </span>
                        {entityGroup.overdueCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/30">
                            Overdue: {entityGroup.overdueCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Insurance Payers under this Entity */}
                    <div className="divide-y divide-slate-200">
                      {entityGroup.payers.map((payerGroup) => (
                        <div key={`${entityGroup.entityName}-${payerGroup.payerName}`}>
                          {/* Insurance Banner First */}
                          <div className="bg-blue-50/70 px-5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center space-x-2">
                              <ShieldCheck className="w-4 h-4 text-[#2B4C9D] shrink-0" />
                              <span className="text-xs font-extrabold text-slate-900">
                                {payerGroup.payerName}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[#2B4C9D] text-[10px] font-bold">
                                {payerGroup.rows.length} Clinician{payerGroup.rows.length === 1 ? '' : 's'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                              {payerGroup.approvedCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  Approved: {payerGroup.approvedCount}
                                </span>
                              )}
                              {payerGroup.submittedCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                                  Submitted: {payerGroup.submittedCount}
                                </span>
                              )}
                              {payerGroup.overdueCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                                  Overdue: {payerGroup.overdueCount}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Clinicians under credentialing for this Insurance */}
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead className="bg-slate-50 text-slate-600 font-bold text-[10px] uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                  <th className="py-2 px-4 whitespace-nowrap">Clinician Name &amp; NPI</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Discipline</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Stage</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Submitted</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Approved</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Effective</th>
                                  <th className="py-2 px-3 whitespace-nowrap">Next Follow-Up</th>
                                  <th className="py-2 px-3 whitespace-nowrap text-right">Days</th>
                                  <th className="py-2 px-4 min-w-[220px]">Notes / Comments</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 bg-white">
                                {payerGroup.rows.map((row) => {
                                  const isApproved = ['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(row.stage);
                                  const isOverdue = row.stage === 'Overdue';
                                  const badgeClass = isApproved
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : isOverdue
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-blue-50 text-blue-800 border-blue-200';

                                  return (
                                    <tr key={row.recordId} className="hover:bg-slate-50/80 transition-colors align-top">
                                      <td className="py-2.5 px-4 whitespace-nowrap">
                                        <div className="font-bold text-slate-900">{row.clinicianName}</div>
                                        <div className="font-mono text-[10px] text-slate-500">NPI: {row.npi}</div>
                                      </td>
                                      <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                                        {row.discipline}
                                      </td>
                                      <td className="py-2.5 px-3 whitespace-nowrap">
                                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${badgeClass}`}>
                                          {row.stage}
                                        </span>
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                        {row.submitted}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                        {row.approved}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 font-semibold whitespace-nowrap">
                                        {row.effective}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                        {row.nextFollowUp}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-right font-bold text-slate-800 whitespace-nowrap">
                                        {row.days}d
                                      </td>
                                      <td className="py-2.5 px-4 text-[11px] text-slate-600 leading-relaxed max-w-sm">
                                        {row.notes ? (
                                          <div className="flex items-start space-x-1.5">
                                            <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                            <span>{row.notes}</span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-400">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )}

      {/* ========================================================================= */}
      {/* MANDATORY USER CONFIRMATION MODAL FOR DESTRUCTIVE / MUTATING GOOGLE SHEETS OPS */}
      {/* ========================================================================= */}
      {showSyncConfirmModal && pendingSyncTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#2B4C9D] to-[#1a3266] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Confirm Google Sheets Synchronization</h3>
                  <p className="text-[11px] text-blue-200">
                    {pendingSyncTarget === 'weekly' ? 'Weekly Status Workbook' : 'Monthly Review Workbook'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSyncConfirmModal(false)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start space-x-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Overwriting Spreadsheet Content</p>
                  <p className="leading-relaxed text-amber-800">
                    This operation will push live database records directly into your Google Sheet via the Google Sheets REST API. Outdated sample rows in the target subsheets will be replaced.
                  </p>
                </div>
              </div>

              {/* Scope Breakdown */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Target Spreadsheet &amp; Updates Summary
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Spreadsheet:</span>
                    <a
                      href={(pendingSyncTarget === 'weekly' ? weeklySheet : monthlySheet).spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#2B4C9D] hover:underline flex items-center space-x-1"
                    >
                      <span>{(pendingSyncTarget === 'weekly' ? weeklySheet : monthlySheet).sheetTitle}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Google Account:</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {googleUser?.email || 'Authorized Google Account'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Live Records:</span>
                    <span className="font-bold text-emerald-600">{records.length} records (19 columns)</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200/60">
                    <span className="text-slate-500 font-medium">Active Month Subsheets:</span>
                    <span className="font-bold text-blue-600">
                      {activeFollowUpMonths.length} subsheets ({activeFollowUpMonths.map(m => m.label).join(', ')})
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500 font-medium">Standard Subsheets:</span>
                    <span className="text-slate-700 font-medium">About, Dashboard, No Follow-Up, Sync_Log</span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 italic">
                Tip: After clicking confirm, you can verify the synchronized changes by opening the spreadsheet in Google Sheets.
              </p>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowSyncConfirmModal(false)}
                disabled={isExecutingConfirmedSync}
                className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteConfirmedSync}
                disabled={isExecutingConfirmedSync}
                className="px-5 py-2 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 rounded-xl shadow-md transition-all cursor-pointer flex items-center space-x-2 disabled:opacity-50"
              >
                {isExecutingConfirmedSync ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Writing to Google Sheets...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Confirm &amp; Push to Google Sheet</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Apps Script Webhook Setup Modal (Direct Automated 1-Click Sync) */}
      {showWebhookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-[#0f2b5c] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Terminal className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Google Apps Script Webhook Setup &bull; Automated 1-Click Sync
                  </h3>
                  <p className="text-xs text-slate-500">
                    Direct automated sync replaces manual copy-paste &amp; builds subsheets for each active month
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWebhookModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Sheets Status Banner */}
            <div className="p-3.5 bg-gradient-to-r from-slate-900 via-[#0f2b5c] to-slate-900 text-white rounded-xl text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-white flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Your Attached Google Sheets</span>
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/30 text-emerald-300">
                  Direct Integration
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="bg-white/10 p-2 rounded-lg truncate">
                  <div className="text-emerald-300 font-bold">Weekly Workbook:</div>
                  <a href={weeklySheet.spreadsheetUrl || '#'} target="_blank" rel="noopener noreferrer" className="text-white hover:underline truncate block font-mono">
                    {weeklySheet.spreadsheetUrl || 'Attached'} ↗
                  </a>
                </div>
                <div className="bg-white/10 p-2 rounded-lg truncate">
                  <div className="text-blue-300 font-bold">Monthly Workbook:</div>
                  <a href={monthlySheet.spreadsheetUrl || '#'} target="_blank" rel="noopener noreferrer" className="text-white hover:underline truncate block font-mono">
                    {monthlySheet.spreadsheetUrl || 'Attached'} ↗
                  </a>
                </div>
              </div>
            </div>

            {/* OPTION A: DIRECT GOOGLE WORKSPACE API SYNC (ZERO SCRIPTS) */}
            <div className="p-4 bg-emerald-50/90 rounded-xl border border-emerald-300 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                    A
                  </span>
                  <div>
                    <h4 className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                      Option 1: Direct Google Workspace API Sync (Zero Scripts Needed)
                    </h4>
                    <p className="text-[11px] text-emerald-800">
                      Uses official Google Sheets REST API to directly write About, Dashboard, 19-col Master, and active month subsheets into your spreadsheet.
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white shrink-0">
                  Recommended
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {googleToken ? (
                  <>
                    <span className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center space-x-1.5">
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Authorized: {googleUser?.email || 'Google Account Active'}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleDirectGoogleSignInAndSync('weekly')}
                      disabled={isSyncingWeekly}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs inline-flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingWeekly ? 'animate-spin' : ''}`} />
                      <span>{isSyncingWeekly ? 'Syncing...' : 'Direct Sync Weekly Sheet'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDirectGoogleSignInAndSync('monthly')}
                      disabled={isSyncingMonthly}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs inline-flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMonthly ? 'animate-spin' : ''}`} />
                      <span>{isSyncingMonthly ? 'Syncing...' : 'Direct Sync Monthly Sheet'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDirectGoogleSignInAndSync('weekly')}
                    disabled={isConnectingGoogle || isSyncingWeekly}
                    className="px-4 py-2.5 bg-[#0f2b5c] hover:bg-slate-800 text-white font-black rounded-xl text-xs inline-flex items-center space-x-2 cursor-pointer shadow-md disabled:opacity-50 transition-all"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>{isConnectingGoogle ? 'Connecting Google...' : 'Sign in with Google & Direct Sync (1-Click)'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* OPTION B: GOOGLE APPS SCRIPT WEBHOOK */}
            <div className="space-y-3 pt-1 border-t border-slate-200">
              <div className="flex items-center space-x-2">
                <span className="w-6 h-6 rounded-lg bg-slate-700 text-white font-black text-xs flex items-center justify-center shrink-0">
                  B
                </span>
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
                    Option 2: Google Apps Script Webhook (No Account Login Needed)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Deploy this webhook once on your spreadsheet to enable continuous background sync.
                  </p>
                </div>
              </div>

              {/* Step 1 */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-full bg-[#0f2b5c] text-white font-bold text-[10px] flex items-center justify-center shrink-0">1</span>
                    <strong className="text-slate-900">Open your Google Sheet</strong>
                  </div>
                  <p className="text-slate-500 pl-7 text-[11px]">
                    In your spreadsheet menu, click <strong>Extensions &gt; Apps Script</strong>.
                  </p>
                </div>
                <div className="flex items-center space-x-2 shrink-0 pl-7 sm:pl-0">
                  <a
                    href={weeklySheet.spreadsheetUrl || 'https://docs.google.com/spreadsheets/d/1tQu_HAFaUi8uePJIvkuBJ70Xw6e4AZecoFMBSHZ8eXw/edit?usp=sharing'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] inline-flex items-center space-x-1 shadow-2xs"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Weekly</span>
                  </a>
                  <a
                    href={monthlySheet.spreadsheetUrl || 'https://docs.google.com/spreadsheets/d/1gN_yYaNDtxps8_VEYvn0O83SmolKIsgiT_W3cVhIIT8/edit?usp=sharing'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-[11px] inline-flex items-center space-x-1 shadow-2xs"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Monthly</span>
                  </a>
                </div>
              </div>

              {/* Step 2 */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-full bg-[#0f2b5c] text-white font-bold text-[10px] flex items-center justify-center shrink-0">2</span>
                    <strong className="text-slate-900">Paste the Automation Script</strong>
                  </div>
                  <p className="text-slate-500 pl-7 text-[11px]">
                    Delete any starter code in <code>Code.gs</code>, paste this complete script, and click <strong>Save (Ctrl+S)</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAppsScriptCode}
                  className="px-3.5 py-1.5 bg-[#0f2b5c] hover:bg-slate-800 text-white rounded-xl font-bold text-xs inline-flex items-center space-x-1.5 shadow-2xs shrink-0 cursor-pointer self-start sm:self-auto ml-7 sm:ml-0"
                >
                  {copiedScript ? <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'Copied Code.gs!' : 'Copy Code.gs Script'}</span>
                </button>
              </div>

              {/* Step 3 */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                <div className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-full bg-[#0f2b5c] text-white font-bold text-[10px] flex items-center justify-center shrink-0">3</span>
                  <strong className="text-slate-900">Deploy as Web App</strong>
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1 pl-7 list-disc list-inside">
                  <li>Click <strong>Deploy &gt; New deployment</strong> in the top right.</li>
                  <li>Click the gear icon next to &quot;Select type&quot; and choose <strong>Web app</strong>.</li>
                  <li>Set <strong>Execute as:</strong> <code className="text-slate-800 bg-white px-1 py-0.5 rounded border border-slate-200">Me (your account)</code></li>
                  <li>Set <strong>Who has access:</strong> <code className="text-slate-800 bg-white px-1 py-0.5 rounded border border-slate-200">Anyone</code></li>
                  <li>Click <strong>Deploy</strong>, grant permissions, and copy the <strong>Web app URL</strong> (ends in <code>/exec</code>).</li>
                </ul>
              </div>

              {/* Step 4: Paste Webhook URLs */}
              <div className="p-4 bg-sky-50/70 rounded-xl border border-sky-200 space-y-3 text-xs">
                <div className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-full bg-sky-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">4</span>
                  <strong className="text-sky-950">Paste Your Deployed Webhook URL(s)</strong>
                </div>

                <div className="space-y-2 pl-7">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Weekly Sheet Webhook URL:
                    </label>
                    <input
                      type="text"
                      value={webhookWeeklyInput}
                      onChange={(e) => setWebhookWeeklyInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Monthly Sheet Webhook URL (Optional, or same as weekly):
                    </label>
                    <input
                      type="text"
                      value={webhookMonthlyInput}
                      onChange={(e) => setWebhookMonthlyInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSaveAndTestWebhook('weekly')}
                      disabled={isTestingWebhook || !webhookWeeklyInput.trim()}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                    >
                      {isTestingWebhook ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>Test &amp; Save Weekly Webhook</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveAndTestWebhook('monthly')}
                      disabled={isTestingWebhook || !webhookMonthlyInput.trim()}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-xs inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                    >
                      {isTestingWebhook ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>Test &amp; Save Monthly Webhook</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveAndTestWebhook('both')}
                      disabled={isTestingWebhook || !webhookWeeklyInput.trim()}
                      className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-bold text-xs inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50 shadow-2xs"
                      title="Use the weekly webhook URL for both workbooks"
                    >
                      <span>Use Single Webhook for Both</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Status Message Alert */}
            {webhookStatusMessage && (
              <div className={`p-3 rounded-xl border text-xs flex items-center space-x-2 ${
                webhookStatusMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : webhookStatusMessage.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-blue-50 border-blue-300 text-blue-900'
              }`}>
                {webhookStatusMessage.type === 'success' && <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" />}
                {webhookStatusMessage.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                {webhookStatusMessage.type === 'info' && <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />}
                <span className="font-medium">{webhookStatusMessage.text}</span>
              </div>
            )}

            {/* Modal Bottom Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center space-x-2 text-xs text-slate-500">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Creates: About &bull; Dashboard &bull; 19-Col Master &bull; Active Month Subsheets</span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowWebhookModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleSyncWeeklySheet();
                    setShowWebhookModal(false);
                  }}
                  disabled={isSyncingWeekly}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs inline-flex items-center space-x-1.5 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingWeekly ? 'animate-spin' : ''}`} />
                  <span>Run 1-Click Auto-Sync Now</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link / Create Google Sheet Modal */}
      {showLinkSheetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Connect Master Credentialing Workbook</h3>
                  <p className="text-xs text-slate-500">1-Click Setup &bull; 0 API Credits &bull; 0 Popups Blocked</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLinkSheetModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Instant System Auto-Attach Option (Recommended) */}
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-xl border border-emerald-300 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center space-x-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                  <h4 className="text-xs font-black text-emerald-950">Option A: Auto-Attach Master Sheet (System Generated)</h4>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-600 text-white">Recommended</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-snug">
                  The system automatically makes the master workbook with 5 subsheets &amp; logo formula and attaches it directly. 0 popups, 0 credentials needed.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInstantInitializeMasterWorkbook}
                disabled={isSyncing}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs shadow-md inline-flex items-center space-x-1 shrink-0 cursor-pointer disabled:opacity-50"
              >
                {isSyncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Auto-Attach Now</span>
              </button>
            </div>

            <div className="relative flex py-1 items-center">
              <div className="grow border-t border-slate-200"></div>
              <span className="shrink mx-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">or connect google drive sheet</span>
              <div className="grow border-t border-slate-200"></div>
            </div>

            {/* 3-Step Guided Connector */}
            <div className="space-y-3">
              {/* Step 1 */}
              <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">1</span>
                    <h4 className="text-xs font-bold text-emerald-950">Create Live Google Sheet</h4>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-snug pl-6.5">
                    Opens Google's instant sheet creator in a new tab (0 credits, 0 popup blocks).
                  </p>
                </div>
                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-xs inline-flex items-center space-x-1 shrink-0"
                >
                  <span>sheets.new ↗</span>
                </a>
              </div>

              {/* Step 2 */}
              <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-1.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">2</span>
                    <h4 className="text-xs font-bold text-blue-950">Copy All Formatted Data</h4>
                  </div>
                  <p className="text-[11px] text-blue-800 leading-snug pl-6.5">
                    Copies logo formula, branded navy header, and {records.length} records. In your sheet, click cell A1 &amp; press <strong>Ctrl+V</strong>!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyFormattedSheetData}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-xs shadow-xs inline-flex items-center space-x-1 shrink-0 cursor-pointer"
                >
                  {copiedData ? <CheckCheck className="w-3.5 h-3.5 text-emerald-200" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedData ? 'Copied!' : 'Copy Data'}</span>
                </button>
              </div>

              {/* Step 3 */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center space-x-1.5">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-white font-bold text-[10px] flex items-center justify-center shrink-0">3</span>
                  <label className="text-xs font-bold text-slate-800">
                    Paste your Google Sheet URL:
                  </label>
                </div>
                <input
                  type="text"
                  value={customSheetInput}
                  onChange={(e) => setCustomSheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500 transition-all"
                />
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Copy the full URL from your browser address bar when viewing your sheet and paste it above.
                </p>
              </div>
            </div>

            {/* Workbook Specifications Callout */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center justify-between">
                <span>Workbook Features Verified:</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                  Logo &amp; Live Two-Way Sync
                </span>
              </div>
              <ul className="text-[11px] text-slate-600 space-y-0.5 list-disc list-inside">
                <li><strong>Company Logo:</strong> Evaluates formula <code>=IMAGE(&quot;...&quot;)</code> in row 1 top bar.</li>
                <li><strong>Colourful Styling:</strong> Stage status badges and KPI summary boxes match reports tab.</li>
                <li><strong>Data Integrity:</strong> Live records in application match spreadsheet rows bidirectionally.</li>
              </ul>
            </div>

            {isRealSpreadsheetLinked && (
              <div className="p-3 bg-emerald-50/80 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <span className="font-bold">Currently Linked:</span>
                <p className="font-mono text-[11px] truncate text-emerald-800">{sheetsConfig.spreadsheetUrl}</p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <a
                href="/api/reports/download-workbook"
                download="PTS_Credentialing_Master_Workbook_2026.xlsx"
                className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 font-semibold inline-flex items-center space-x-1"
                title="Download pre-formatted .xlsx file"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .xlsx instead</span>
              </a>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowLinkSheetModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLinkCustomSheet}
                  disabled={!customSheetInput.trim() || isSyncing}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50 inline-flex items-center space-x-1.5"
                >
                  {isSyncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>Link Workbook &amp; Sync</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Google Sheets Two-Way Sync Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2B4C9D] flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {showConfirmModal === 'export' ? 'Confirm Sync to Google Sheets' : 'Confirm Pull from Google Sheets'}
                </h3>
                <p className="text-xs text-slate-500">Continuous two-way workbook synchronization</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {showConfirmModal === 'export'
                ? `This operation will synchronize all ${records.length} live credentialing records to the "Live_Records" sheet in your Google Sheets master workbook. Existing spreadsheet rows will be refreshed.`
                : `This operation will read all rows from "Live_Records" in your Google Sheets workbook, compare them against application records, and import any edits made directly in the spreadsheet.`}
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={showConfirmModal === 'export' ? handleSyncToSheets : handlePullFromSheets}
                className="px-4 py-2 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                {showConfirmModal === 'export' ? 'Proceed with Export' : 'Proceed with Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Report Snapshot Modal */}
      {showSaveSnapshotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Save className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Save Period Report Snapshot</h3>
                <p className="text-xs text-slate-500">Immutable historical record preservation</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1 text-xs">
              <div><strong>Reporting Period:</strong> {appliedPeriod}</div>
              <div><strong>Report Date:</strong> {todayStr}</div>
              <div><strong>Evaluation Field:</strong> {appliedDateField} ({appliedStartDate} through {appliedEndDate})</div>
              <div><strong>Records Frozen:</strong> {displayedTableRows.length} enrollment rows</div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Optional Snapshot / Executive Audit Note:
              </label>
              <textarea
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
                placeholder="e.g. End of Week 41 Executive Board distribution freeze"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 resize-none h-20"
              />
            </div>

            <p className="text-[11px] text-slate-500">
              This will create a permanent, versioned snapshot in the database and archive an immutable period sheet in your Google Sheets workbook. It will not send external emails.
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveSnapshotModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveReportSnapshot}
                disabled={isSavingSnapshot}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isSavingSnapshot ? 'Archiving Snapshot...' : 'Save Immutable Snapshot'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Historical Correction Revision Modal */}
      {showCorrectionModal && activeSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Save Audited Historical Revision</h3>
                <p className="text-xs text-slate-500">
                  Revising snapshot &bull; Creating Version {activeSnapshot.version + 1}
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-1 text-xs text-amber-900">
              <div><strong>Target Snapshot:</strong> {activeSnapshot.reportingPeriod} (Current v{activeSnapshot.version})</div>
              <div><strong>Original Creation:</strong> {formatDateTimeMMDDYYYY(activeSnapshot.createdAt)} by {activeSnapshot.createdBy}</div>
              <p className="text-[11px] text-amber-800 pt-1">
                The original snapshot version will be preserved in the audit log. The revision will be saved as Version {activeSnapshot.version + 1}.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Audit Reason for Correction (Required):
              </label>
              <textarea
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g. Corrected retroactive effective date for BCBA Clinician per insurance carrier notice"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 resize-none h-20"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCorrectionModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCorrection}
                disabled={isSavingSnapshot}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isSavingSnapshot ? 'Recording Revision...' : `Commit Revision v${activeSnapshot.version + 1}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOCX Status Report Review & Confirmation Modal */}
      {showDocxConfirmModal && docxParseResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Review Extracted DOCX Report &bull; {docxParseResult.fileName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Deterministic parser extracted {docxParseResult.records.length} records without external AI APIs
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDocxConfirmModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Extraction Stats Banner */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-[10px] uppercase font-bold text-slate-400">Total Items</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{docxParseResult.stats.totalItems}</div>
              </div>
              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200">
                <div className="text-[10px] uppercase font-bold text-emerald-700">Effective Dates</div>
                <div className="text-base font-black text-emerald-800 mt-0.5">{docxParseResult.stats.effectiveDatesFound}</div>
              </div>
              <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200">
                <div className="text-[10px] uppercase font-bold text-blue-700">Statuses Mapped</div>
                <div className="text-base font-black text-blue-800 mt-0.5">{docxParseResult.stats.statusesDetected}</div>
              </div>
              <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-200">
                <div className="text-[10px] uppercase font-bold text-indigo-700">Comments Found</div>
                <div className="text-base font-black text-indigo-800 mt-0.5">{docxParseResult.stats.commentsCount}</div>
              </div>
            </div>

            {/* Review & Manual Correction Header */}
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-bold text-slate-700 flex items-center space-x-1.5">
                <Edit3 className="w-3.5 h-3.5 text-[#2B4C9D]" />
                <span>Manual Correction Mode: Edit any field below before saving to Supabase</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditableDocxRecords((prev) => [
                    ...prev,
                    {
                      clinicianName: 'New Clinician',
                      payerName: payers[0]?.name || 'Payer',
                      standardizedStage: 'Application Submitted',
                      effectiveDate: '',
                      recredentialingDate: '',
                      comments: [],
                      commentType: 'General',
                      extractedStatus: 'Manual',
                      sourceText: 'Manually added in review modal',
                      confidence: 1,
                    },
                  ]);
                }}
                className="text-[#2B4C9D] hover:underline font-bold text-xs flex items-center space-x-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Extra Record</span>
              </button>
            </div>

            {/* Extracted Records Table with Inline Manual Corrections */}
            <div className="overflow-auto border border-slate-200 rounded-xl max-h-80 shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-white font-bold text-[11px] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[140px]">Entity</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Insurance Payer</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Clinician Name</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Standardized Stage</th>
                    <th className="py-2.5 px-3 min-w-[125px]">Submitted</th>
                    <th className="py-2.5 px-3 min-w-[125px]">Effective</th>
                    <th className="py-2.5 px-3 min-w-[125px]">Next Follow-Up</th>
                    <th className="py-2.5 px-3 min-w-[160px]">Notes / Comments</th>
                    <th className="py-2.5 px-2 text-center w-10">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {editableDocxRecords.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400 text-xs">
                        No structured table rows or updates detected in this document.
                      </td>
                    </tr>
                  ) : (
                    editableDocxRecords.map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.entityName || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], entityName: val };
                                return next;
                              });
                            }}
                            placeholder="Legal Entity"
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-slate-800 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.payerName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], payerName: val };
                                return next;
                              });
                            }}
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-slate-800 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.clinicianName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], clinicianName: val };
                                return next;
                              });
                            }}
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded font-bold text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={r.standardizedStage}
                            onChange={(e) => {
                              const val = e.target.value as any;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], standardizedStage: val };
                                return next;
                              });
                            }}
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold text-blue-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          >
                            <option value="Approved">Approved</option>
                            <option value="Linked">Linked</option>
                            <option value="Effective">Effective</option>
                            <option value="Linking Pending">Linking Pending</option>
                            <option value="Application Submitted">Application Submitted</option>
                            <option value="Payer Review">Payer Review</option>
                            <option value="Resubmitted">Resubmitted</option>
                            <option value="Additional Documents Requested">Additional Documents Requested</option>
                            <option value="Correction Required">Correction Required</option>
                            <option value="CAQH Pending">CAQH Pending</option>
                            <option value="PAVE Pending">PAVE Pending</option>
                            <option value="Application Preparation">Application Preparation</option>
                            <option value="Documents Pending">Documents Pending</option>
                            <option value="Documents Complete">Documents Complete</option>
                            <option value="Intake">Intake</option>
                            <option value="Recredentialing Due">Recredentialing Due</option>
                            <option value="Overdue">Overdue</option>
                            <option value="Closed / Not Contracted">Closed / Not Contracted</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <DateInputMMDDYYYY
                            value={r.submittedDate || ''}
                            onChange={(val) => {
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], submittedDate: val };
                                return next;
                              });
                            }}
                            className="w-full px-1.5 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <DateInputMMDDYYYY
                            value={r.effectiveDate || ''}
                            onChange={(val) => {
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], effectiveDate: val };
                                return next;
                              });
                            }}
                            className="w-full px-1.5 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <DateInputMMDDYYYY
                            value={r.nextFollowUpDate || r.recredentialingDate || ''}
                            onChange={(val) => {
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], nextFollowUpDate: val, recredentialingDate: val };
                                return next;
                              });
                            }}
                            className="w-full px-1.5 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={r.comments.join('; ')}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], comments: val ? [val] : [] };
                                return next;
                              });
                            }}
                            placeholder="Add audit comment..."
                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600 focus:bg-white focus:outline-none focus:ring-1 focus:ring-sky-500"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setEditableDocxRecords((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                            title="Remove row"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Publishing to <strong>{activeTab === 'weekly' ? 'Weekly Status' : 'Monthly Review'}</strong> for all users with Reports access.
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowDocxConfirmModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDocxImport}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs inline-flex items-center space-x-1.5 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Publish {activeTab === 'weekly' ? 'Weekly' : 'Monthly'} Report</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

// Inline Plus icon helper
function PlusIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}
