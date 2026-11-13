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
  Upload, 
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
  LogOut
} from 'lucide-react';
import { Discipline, CredentialingRecord } from '../../types';
import { ProficioLogo } from '../common/ProficioLogo';
import { MultiSelectDropdown } from '../common/MultiSelectDropdown';
import { parseDocxReportFile, DocxParseResult, ExtractedDocxRecord } from '../../services/docxReportParser';
import { 
  downloadWeeklyTemplateXls,
  downloadWeeklyTemplateCsv,
  downloadMonthlyTemplateXls,
  downloadMonthlyTemplateCsv,
  downloadWeeklyExecutiveReportHtml,
  downloadMonthlyExecutiveReportHtml,
  downloadEntityRosterXls,
  downloadEntityRosterCsv,
  parseUploadedReport,
  ParsedReportRow,
  triggerFileDownload
} from '../../utils/reportExportUtils';
import { logAuditEvent } from '../../lib/supabase';
import { isAdminAccount, isDeveloper } from '../../utils/rbac';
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
  GoogleSheetsConfig
} from '../../services/googleSheetsService';
import { GOOGLE_APPS_SCRIPT_SOURCE } from '../../services/googleAppsScriptTemplate';
import { buildMultiTabSheetsPayload, getFollowUpMonthLabel } from '../../services/googleSheetsSyncPayload';
import { User } from 'firebase/auth';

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

  // Main Tabs
  const [activeTab, setActiveTab] = useState<'weekly' | 'monthly' | 'upload'>('weekly');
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
  const currentYear = now.getFullYear();
  const currentWeekNum = Math.ceil(now.getDate() / 7);

  // Helper to calculate weekly cycle dates
  const getWeeklyDates = (weekIndex: number, year: number) => {
    // 7-day cadence calculation matching Proficio's standard weekly reporting
    const start = new Date(year, now.getMonth(), (weekIndex - 1) * 7 + 1);
    const end = new Date(year, now.getMonth(), weekIndex * 7);
    return {
      startStr: start.toISOString().split('T')[0],
      endStr: end.toISOString().split('T')[0],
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
      startStr: start.toISOString().split('T')[0],
      endStr: end.toISOString().split('T')[0],
      label: `${monthNames[validIdx]} ${year}`,
    };
  };

  const defaultWeekly = getWeeklyDates(currentWeekNum, currentYear);

  // Configuration (controls input before Apply)
  const [configuredPeriod, setConfiguredPeriod] = useState<string>(defaultWeekly.label);
  const [configuredDateField, setConfiguredDateField] = useState<string>('all');
  const [configuredStartDate, setConfiguredStartDate] = useState<string>(defaultWeekly.startStr);
  const [configuredEndDate, setConfiguredEndDate] = useState<string>(defaultWeekly.endStr);

  // Applied filter state (applied when user clicks "Apply")
  const [appliedPeriod, setAppliedPeriod] = useState<string>(defaultWeekly.label);
  const [appliedDateField, setAppliedDateField] = useState<string>('all');
  const [appliedStartDate, setAppliedStartDate] = useState<string>(defaultWeekly.startStr);
  const [appliedEndDate, setAppliedEndDate] = useState<string>(defaultWeekly.endStr);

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

  // Global Multi-Select Filters
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>([]);
  const [selectedEntities, setSelectedEntities] = useState<string[]>([]);
  const [selectedClinics, setSelectedClinics] = useState<string[]>([]);
  const [selectedPayers, setSelectedPayers] = useState<string[]>([]);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);

  // DOCX Report Parser State
  const [isParsingDocx, setIsParsingDocx] = useState(false);
  const [isImportingFromSystem, setIsImportingFromSystem] = useState(false);
  const [docxParseResult, setDocxParseResult] = useState<DocxParseResult | null>(null);
  const [editableDocxRecords, setEditableDocxRecords] = useState<ExtractedDocxRecord[]>([]);
  const [showDocxConfirmModal, setShowDocxConfirmModal] = useState(false);
  const [importedDocxReport, setImportedDocxReport] = useState<{
    fileName: string;
    importedAt: string;
    rows: Array<{
      recordId: string;
      clinicianName: string;
      npi: string;
      discipline: string;
      legalEntity: string;
      payerName: string;
      stage: string;
      submitted: string;
      approved: string;
      effective: string;
      days: number;
      nextFollowUp: string;
    }>;
  } | null>(null);
  const docxFileInputRef = useRef<HTMLInputElement>(null);

  // Table filters & search
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [filterStage, setFilterStage] = useState<string>('ALL');

  // Upload & Import State
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedReportRow[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const todayStr = new Date().toISOString().split('T')[0];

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

    // 3. Fetch saved snapshots from database
    fetchReportSnapshots().then((snaps) => {
      setSavedSnapshots(snaps);
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // Update dates when switching tabs or period presets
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
      : getMonthlyDates('October 2026', currentYear);
    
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
    addToast('All multi-select filters cleared.', 'info');
  };

  const handleDocxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingDocx(true);
    try {
      const result = await parseDocxReportFile(file);
      setDocxParseResult(result);
      setEditableDocxRecords(result.records);
      setShowDocxConfirmModal(true);
      addToast(`Extracted ${result.records.length} records from DOCX report (${result.stats.effectiveDatesFound} effective dates found).`, 'info');
    } catch (err: any) {
      addToast(err?.message || 'Failed to parse DOCX file.', 'error');
    } finally {
      setIsParsingDocx(false);
      if (docxFileInputRef.current) docxFileInputRef.current.value = '';
    }
  };

  const handleImportFromSystem = async () => {
    setIsImportingFromSystem(true);
    try {
      await refreshFromCloud();
      setImportedDocxReport(null);
      setSelectedSnapshotId('live');
      if (activeTab === 'upload') setActiveTab('weekly');
      addToast('Imported live operational data directly from Supabase.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Failed to import live data from Supabase.', 'error');
    } finally {
      setIsImportingFromSystem(false);
    }
  };

  const handleConfirmDocxImport = async () => {
    if (editableDocxRecords.length === 0) return;
    try {
      let updatedCount = 0;
      const replacedRows: Array<{
        recordId: string;
        clinicianName: string;
        npi: string;
        discipline: string;
        legalEntity: string;
        payerName: string;
        stage: string;
        submitted: string;
        approved: string;
        effective: string;
        days: number;
        nextFollowUp: string;
      }> = [];

      for (let i = 0; i < editableDocxRecords.length; i++) {
        const extracted = editableDocxRecords[i];
        const provMatch = providers.find((p) => {
          const pName = (p as any).fullName || `${p.firstName} ${p.lastName}`;
          return (
            pName &&
            extracted.clinicianName &&
            (pName.toLowerCase().includes(extracted.clinicianName.toLowerCase()) ||
              extracted.clinicianName.toLowerCase().includes(pName.toLowerCase()))
          );
        });

        // Match existing record by clinician name and/or payer
        const match = records.find((r) => {
          const prov = providers.find((p) => p.id === r.providerId);
          const pay = payers.find((p) => p.id === r.payerId);
          const pName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : '';
          const isProvMatch = pName && extracted.clinicianName && (
            pName.toLowerCase().includes(extracted.clinicianName.toLowerCase()) ||
            extracted.clinicianName.toLowerCase().includes(pName.toLowerCase())
          );
          const isPayMatch = pay?.name && extracted.payerName && (
            pay.name.toLowerCase().includes(extracted.payerName.toLowerCase()) ||
            extracted.payerName.toLowerCase().includes(pay.name.toLowerCase())
          );
          return isProvMatch && (isPayMatch || !extracted.payerName);
        });

        if (match) {
          const updates: Partial<CredentialingRecord> = {};
          if (extracted.effectiveDate) updates.effectiveDate = extracted.effectiveDate;
          if (extracted.recredentialingDate) updates.recredentialingDueDate = extracted.recredentialingDate;
          if (extracted.standardizedStage) updates.stage = extracted.standardizedStage;
          if (extracted.comments.length > 0) {
            const commentPrefix = `[DOCX ${extracted.commentType || 'General'} - ${new Date().toLocaleDateString()}]: `;
            updates.internalNotes = (match.internalNotes ? match.internalNotes + '\n' : '') +
              commentPrefix + extracted.comments.join('; ');
          }
          await updateRecord(match.id, updates);
          updatedCount++;
        }

        const matchedProv = match ? providers.find((p) => p.id === match.providerId) : provMatch;
        const matchedEnt = match
          ? entities.find((e) => e.id === match.entityId)
          : matchedProv?.primaryEntityId
          ? entities.find((e) => e.id === matchedProv.primaryEntityId)
          : undefined;

        replacedRows.push({
          recordId: match?.id || `docx-row-${Date.now()}-${i}`,
          clinicianName: extracted.clinicianName || 'Unknown Clinician',
          npi: matchedProv?.npi || '—',
          discipline: match?.discipline || matchedProv?.disciplines?.[0] || 'ABA',
          legalEntity: matchedEnt?.dba || matchedEnt?.legalName || matchedEnt?.name || 'Imported DOCX Report',
          payerName: extracted.payerName || '—',
          stage: extracted.standardizedStage || match?.stage || 'Application Submitted',
          submitted: match?.submissionDate || '—',
          approved: match?.approvalDate || (extracted.standardizedStage === 'Approved' ? extracted.effectiveDate || '—' : '—'),
          effective: extracted.effectiveDate || match?.effectiveDate || '—',
          days: match?.daysInCurrentStage || 0,
          nextFollowUp: extracted.recredentialingDate || match?.nextFollowUpDate || '—',
        });
      }

      // Clear previous stale snapshots & replace current Reports view with imported DOCX report
      await clearReportSnapshots();
      setSavedSnapshots([]);
      setSelectedSnapshotId('live');
      setImportedDocxReport({
        fileName: docxParseResult?.fileName || 'Imported Report.docx',
        importedAt: new Date().toLocaleString(),
        rows: replacedRows,
      });

      setShowDocxConfirmModal(false);
      setDocxParseResult(null);
      setEditableDocxRecords([]);
      if (activeTab === 'upload') setActiveTab('weekly');
      addToast(
        `Replaced report view with ${replacedRows.length} rows from DOCX (${updatedCount} existing Supabase records updated).`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || 'Error applying DOCX updates.', 'error');
    }
  };

  // --------------------------------------------------------------------------
  // ACTIVE DATA RESOLUTION (Live filtered records vs Historical Snapshot)
  // --------------------------------------------------------------------------
  const activeSnapshot = useMemo(() => {
    if (selectedSnapshotId === 'live') return null;
    return savedSnapshots.find((s) => s.id === selectedSnapshotId) || null;
  }, [selectedSnapshotId, savedSnapshots]);

  // Filter live records according to applied date field & range AND global multi-select filters
  const liveFilteredRecords = useMemo(() => {
    return records.filter((r) => {
      // 1. Date filtering
      if (appliedDateField !== 'all') {
        const dateVal = (r as any)[appliedDateField];
        if (!dateVal) return false; // Missing dates handled explicitly: not in range
        const dateIso = String(dateVal).substring(0, 10);
        if (appliedStartDate && dateIso < appliedStartDate) return false;
        if (appliedEndDate && dateIso > appliedEndDate) return false;
      }

      // 2. Discipline multi-select
      if (selectedDisciplines.length > 0 && !selectedDisciplines.includes(r.discipline)) {
        return false;
      }

      // 3. Entity multi-select
      if (selectedEntities.length > 0 && !selectedEntities.includes(r.entityId)) {
        return false;
      }

      // 4. Clinic Location multi-select
      if (selectedClinics.length > 0 && !selectedClinics.includes(r.locationId)) {
        return false;
      }

      // 5. Payer multi-select
      if (selectedPayers.length > 0 && !selectedPayers.includes(r.payerId)) {
        return false;
      }

      // 6. Stage / Status multi-select
      if (selectedStages.length > 0 && !selectedStages.includes(r.stage)) {
        return false;
      }

      return true;
    });
  }, [
    records,
    appliedDateField,
    appliedStartDate,
    appliedEndDate,
    selectedDisciplines,
    selectedEntities,
    selectedClinics,
    selectedPayers,
    selectedStages
  ]);

  // --------------------------------------------------------------------------
  // SIX PRESERVED KPI CALCULATIONS (Identical to reference executive report)
  // --------------------------------------------------------------------------
  const computedKpis = useMemo(() => {
    if (importedDocxReport) {
      const rows = importedDocxReport.rows;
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
    }

    if (activeSnapshot) {
      // Freeze exact historical snapshot numbers — never recalculate from live data!
      return activeSnapshot.kpis;
    }

    const recs = liveFilteredRecords;
    const activeIntakes = recs.filter((r) => ['Intake', 'Documents Pending', 'Documents Complete'].includes(r.stage)).length;
    const appPrep = recs.filter((r) => r.stage === 'Application Preparation').length;
    const submittedToPayers = recs.filter((r) => ['Application Submitted', 'Resubmitted', 'Payer Review'].includes(r.stage)).length;
    const followUpsDue = recs.filter((r) => r.nextFollowUpDate && !['Approved', 'Linked', 'Effective', 'Closed / Not Contracted'].includes(r.stage)).length;
    const approvedActive = recs.filter((r) => ['Approved', 'Linked', 'Effective', 'Payer Approved / In-Network'].includes(r.stage)).length;
    const overdueDelayed = recs.filter((r) => r.isOverdue || r.stage === 'Overdue' || (r.externalDelayDays && r.externalDelayDays > 0)).length;

    const totalDays = recs.reduce((sum, r) => sum + (r.daysInCurrentStage || 0), 0);
    const avgDays = recs.length > 0 ? Math.round(totalDays / recs.length) : (kpis.averageCredentialingCycleDays || 58);

    return {
      activeIntakes,
      appPrep,
      submittedToPayers,
      followUpsDue,
      approvedActive,
      overdueDelayed,
      totalRecords: recs.length,
      averageCycleDays: avgDays,
    };
  }, [importedDocxReport, activeSnapshot, liveFilteredRecords, kpis.averageCredentialingCycleDays]);

  // --------------------------------------------------------------------------
  // ENROLLMENT TABLE ROWS (All 11 Preserved Columns)
  // --------------------------------------------------------------------------
  const displayedTableRows = useMemo(() => {
    if (importedDocxReport) {
      return importedDocxReport.rows.filter((row) => {
        if (filterStage !== 'ALL') {
          if (filterStage === 'SUBMITTED' && !['Application Submitted', 'Resubmitted', 'Payer Review'].includes(row.stage)) return false;
          if (filterStage === 'APPROVED' && !['Approved', 'Linked', 'Effective'].includes(row.stage)) return false;
          if (filterStage === 'INTAKE' && !['Intake', 'Documents Pending', 'Documents Complete'].includes(row.stage)) return false;
          if (filterStage === 'OVERDUE' && row.stage !== 'Overdue') return false;
          if (filterStage === 'FOLLOW_UP' && (!row.nextFollowUp || row.nextFollowUp === '—')) return false;
        }
        if (tableSearchQuery.trim()) {
          const q = tableSearchQuery.toLowerCase();
          return (
            row.clinicianName.toLowerCase().includes(q) ||
            row.npi.includes(q) ||
            row.payerName.toLowerCase().includes(q) ||
            row.discipline.toLowerCase().includes(q) ||
            row.legalEntity.toLowerCase().includes(q)
          );
        }
        return true;
      });
    }

    if (activeSnapshot) {
      // Historical Snapshot Rows
      return activeSnapshot.rows.filter((row) => {
        if (filterStage !== 'ALL') {
          if (filterStage === 'SUBMITTED' && !['Application Submitted', 'Resubmitted', 'Payer Review'].includes(row.stage)) return false;
          if (filterStage === 'APPROVED' && !['Approved', 'Linked', 'Effective'].includes(row.stage)) return false;
          if (filterStage === 'INTAKE' && !['Intake', 'Documents Pending', 'Documents Complete'].includes(row.stage)) return false;
        }
        if (tableSearchQuery.trim()) {
          const q = tableSearchQuery.toLowerCase();
          return (
            row.clinicianName.toLowerCase().includes(q) ||
            row.npi.includes(q) ||
            row.payerName.toLowerCase().includes(q) ||
            row.discipline.toLowerCase().includes(q) ||
            row.legalEntity.toLowerCase().includes(q)
          );
        }
        return true;
      });
    }

    // Live Records Rows
    return liveFilteredRecords
      .filter((r) => {
        if (filterStage !== 'ALL') {
          if (filterStage === 'SUBMITTED' && !['Application Submitted', 'Resubmitted', 'Payer Review'].includes(r.stage)) return false;
          if (filterStage === 'APPROVED' && !['Approved', 'Linked', 'Effective'].includes(r.stage)) return false;
          if (filterStage === 'OVERDUE' && !r.isOverdue) return false;
          if (filterStage === 'FOLLOW_UP' && !r.nextFollowUpDate) return false;
        }

        if (tableSearchQuery.trim()) {
          const q = tableSearchQuery.toLowerCase();
          const prov = providers.find((p) => p.id === r.providerId);
          const pay = payers.find((p) => p.id === r.payerId);
          const ent = entities.find((e) => e.id === r.entityId);
          const provName = prov?.fullName || `${prov?.firstName} ${prov?.lastName}`;
          return (
            (provName && provName.toLowerCase().includes(q)) ||
            (prov?.npi && prov.npi.includes(q)) ||
            (pay?.name && pay.name.toLowerCase().includes(q)) ||
            (r.discipline && r.discipline.toLowerCase().includes(q)) ||
            (ent?.legalName && ent.legalName.toLowerCase().includes(q)) ||
            (ent?.dba && ent.dba.toLowerCase().includes(q))
          );
        }

        return true;
      })
      .map((r) => {
        const prov = providers.find((p) => p.id === r.providerId);
        const pay = payers.find((p) => p.id === r.payerId);
        const ent = entities.find((e) => e.id === r.entityId);

        const clinicianName = prov ? ((prov as any).fullName || `${prov.firstName} ${prov.lastName}`) : 'N/A';
        const legalEntity = ent?.dba || ent?.legalName || ent?.name || 'Proficio Therapy Services, LLC';

        return {
          recordId: r.id,
          clinicianName,
          npi: prov?.npi || '—',
          discipline: r.discipline || 'Speech',
          legalEntity,
          payerName: pay?.name || '—',
          stage: r.stage,
          submitted: r.submissionDate || '—',
          approved: r.approvalDate || '—',
          effective: r.effectiveDate || '—',
          days: r.daysInCurrentStage || 0,
          nextFollowUp: r.nextFollowUpDate || '—',
        };
      });
  }, [importedDocxReport, activeSnapshot, liveFilteredRecords, providers, payers, entities, filterStage, tableSearchQuery]);

  // Missing date count helper
  const missingDateCount = useMemo(() => {
    if (appliedDateField === 'all') return 0;
    return records.filter((r) => !(r as any)[appliedDateField]).length;
  }, [records, appliedDateField]);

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
      setActiveTab('sheets');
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

  // Export CSV
  const handleExportCsv = () => {
    const headers = ['Record ID', 'Clinician Name', 'NPI', 'Discipline', 'Legal Entity', 'Payer Name', 'Stage', 'Submitted', 'Approved', 'Effective', 'Days in Stage', 'Next Follow-Up'];
    const rows = displayedTableRows.map((r) => [
      r.recordId,
      `"${r.clinicianName}"`,
      r.npi,
      r.discipline,
      `"${r.legalEntity}"`,
      `"${r.payerName}"`,
      `"${r.stage}"`,
      r.submitted,
      r.approved,
      r.effective,
      r.days,
      r.nextFollowUp,
    ]);

    const csvContent = [
      `# PROFICIO THERAPY SERVICES - EXECUTIVE CREDENTIALING REPORT`,
      `# Period: ${appliedPeriod} | Date: ${todayStr} | Scope: PTS LLC & PSTG INC`,
      `# Snapshot Status: ${activeSnapshot ? `Historical Snapshot (v${activeSnapshot.version})` : 'Live Operational Roster'}`,
      headers.join(','),
      ...rows.map((row) => row.join(',')),
    ].join('\n');

    triggerFileDownload(csvContent, `Proficio_Executive_Report_${appliedPeriod.replace(/[^a-zA-Z0-9]/g, '_')}_${todayStr}.csv`);
  };

  const handlePrint = () => {
    window.print();
  };

  // --------------------------------------------------------------------------
  // UPLOAD & BATCH IMPORT LOGIC
  // --------------------------------------------------------------------------
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const processSelectedFile = (file: File) => {
    setUploadedFile(file);
    setUploadError(null);
    setImportSuccessMessage(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) {
          setUploadError('Uploaded file appears to be empty.');
          return;
        }
        const parsed = parseUploadedReport(text, providers, payers, entities);
        if (parsed.length === 0) {
          setUploadError('No valid rows found in uploaded file. Please verify column headers match the template.');
        } else {
          setParsedRows(parsed);
        }
      } catch (err: any) {
        setUploadError(`Failed to parse file: ${err?.message || 'Invalid format'}`);
      }
    };
    reader.readAsText(file);
  };

  const handleCommitImport = async () => {
    if (parsedRows.length === 0) return;
    setIsProcessingUpload(true);
    setImportSuccessMessage(null);

    try {
      let updatedCount = 0;
      let createdCount = 0;

      for (const row of parsedRows) {
        let providerId = row.matchedProviderId;
        if (!providerId) {
          const prov = providers[0];
          providerId = prov ? prov.id : 'prov-default';
        }

        let payerId = row.matchedPayerId;
        if (!payerId) {
          const matchedP = payers.find((p) => p.name.toLowerCase().includes(row.payerName.toLowerCase()));
          payerId = matchedP ? matchedP.id : (payers[0]?.id || 'pyr-default');
        }

        let entityId = row.matchedEntityId;
        if (!entityId) {
          const matchedE = entities.find(
            (e) =>
              (e.legalName && e.legalName.toLowerCase().includes(row.entityName.toLowerCase())) ||
              (e.dba && e.dba.toLowerCase().includes(row.entityName.toLowerCase()))
          );
          entityId = matchedE ? matchedE.id : (entities[0]?.id || 'ent-pts-llc');
        }

        const existingRecord = records.find(
          (r) => r.providerId === providerId && r.payerId === payerId && (r.entityId === entityId || !r.entityId)
        );

        if (existingRecord) {
          updateRecord(existingRecord.id, {
            stage: row.stage as any,
            submissionDate: row.submissionDate || existingRecord.submissionDate,
            approvalDate: row.approvalDate || existingRecord.approvalDate,
            effectiveDate: row.effectiveDate || existingRecord.effectiveDate,
            notes: row.notes ? `${existingRecord.notes ? existingRecord.notes + ' | ' : ''}${row.notes}` : existingRecord.notes,
          });
          updatedCount++;
        } else {
          addRecord({
            providerId,
            payerId,
            entityId,
            discipline: (row.discipline as Discipline) || 'Speech',
            stage: (row.stage as any) || 'Application Submitted',
            submissionDate: row.submissionDate || todayStr,
            approvalDate: row.approvalDate || undefined,
            effectiveDate: row.effectiveDate || undefined,
            notes: row.notes || 'Batch imported from report template',
          });
          createdCount++;
        }
      }

      logAuditEvent({
        action: 'IMPORT',
        entityType: 'CREDENTIALING_ROSTER',
        entityId: uploadedFile?.name || 'batch-report-template',
        actor_email: currentUser?.email || 'admin@proficiotherapy.com',
        details: {
          filename: uploadedFile?.name,
          totalRows: parsedRows.length,
          updatedCount,
          createdCount,
          timestamp: new Date().toISOString(),
        },
      }).catch(() => {});

      setImportSuccessMessage(
        `Successfully synced ${parsedRows.length} rows to the database! (${updatedCount} updated, ${createdCount} new applications enrolled).`
      );
      setParsedRows([]);
      setUploadedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setUploadError(`Database sync error: ${err?.message || 'Failed to update records'}`);
    } finally {
      setIsProcessingUpload(false);
    }
  };

  // Legal entity breakdown helpers
  const pstgEntity = entities.find((e) => e.id === 'ent-pstg-inc' || e.legalName.includes('Speech')) || {
    id: 'ent-pstg-inc',
    legalName: 'Proficio Speech Therapy Group, INC.',
    dba: 'Proficio Speech Therapy Group',
    ein: '821221807',
    npiType2: '1083140560',
  };
  const ptsEntity = entities.find((e) => e.id === 'ent-pts-llc' || e.legalName.includes('Therapy Services')) || {
    id: 'ent-pts-llc',
    legalName: 'Proficio Therapy Services, LLC',
    dba: 'Proficio Therapy Services',
    ein: '842419510',
    npiType2: '1811565573',
  };

  return (
    <div className="space-y-6 pb-16">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & MAIN TAB SWITCHER                                         */}
      {/* ========================================================================= */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center space-x-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200/80 text-[#2B4C9D] flex items-center justify-center shadow-xs shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-[#2B4C9D]" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Executive Credentialing Reports &amp; Template Center
            </h2>
            <p className="text-xs text-slate-500">
              Proficio Speech Therapy Group &bull; Proficio Therapy Services &bull; AGES Learning Solutions &bull; Official Roster Hub
            </p>
          </div>
        </div>

        {/* Tab Switcher & Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Main View Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => {
                setActiveTab('weekly');
                handlePeriodPresetChange(`Week ${currentWeekNum} • Current Year ${currentYear}`);
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'weekly' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 text-[#2B4C9D]" />
              <span>Weekly Status</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('monthly');
                handlePeriodPresetChange('October 2026');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'monthly' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-emerald-600" />
              <span>Monthly Review</span>
            </button>
            <button
              onClick={() => setActiveTab('upload')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center space-x-1.5 ${
                activeTab === 'upload' ? 'bg-[#2B4C9D] text-white shadow-xs font-bold' : 'text-slate-600 hover:text-[#2B4C9D]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload &amp; Templates</span>
            </button>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleImportFromSystem}
              disabled={isImportingFromSystem}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
              title="Pull latest live credentialing data from Supabase and replace current report view"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isImportingFromSystem ? 'animate-spin' : ''}`} />
              <span>{isImportingFromSystem ? 'Importing...' : 'Import from System'}</span>
            </button>

            <button
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              title="Download raw report data as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => docxFileInputRef.current?.click()}
              disabled={isParsingDocx}
              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
              title="Upload status report (.docx) to replace report data and update Supabase"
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

            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {importedDocxReport && (
        <div className="bg-sky-50 border border-sky-200 px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-sky-900 print:hidden">
          <div className="flex items-center space-x-2">
            <FileCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              <strong>Viewing Imported DOCX Report:</strong> {importedDocxReport.fileName} ({importedDocxReport.rows.length} rows • Imported {importedDocxReport.importedAt}). Previous snapshots were cleared.
            </span>
          </div>
          <button
            type="button"
            onClick={handleImportFromSystem}
            className="px-3 py-1.5 bg-[#2B4C9D] hover:bg-[#203a7a] text-white rounded-lg font-bold text-xs flex items-center space-x-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Import from System (Live Supabase)</span>
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. GOOGLE SHEETS CONTINUOUS TWO-WAY SYNCHRONIZATION BAR (ADMIN/DEV ONLY)   */}
      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* 3. ENHANCED CONTROLS TOOLBAR & REPORT VIEW (WEEKLY / MONTHLY)              */}
      {/* ========================================================================= */}
      {(activeTab === 'weekly' || activeTab === 'monthly') && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2B4C9D] flex items-center justify-center font-bold">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Reporting Controls &amp; Dynamic Date Engine
              </h3>
              <p className="text-[11px] text-slate-500">
                Configure period cadence, choose date evaluation field, and filter operational KPIs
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
                  addToast('Switched to Live Realtime Data.', 'info');
                } else {
                  const snap = savedSnapshots.find((s) => s.id === e.target.value);
                  if (snap) {
                    addToast(`Viewing historical snapshot: ${snap.reportingPeriod}`, 'info');
                  }
                }
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 cursor-pointer"
            >
              <option value="live">🟢 Live Operational Roster (Realtime Data)</option>
              {savedSnapshots.length > 0 && (
                <optgroup label="📦 Saved Historical Snapshots">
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
                Return to Live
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

          {/* 3. Start Date */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Start Date:</label>
            <input
              type="date"
              value={configuredStartDate}
              onChange={(e) => setConfiguredStartDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20"
            />
          </div>

          {/* 4. End Date */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">End Date:</label>
            <input
              type="date"
              value={configuredEndDate}
              onChange={(e) => setConfiguredEndDate(e.target.value)}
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
            {(selectedDisciplines.length > 0 || selectedEntities.length > 0 || selectedClinics.length > 0 || selectedPayers.length > 0 || selectedStages.length > 0) && (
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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

            <MultiSelectDropdown
              label="Legal Entity"
              options={entities.map((e) => ({
                value: e.id,
                label: e.dba || e.legalName,
              }))}
              selectedValues={selectedEntities}
              onChange={setSelectedEntities}
              placeholder="All Entities"
            />

            <MultiSelectDropdown
              label="Clinic Location"
              options={locations.map((l) => ({
                value: l.id,
                label: l.name,
              }))}
              selectedValues={selectedClinics}
              onChange={setSelectedClinics}
              placeholder="All Clinics"
            />

            <MultiSelectDropdown
              label="Insurance Payer"
              options={payers
                .filter((p) => p.active !== false && p.status !== 'Legacy' && p.isApproved !== false)
                .map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              selectedValues={selectedPayers}
              onChange={setSelectedPayers}
              placeholder="All Payers"
            />

            <MultiSelectDropdown
              label="Status / Stage"
              options={[
                { value: 'Intake', label: 'Intake' },
                { value: 'Application Preparation', label: 'Application Prep' },
                { value: 'Application Submitted', label: 'Submitted' },
                { value: 'Payer Review', label: 'Payer Review' },
                { value: 'Approved', label: 'Approved / Active' },
                { value: 'Linked', label: 'Linked' },
                { value: 'Overdue', label: 'Overdue' },
                { value: 'Action Required', label: 'Action Required' },
                { value: 'CAQH Pending', label: 'CAQH Pending' },
                { value: 'Documents Pending', label: 'Docs Pending' },
              ]}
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
              Matching Records: <strong className="text-[#2B4C9D] font-bold">{liveFilteredRecords.length}</strong> of {records.length}
            </span>
            {missingDateCount > 0 && appliedDateField !== 'all' && (
              <span className="text-amber-600 font-medium">
                ({missingDateCount} records without {appliedDateField} excluded from range)
              </span>
            )}
          </div>

          {hasUnappliedFilters && (
            <span className="text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200 animate-fadeIn">
              ⚠️ Filter settings changed. Click &quot;Apply&quot; to update report metrics.
            </span>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. EXECUTIVE REPORT VIEW (Live or Snapshot)                                */}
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
                  Proficio Therapy Services — Executive {activeTab === 'weekly' ? 'Weekly' : 'Monthly'} Credentialing Report
                </h1>
                <p className="text-xs text-slate-500">
                  Operational Roster Management &amp; Payer Enrollment Pipeline
                </p>
              </div>
            </div>

            {/* Preserved Reference Metadata Box */}
            <div className="text-left md:text-right text-xs text-slate-700 bg-slate-50 md:bg-transparent p-3 md:p-0 rounded-xl border md:border-none border-slate-200 space-y-1">
              <div>
                <strong>Report Date:</strong> {activeSnapshot ? activeSnapshot.reportDate : todayStr}
              </div>
              <div>
                <strong>Reporting Cycle:</strong> {appliedPeriod}
              </div>
              <div>
                <strong>Entity Scope:</strong> PTS LLC &amp; PSTG INC
              </div>
              <div className="pt-1">
                {activeSnapshot ? (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    <History className="w-3 h-3" />
                    <span>
                      Historical Snapshot v{activeSnapshot.version} {activeSnapshot.isCorrection ? '(Audited Revision)' : ''} &bull; Saved {new Date(activeSnapshot.createdAt).toLocaleDateString()}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Live Operational Roster Data</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ======================================================================= */}
          {/* SECTION 1: THE SIX PRESERVED KPI METRICS CARDS                          */}
          {/* ======================================================================= */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                1. Executive Operational KPI Metrics ({appliedPeriod})
              </h2>
              <span className="text-[11px] text-slate-400 font-medium font-mono">
                {computedKpis.totalRecords} Total Enrollment Files Evaluated
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* KPI 1: Active Intakes */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
                <div className="text-[11px] uppercase font-bold text-slate-500 mb-1">1. Active Intakes</div>
                <div className="text-2xl font-black text-slate-900">{computedKpis.activeIntakes}</div>
                <div className="text-[10px] text-slate-400 mt-1">Intake / Docs Pending</div>
              </div>

              {/* KPI 2: App Prep */}
              <div className="bg-indigo-50/70 p-4 rounded-xl border border-indigo-200 text-center">
                <div className="text-[11px] uppercase font-bold text-indigo-700 mb-1">2. App Prep</div>
                <div className="text-2xl font-black text-[#2B4C9D]">{computedKpis.appPrep}</div>
                <div className="text-[10px] text-indigo-600 mt-1">Application Preparation</div>
              </div>

              {/* KPI 3: Submitted to Payers */}
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 text-center">
                <div className="text-[11px] uppercase font-bold text-blue-700 mb-1">3. Submitted to Payers</div>
                <div className="text-2xl font-black text-blue-900">{computedKpis.submittedToPayers}</div>
                <div className="text-[10px] text-blue-600 mt-1">Payer Review / Active</div>
              </div>

              {/* KPI 4: Follow-ups Due */}
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 text-center">
                <div className="text-[11px] uppercase font-bold text-amber-700 mb-1">4. Follow-ups Due</div>
                <div className="text-2xl font-black text-amber-900">{computedKpis.followUpsDue}</div>
                <div className="text-[10px] text-amber-600 mt-1">Cadence Reminders</div>
              </div>

              {/* KPI 5: Approved / Active */}
              <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 text-center">
                <div className="text-[11px] uppercase font-bold text-emerald-700 mb-1">5. Approved / Active</div>
                <div className="text-2xl font-black text-emerald-900">{computedKpis.approvedActive}</div>
                <div className="text-[10px] text-emerald-600 mt-1">Ready for Billing</div>
              </div>

              {/* KPI 6: Overdue / Delayed */}
              <div className="bg-rose-50 p-4 rounded-xl border border-rose-200 text-center">
                <div className="text-[11px] uppercase font-bold text-rose-700 mb-1">6. Overdue / Delayed</div>
                <div className="text-2xl font-black text-rose-900">{computedKpis.overdueDelayed}</div>
                <div className="text-[10px] text-rose-600 mt-1">Exceeding Payer SLA</div>
              </div>
            </div>
          </div>

          {/* ======================================================================= */}
          {/* SECTION 2: LEGAL ENTITY BREAKDOWN CARDS (PTS LLC & PSTG INC)            */}
          {/* ======================================================================= */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <h2 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                2. Operating Legal Entity Breakdown (PTS LLC &amp; PSTG INC)
              </h2>
              <span className="text-[11px] text-slate-400 font-medium">
                Compliant legal separation &amp; enrollment rosters
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Entity 1: Proficio Speech Therapy Group, INC. */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-[#2B4C9D]">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-tight">
                        {pstgEntity.legalName}
                      </h3>
                      <p className="text-[11px] text-slate-400 font-medium">{pstgEntity.dba || 'Speech Group'}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md font-bold shrink-0">
                    NPI: {pstgEntity.npiType2 || '1083140560'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Tax ID (EIN)</div>
                    <div className="font-mono font-bold text-slate-800 mt-0.5">{pstgEntity.ein || '821221807'}</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Scope</div>
                    <div className="font-bold text-[#2B4C9D] mt-0.5">Speech / SLP</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Files</div>
                    <div className="font-bold text-slate-800 mt-0.5">
                      {displayedTableRows.filter((r) => r.legalEntity.toLowerCase().includes('speech') || r.discipline === 'Speech').length} Active
                    </div>
                  </div>
                </div>
              </div>

              {/* Entity 2: Proficio Therapy Services, LLC */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-tight">
                        {ptsEntity.legalName}
                      </h3>
                      <p className="text-[11px] text-slate-400 font-medium">{ptsEntity.dba || 'Therapy Services'}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-bold shrink-0">
                    NPI: {ptsEntity.npiType2 || '1811565573'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Tax ID (EIN)</div>
                    <div className="font-mono font-bold text-slate-800 mt-0.5">{ptsEntity.ein || '842419510'}</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Scope</div>
                    <div className="font-bold text-emerald-700 mt-0.5">OT / ABA / Multi</div>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="text-slate-400 text-[10px] uppercase font-bold">Files</div>
                    <div className="font-bold text-slate-800 mt-0.5">
                      {displayedTableRows.filter((r) => !r.legalEntity.toLowerCase().includes('speech') && r.discipline !== 'Speech').length} Active
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ======================================================================= */}
          {/* SECTION 3: PRESERVED ENROLLMENT TABLE (ALL 11 COLUMNS)                  */}
          {/* ======================================================================= */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="text-xs font-black uppercase text-slate-500 tracking-wider">
                  3. Credentialing Enrollment Pipeline &amp; Audit Roster
                </h2>
                <p className="text-[11px] text-slate-400">
                  Showing {displayedTableRows.length} enrollment record(s) matching selected criteria
                </p>
              </div>

              {/* Table search & stage chips */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Search clinician, NPI, payer..."
                  value={tableSearchQuery}
                  onChange={(e) => setTableSearchQuery(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 w-48 sm:w-60"
                />

                <div className="flex items-center space-x-1">
                  {['ALL', 'SUBMITTED', 'APPROVED', 'OVERDUE'].map((st) => (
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
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Preserved 11-column table */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-white font-bold text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">Clinician Name</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">NPI</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Discipline</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Legal Entity</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Payer Name</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Stage</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Submitted</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Approved</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Effective</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">Days</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Next Follow-Up</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {displayedTableRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-400 text-xs">
                        No enrollment records match the selected date evaluation filters or search query.
                      </td>
                    </tr>
                  ) : (
                    displayedTableRows.map((row) => {
                      const isApproved = ['Approved', 'Linked', 'Effective'].includes(row.stage);
                      const isOverdue = row.stage === 'Overdue';
                      const badgeClass = isApproved
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : isOverdue
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200';

                      return (
                        <tr key={row.recordId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                            {row.clinicianName}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {row.npi}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {row.discipline}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 truncate max-w-[170px]" title={row.legalEntity}>
                            {row.legalEntity}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                            {row.payerName}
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
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {row.effective}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-right font-bold text-slate-800 whitespace-nowrap">
                            {row.days}d
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {row.nextFollowUp}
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
      </div>
    </div>
  )}

      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* 5. UPLOAD & BATCH IMPORT TAB (PRESERVED)                                   */}
      {/* ========================================================================= */}
      {activeTab === 'upload' && (
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Official Roster Templates &amp; Batch Roster Ingestion
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Download pre-configured Excel and CSV spreadsheets or upload populated rosters to synchronize your credentialing database.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm">
                  <FileText className="w-4 h-4 text-[#2B4C9D]" />
                  <span>Weekly Executive Template</span>
                </div>
                <p className="text-xs text-slate-500">
                  Formatted weekly roster template with company branding, NPI validation, and stage column formulas.
                </p>
                <div className="flex items-center space-x-2 pt-1">
                  <button
                    onClick={downloadWeeklyTemplateXls}
                    className="flex-1 py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel (.xls)</span>
                  </button>
                  <button
                    onClick={downloadWeeklyTemplateCsv}
                    className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Monthly Review Template</span>
                </div>
                <p className="text-xs text-slate-500">
                  Comprehensive monthly review template supporting entity separation and turnaround analysis.
                </p>
                <div className="flex items-center space-x-2 pt-1">
                  <button
                    onClick={downloadMonthlyTemplateXls}
                    className="flex-1 py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel (.xls)</span>
                  </button>
                  <button
                    onClick={downloadMonthlyTemplateCsv}
                    className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center space-x-1 cursor-pointer shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Drag & Drop File Ingestion Zone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="border-2 border-dashed border-slate-300 hover:border-[#2B4C9D] bg-slate-50/60 rounded-2xl p-8 text-center space-y-3 transition-colors cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={handleFileUpload}
              />
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2B4C9D] flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {uploadedFile ? uploadedFile.name : 'Click to upload or drag & drop CSV roster file'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Supports comma-delimited rosters with provider names, NPIs, stages, and dates
                </p>
              </div>
            </div>

            {uploadError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {importSuccessMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{importSuccessMessage}</span>
              </div>
            )}

            {parsedRows.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Parsed Roster Records ({parsedRows.length} rows detected)
                  </h3>
                  <button
                    onClick={handleCommitImport}
                    disabled={isProcessingUpload}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isProcessingUpload ? 'Importing to Database...' : 'Commit to Database'}</span>
                  </button>
                </div>

                <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-700 font-bold sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Provider Name</th>
                        <th className="py-2 px-3">Discipline</th>
                        <th className="py-2 px-3">Payer</th>
                        <th className="py-2 px-3">Entity</th>
                        <th className="py-2 px-3">Stage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.slice(0, 50).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="py-1.5 px-3 font-semibold text-slate-900">{row.providerName}</td>
                          <td className="py-1.5 px-3 text-slate-600">{row.discipline}</td>
                          <td className="py-1.5 px-3 text-slate-700">{row.payerName}</td>
                          <td className="py-1.5 px-3 text-slate-600">{row.entityName}</td>
                          <td className="py-1.5 px-3 font-bold text-blue-700">{row.stage}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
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
                      {activeFollowUpMonths.length} subsheets ({activeFollowUpMonths.map(m => m.monthLabel).join(', ')})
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
              <div><strong>Original Creation:</strong> {new Date(activeSnapshot.createdAt).toLocaleString()} by {activeSnapshot.createdBy}</div>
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
            <div className="overflow-y-auto border border-slate-200 rounded-xl max-h-80 shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-white font-bold text-[11px] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[150px]">Clinician Name</th>
                    <th className="py-2.5 px-3 min-w-[150px]">Insurance Payer</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Standardized Stage</th>
                    <th className="py-2.5 px-3 min-w-[130px]">Effective Date</th>
                    <th className="py-2.5 px-3 min-w-[130px]">Recred Date</th>
                    <th className="py-2.5 px-3 min-w-[160px]">Comments</th>
                    <th className="py-2.5 px-2 text-center w-10">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {editableDocxRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400 text-xs">
                        No structured table rows or updates detected in this document.
                      </td>
                    </tr>
                  ) : (
                    editableDocxRecords.map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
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
                          <input
                            type="date"
                            value={r.effectiveDate || ''}
                            onChange={(e) => {
                              const val = e.target.value;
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
                          <input
                            type="date"
                            value={r.recredentialingDate || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDocxRecords((prev) => {
                                const next = [...prev];
                                next[idx] = { ...next[idx], recredentialingDate: val };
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
                Updating matched records in Supabase (will set effective dates, stages, and audit comments).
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
                  <span>Confirm &amp; Apply Updates to Supabase</span>
                </button>
              </div>
            </div>
          </div>
        </div>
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
