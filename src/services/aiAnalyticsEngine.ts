/**
 * CREDORA — Local Deterministic AI Analytics Engine (Zero Additional Cost)
 *
 * Pure TypeScript statistical, clustering, bottleneck-detection, and narrative
 * synthesis engine operating strictly on live Supabase records. Zero external
 * paid AI API calls.
 */

import {
  Provider,
  CredentialingRecord,
  LegalEntity,
  Payer,
} from '../types';
import { toComparableDateKey } from '../utils/dateFormat';
import {
  UnifiedActivityItem,
  UnifiedCommentItem,
  UnifiedNoteItem,
} from './unifiedDataService';

export type AnalyticsPeriodMode = 'day' | 'week' | 'month' | 'year' | 'custom';

export interface AnalyticsPeriodSelection {
  mode: AnalyticsPeriodMode;
  day?: string;      // YYYY-MM-DD
  month?: string;    // YYYY-MM
  year?: string;     // YYYY
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
}

export interface AnalyticsDateBounds {
  startKey: string; // YYYY-MM-DD
  endKey: string;   // YYYY-MM-DD
  label: string;
}

export interface BreakdownRow {
  name: string;
  count: number;
  secondary?: number;
  sharePct: number;
}

export interface RecurringIssueCluster {
  theme: string;
  count: number;
  sampleSnippet: string;
  severity: 'High' | 'Medium' | 'Low';
}

export interface InsuranceCredentialingRosterRow {
  payerName: string;
  totalStaff: number;
  approvedStaff: string[];
  pendingStaff: string[];
  overdueStaff: string[];
}

export interface PeriodAnalyticsResult {
  bounds: AnalyticsDateBounds;
  generatedAt: string;
  executiveSummary: string;
  infographicSummary: string;
  insuranceRoster: InsuranceCredentialingRosterRow[];
  kpis: {
    totalActivities: number;
    totalComments: number;
    totalNotes: number;
    pendingNotes: number;
    completedNotes: number;
    overdueNotes: number;
    activeRecords: number;
    approvedRecords: number;
    overdueRecords: number;
    avgCycleDays: number;
  };
  trends: {
    activityByDay: Array<{ date: string; activities: number; comments: number }>;
    pendingVsCompleted: Array<{ name: string; value: number }>;
  };
  breakdowns: {
    byEmployee: BreakdownRow[];
    byEntity: BreakdownRow[];
    byPayer: BreakdownRow[];
    byModule: BreakdownRow[];
    byStage: BreakdownRow[];
    byDesignation: BreakdownRow[];
  };
  recurringIssues: RecurringIssueCluster[];
  bottlenecks: string[];
  observations: string[];
  achievements: string[];
  recommendations: string[];
  keyFindings: string[];
}

export function getCanonicalDesignation(p: Partial<Provider> | null | undefined): string {
  if (!p) return 'Unspecified';
  const rawType = String(p.providerType || '').trim();
  if (rawType) {
    const upper = rawType.toUpperCase();
    if (upper === 'BCBA' || upper === 'BCABA') return 'BCBA';
    if (upper === 'RBT') return 'RBT';
    if (upper === 'OT' || upper === 'OTR/L' || upper === 'COTA') return 'OT';
    if (upper === 'SLP' || upper === 'SLPA') return 'SLP';
    if (upper === 'PS' || upper.includes('PROGRAM SPECIALIST')) return 'PS';
    if (upper === 'BT' || upper === 'ABA THERAPIST') return 'BT';
    return rawType;
  }
  const role = String(p.role || (p as any).contractInfo?.role || '').trim();
  if (role) {
    const upper = role.toUpperCase();
    if (['BCBA', 'RBT', 'OT', 'SLP', 'PS', 'BT'].includes(upper)) return upper;
    if (upper.includes('PROGRAM SPECIALIST')) return 'PS';
    if (upper.includes('BEHAVIOR TECHNICIAN')) return 'BT';
    return role;
  }
  const creds = String(p.credentials || '').toUpperCase();
  if (creds.includes('BCBA')) return 'BCBA';
  if (creds.includes('RBT')) return 'RBT';
  if (creds.includes('SLP')) return 'SLP';
  if (creds.includes('OTR') || /\bOT\b/.test(creds)) return 'OT';
  if (/\bPS\b/.test(creds)) return 'PS';
  if (/\bBT\b/.test(creds)) return 'BT';
  return 'Unspecified';
}

export function computeDateBounds(sel: AnalyticsPeriodSelection): AnalyticsDateBounds {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const todayKey = `${y}-${m}-${d}`;

  if (sel.mode === 'day') {
    const dayKey = toComparableDateKey(sel.day || todayKey) || todayKey;
    return { startKey: dayKey, endKey: dayKey, label: `Day: ${dayKey}` };
  }

  if (sel.mode === 'week') {
    const anchorStr = toComparableDateKey(sel.day || todayKey) || todayKey;
    const [ay, am, ad] = anchorStr.split('-').map(Number);
    const anchorDate = new Date(ay, am - 1, ad);
    const endDate = new Date(anchorDate);
    const startDate = new Date(anchorDate);
    startDate.setDate(anchorDate.getDate() - 6);
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const startKey = fmt(startDate);
    const endKey = fmt(endDate);
    return { startKey, endKey, label: `Weekly: ${startKey} to ${endKey}` };
  }

  if (sel.mode === 'month') {
    const monthStr = sel.month && /^\d{4}-\d{2}$/.test(sel.month) ? sel.month : `${y}-${m}`;
    const [yr, mo] = monthStr.split('-').map(Number);
    const lastDay = new Date(yr, mo, 0).getDate();
    const startKey = `${yr}-${String(mo).padStart(2, '0')}-01`;
    const endKey = `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const labelDate = new Date(yr, mo - 1, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    return { startKey, endKey, label: labelDate };
  }

  if (sel.mode === 'year') {
    const yr = sel.year && /^\d{4}$/.test(sel.year) ? sel.year : String(y);
    return { startKey: `${yr}-01-01`, endKey: `${yr}-12-31`, label: `Full Year ${yr}` };
  }

  const s = toComparableDateKey(sel.startDate || `${y}-${m}-01`) || `${y}-${m}-01`;
  const e = toComparableDateKey(sel.endDate || todayKey) || todayKey;
  return s <= e
    ? { startKey: s, endKey: e, label: `${s} to ${e}` }
    : { startKey: e, endKey: s, label: `${e} to ${s}` };
}

function inRange(dateValue: string | undefined | null, startKey: string, endKey: string): boolean {
  if (!dateValue) return false;
  const key = toComparableDateKey(dateValue);
  if (!key) return false;
  return key >= startKey && key <= endKey;
}

function toBreakdown(map: Map<string, number>, total: number, limit = 8): BreakdownRow[] {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({
      name,
      count,
      sharePct: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
}

const ISSUE_THEMES: Array<{ theme: string; keywords: string[]; severity: 'High' | 'Medium' | 'Low' }> = [
  {
    theme: 'Missing or Pending Documents',
    keywords: ['missing', 'doc', 'license', 'coi', 'w9', 'w-9', 'resume', 'cv', 'upload', 'expired', 'attachment'],
    severity: 'High',
  },
  {
    theme: 'Payer Delay & Follow-Up Backlog',
    keywords: ['pending', 'awaiting', 'delay', 'backlog', 'no response', 'follow-up', 'follow up', 'slow', 'hold', 'freeze'],
    severity: 'High',
  },
  {
    theme: 'CAQH / PAVE Attestation Actions',
    keywords: ['caqh', 'pave', 'attestation', 'reattest', 're-attest', 'revalidation', 'dhcs', 'medicaid'],
    severity: 'Medium',
  },
  {
    theme: 'NPI / Taxonomy / Demographic Updates',
    keywords: ['npi', 'taxonomy', 'demographic', 'address', 'correction', 'discrepancy', 'update', 'mismatch'],
    severity: 'Medium',
  },
  {
    theme: 'Linking & Contract Onboarding',
    keywords: ['link', 'linking', 'contract', 'rosters', 'roster', 'group', 'addition', 'enroll', 'enrollment'],
    severity: 'Low',
  },
  {
    theme: 'Re-Credentialing & Renewal Deadlines',
    keywords: ['recred', 're-cred', 'renewal', 'expir', 'due', 'overdue', 'deadline'],
    severity: 'High',
  },
];

export function runLocalPeriodAnalytics(params: {
  selection: AnalyticsPeriodSelection;
  providers: Provider[];
  records: CredentialingRecord[];
  entities: LegalEntity[];
  payers: Payer[];
  activities: UnifiedActivityItem[];
  comments: UnifiedCommentItem[];
  notes: UnifiedNoteItem[];
}): PeriodAnalyticsResult {
  const { selection, providers, records, entities, payers, activities, comments, notes } = params;
  const bounds = computeDateBounds(selection);
  const { startKey, endKey } = bounds;
  const todayKey = toComparableDateKey(new Date().toISOString()) || endKey;

  const periodActivities = activities.filter((a) => inRange(a.timestampIso || a.timestampDisplay, startKey, endKey));
  const periodComments = comments.filter((c) => inRange(c.timestampIso || c.timestampDisplay, startKey, endKey));
  const periodNotes = notes.filter(
    (n) => inRange(n.createdAt, startKey, endKey) || inRange(n.reminderDate || undefined, startKey, endKey)
  );
  const periodRecords = records.filter(
    (r) =>
      inRange(r.createdAt, startKey, endKey) ||
      inRange(r.updatedAt, startKey, endKey) ||
      inRange(r.intakeDate, startKey, endKey) ||
      inRange(r.submissionDate, startKey, endKey) ||
      inRange(r.approvalDate, startKey, endKey)
  );

  // Use period-filtered records if available, else fall back to active snapshot context clearly noted
  const effectiveRecords = periodRecords.length > 0 ? periodRecords : records;

  const pendingNotes = periodNotes.filter((n) => n.status === 'pending').length;
  const completedNotes = periodNotes.filter((n) => n.status === 'completed').length;
  const overdueNotes = periodNotes.filter(
    (n) =>
      n.status === 'pending' &&
      n.reminderDate &&
      (toComparableDateKey(n.reminderDate) || '') < todayKey
  ).length;

  const approvedRecords = effectiveRecords.filter((r) =>
    ['Approved', 'Linked', 'Effective'].includes(String(r.stage))
  ).length;
  const overdueRecords = effectiveRecords.filter((r) => r.isOverdue || r.stage === 'Overdue').length;

  const cycleValues = effectiveRecords
    .map((r) => Number(r.totalCycleDays || 0))
    .filter((n) => Number.isFinite(n) && n > 0);
  const avgCycleDays =
    cycleValues.length > 0
      ? Math.round(cycleValues.reduce((s, n) => s + n, 0) / cycleValues.length)
      : 0;

  // Daily trend series driven STRICTLY by Notes + written comments (not small audit changes)
  const dayActivityMap = new Map<string, { activities: number; comments: number }>();
  for (const n of periodNotes) {
    const k = toComparableDateKey(n.createdAt || n.reminderDate || undefined);
    if (!k) continue;
    const prev = dayActivityMap.get(k) || { activities: 0, comments: 0 };
    prev.activities += 1;
    dayActivityMap.set(k, prev);
  }
  for (const c of periodComments) {
    const k = toComparableDateKey(c.timestampIso || c.timestampDisplay);
    if (!k) continue;
    const prev = dayActivityMap.get(k) || { activities: 0, comments: 0 };
    prev.comments += 1;
    dayActivityMap.set(k, prev);
  }
  const activityByDay = Array.from(dayActivityMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-31)
    .map(([date, val]) => ({
      date: date.slice(5), // MM-DD
      activities: val.activities,
      comments: val.comments,
    }));

  // Breakdowns strictly from Notes + written comments
  const empMap = new Map<string, number>();
  const entMap = new Map<string, number>();
  const payerMap = new Map<string, number>();
  const modMap = new Map<string, number>();
  const stageMap = new Map<string, number>();
  const desigMap = new Map<string, number>();

  for (const c of periodComments) {
    if (c.employeeName) empMap.set(c.employeeName, (empMap.get(c.employeeName) || 0) + 1);
    if (c.entityName) entMap.set(c.entityName, (entMap.get(c.entityName) || 0) + 1);
    if (c.payerName) payerMap.set(c.payerName, (payerMap.get(c.payerName) || 0) + 1);
    modMap.set(c.sourceModule, (modMap.get(c.sourceModule) || 0) + 1);
  }
  for (const n of periodNotes) {
    for (const a of n.assignments || []) {
      if (a.targetType === 'employee' && a.targetLabel) empMap.set(a.targetLabel, (empMap.get(a.targetLabel) || 0) + 1);
      if (a.targetType === 'entity' && a.targetLabel) entMap.set(a.targetLabel, (entMap.get(a.targetLabel) || 0) + 1);
      if (a.targetType === 'payer' && a.targetLabel) payerMap.set(a.targetLabel, (payerMap.get(a.targetLabel) || 0) + 1);
    }
    modMap.set(`Notes (${n.scope === 'group' ? 'Group' : 'Individual'})`, (modMap.get(`Notes (${n.scope === 'group' ? 'Group' : 'Individual'})`) || 0) + 1);
  }

  // Enrich entity & payer counts from credentialing records if notes/comments sparse
  if (entMap.size === 0) {
    for (const r of effectiveRecords) {
      const eName =
        entities.find((e) => e.id === r.entityId)?.dba ||
        entities.find((e) => e.id === r.entityId)?.legalName ||
        r.entityId ||
        'Unassigned';
      entMap.set(eName, (entMap.get(eName) || 0) + 1);
    }
  }
  if (payerMap.size === 0) {
    for (const r of effectiveRecords) {
      const pName = payers.find((p) => p.id === r.payerId)?.name || r.payerId || 'Unassigned';
      payerMap.set(pName, (payerMap.get(pName) || 0) + 1);
    }
  }

  for (const r of effectiveRecords) {
    stageMap.set(r.stage || 'Unspecified', (stageMap.get(r.stage || 'Unspecified') || 0) + 1);
  }
  for (const p of providers) {
    const d = getCanonicalDesignation(p);
    desigMap.set(d, (desigMap.get(d) || 0) + 1);
  }

  // Keyword clustering strictly from Notes + written staff comments (never noisy system audit events)
  const textCorpus = [
    ...periodComments.map((c) => c.content),
    ...periodNotes.map((n) => `${n.title} ${n.description}`),
  ].filter(Boolean);

  const recurringIssues: RecurringIssueCluster[] = ISSUE_THEMES.map((t) => {
    let count = 0;
    let sampleSnippet = '';
    for (const text of textCorpus) {
      const lower = text.toLowerCase();
      if (t.keywords.some((kw) => lower.includes(kw))) {
        count++;
        if (!sampleSnippet) sampleSnippet = text.slice(0, 120);
      }
    }
    return {
      theme: t.theme,
      count,
      sampleSnippet,
      severity: t.severity,
    };
  })
    .filter((i) => i.count > 0)
    .sort((a, b) => b.count - a.count);

  const totalNoteAndCommentVolume = periodComments.length + periodNotes.length || 1;
  const byEmployee = toBreakdown(empMap, totalNoteAndCommentVolume);
  const byEntity = toBreakdown(entMap, entMap.size > 0 ? Array.from(entMap.values()).reduce((s, n) => s + n, 0) : 1);
  const byPayer = toBreakdown(payerMap, payerMap.size > 0 ? Array.from(payerMap.values()).reduce((s, n) => s + n, 0) : 1);
  const byModule = toBreakdown(modMap, totalNoteAndCommentVolume);
  const byStage = toBreakdown(stageMap, effectiveRecords.length || 1);
  const byDesignation = toBreakdown(desigMap, providers.length || 1);

  // Synthesize bottlenecks, observations, achievements, recommendations
  const bottlenecks: string[] = [];
  if (overdueRecords > 0) {
    bottlenecks.push(`${overdueRecords} credentialing record(s) are currently flagged overdue across active pipelines.`);
  }
  if (overdueNotes > 0) {
    bottlenecks.push(`${overdueNotes} pending Note reminder(s) have passed their scheduled reminder date.`);
  }
  const topStage = byStage.find((s) => !['Approved', 'Linked', 'Effective', 'Closed / Not Contracted'].includes(s.name));
  if (topStage) {
    bottlenecks.push(`Largest active queue sits in "${topStage.name}" (${topStage.count} records, ${topStage.sharePct}%).`);
  }
  if (recurringIssues[0]) {
    bottlenecks.push(`Most frequent issue theme is "${recurringIssues[0].theme}" (${recurringIssues[0].count} mentions).`);
  }
  if (bottlenecks.length === 0) {
    bottlenecks.push('No acute pipeline bottlenecks detected within the selected reporting window.');
  }

  const observations: string[] = [];
  observations.push(
    `Captured ${periodActivities.length} logged activities, ${periodComments.length} comment entries, and ${periodNotes.length} notes during ${bounds.label}.`
  );
  if (byEntity[0]) {
    observations.push(`Highest operational volume occurred under ${byEntity[0].name} (${byEntity[0].sharePct}% share).`);
  }
  if (byPayer[0]) {
    observations.push(`Top referenced insurance payer was ${byPayer[0].name} (${byPayer[0].count} records/events).`);
  }
  if (avgCycleDays > 0) {
    observations.push(`Average observed credentialing cycle time stands at ${avgCycleDays} days.`);
  }

  const achievements: string[] = [];
  if (approvedRecords > 0) {
    achievements.push(`${approvedRecords} credentialing record(s) reached Approved, Linked, or Effective status.`);
  }
  if (completedNotes > 0) {
    achievements.push(`${completedNotes} operational note(s) resolved and marked completed.`);
  }
  if (periodComments.length > 0) {
    achievements.push(`Maintained documented audit trail across ${periodComments.length} centralized comment records.`);
  }
  if (achievements.length === 0) {
    achievements.push(`System monitoring remained active across ${providers.length} clinicians and ${entities.length} operating entities.`);
  }

  const recommendations: string[] = [];
  if (overdueRecords > 0) {
    recommendations.push(`Prioritize immediate payer follow-up for the ${overdueRecords} overdue credentialing record(s).`);
  }
  if (overdueNotes > 0) {
    recommendations.push(`Review and resolve ${overdueNotes} overdue Notes to prevent delayed renewals or follow-ups.`);
  }
  if (recurringIssues[0]?.theme === 'Missing or Pending Documents') {
    recommendations.push('Standardize pre-submission document checklists before initiating payer submissions.');
  } else if (recurringIssues[0]?.theme === 'Payer Delay & Follow-Up Backlog') {
    recommendations.push('Schedule structured 7-day follow-up notes for stalled payers with credentialing staff reminders.');
  }
  if (byPayer[0]) {
    recommendations.push(`Allocate weekly review focus to ${byPayer[0].name} given its highest workload share.`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Continue current follow-up cadence and keep Notes reminders active for upcoming deadlines.');
  }

  const keyFindings: string[] = [
    ...observations.slice(0, 2),
    ...(recurringIssues.slice(0, 2).map((r) => `Recurring theme: ${r.theme} (${r.count} references).`)),
    ...(approvedRecords > 0 ? [`Approval momentum: ${approvedRecords} of ${effectiveRecords.length} tracked records approved/effective.`] : []),
  ];

  // Build Insurance -> Clinical Staff Credentialing Roster (Who is getting credentialed on each payer)
  const payerRosterMap = new Map<
    string,
    {
      approved: Set<string>;
      pending: Set<string>;
      overdue: Set<string>;
    }
  >();

  const ensurePayerEntry = (name: string) => {
    const key = name.trim() || 'Unspecified Payer';
    if (!payerRosterMap.has(key)) {
      payerRosterMap.set(key, {
        approved: new Set<string>(),
        pending: new Set<string>(),
        overdue: new Set<string>(),
      });
    }
    return payerRosterMap.get(key)!;
  };

  const formatStaffLabel = (p: Provider | undefined, fallbackId?: string) => {
    if (!p) return fallbackId ? `Provider ${fallbackId.slice(0, 6)}` : 'Clinical Staff';
    const name = p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Clinical Staff';
    const desig = getCanonicalDesignation(p);
    return desig && desig !== 'Unspecified' ? `${name} (${desig})` : name;
  };

  const uniqueStaffAll = new Set<string>();
  const uniqueApprovedStaff = new Set<string>();
  const uniquePendingStaff = new Set<string>();
  const uniqueOverdueStaff = new Set<string>();

  for (const r of effectiveRecords) {
    const pName = payers.find((p) => p.id === r.payerId)?.name || r.payerId || 'Unspecified Payer';
    const prov = providers.find((p) => p.id === r.providerId);
    const label = formatStaffLabel(prov, r.providerId);
    const bucket = ensurePayerEntry(pName);
    const stageStr = String(r.stage || '');
    uniqueStaffAll.add(label);

    if (r.isOverdue || stageStr === 'Overdue') {
      bucket.overdue.add(label);
      uniqueOverdueStaff.add(label);
    } else if (['Approved', 'Linked', 'Effective'].includes(stageStr)) {
      bucket.approved.add(label);
      uniqueApprovedStaff.add(label);
    } else if (!['Closed / Not Contracted', 'Not Applicable'].includes(stageStr)) {
      bucket.pending.add(label);
      uniquePendingStaff.add(label);
    }
  }

  for (const prov of providers) {
    const label = formatStaffLabel(prov);
    for (const enr of prov.payerEnrollments || []) {
      const pName = enr.payerName || payers.find((p) => p.id === enr.payerId)?.name || enr.payerId || '';
      if (!pName) continue;
      const st = String(enr.approvalStatus || enr.status || '').toLowerCase();
      if (!st || st.includes('not applicable') || st.includes('not initiated') || st.includes('closed')) continue;
      const bucket = ensurePayerEntry(pName);
      uniqueStaffAll.add(label);
      if (st.includes('overdue')) {
        bucket.overdue.add(label);
        uniqueOverdueStaff.add(label);
      } else if (st.includes('approved') || st.includes('effective') || st.includes('linked')) {
        bucket.approved.add(label);
        uniqueApprovedStaff.add(label);
      } else {
        bucket.pending.add(label);
        uniquePendingStaff.add(label);
      }
    }
  }

  const insuranceRoster: InsuranceCredentialingRosterRow[] = Array.from(payerRosterMap.entries())
    .map(([payerName, sets]) => {
      const approvedStaff = Array.from(sets.approved).sort();
      const pendingStaff = Array.from(sets.pending).filter((s) => !sets.approved.has(s)).sort();
      const overdueStaff = Array.from(sets.overdue).sort();
      const totalUnique = new Set([...approvedStaff, ...pendingStaff, ...overdueStaff]);
      return {
        payerName,
        totalStaff: totalUnique.size,
        approvedStaff,
        pendingStaff,
        overdueStaff,
      };
    })
    .filter((row) => row.totalStaff > 0)
    .sort((a, b) => b.totalStaff - a.totalStaff);

  // Reports Executive Summary — STRICTLY focused on Insurances & Clinical Staff being credentialed
  const topPayersSentence = insuranceRoster
    .slice(0, 4)
    .map((row) => {
      const staffPreview = [...row.pendingStaff, ...row.overdueStaff, ...row.approvedStaff].slice(0, 4);
      const moreCount = Math.max(0, row.totalStaff - staffPreview.length);
      return `${row.payerName} (${row.totalStaff} staff: ${staffPreview.join(', ')}${moreCount > 0 ? ` +${moreCount} more` : ''})`;
    })
    .join('; ');

  const executiveSummary =
    insuranceRoster.length > 0
      ? `For ${bounds.label}, credentialing across ${insuranceRoster.length} insurance payer(s) covers ${uniqueStaffAll.size} clinical staff member(s) (${uniqueApprovedStaff.size} approved/effective, ${uniquePendingStaff.size} pending/in-progress, ${uniqueOverdueStaff.size} overdue). Active payers and assigned clinicians include: ${topPayersSentence}.`
      : `No active insurance credentialing records found for ${bounds.label}.`;

  // Infographic Summary — focused strictly on Notes & summarized staff comments
  const infographicSummary =
    `For ${bounds.label}, this visual briefing highlights ${periodNotes.length} note(s) (${completedNotes} completed, ${pendingNotes} pending${overdueNotes > 0 ? `, ${overdueNotes} overdue` : ''}) and ${periodComments.length} summarized staff comment(s) across ${entities.length} legal entities and ${providers.length} clinicians.` +
    (approvedRecords > 0
      ? ` ${approvedRecords} credentialing record(s) reached Approved/Linked/Effective status while ${overdueRecords} remain overdue.`
      : ` ${overdueRecords} credentialing record(s) are currently flagged overdue.`);

  const pendingVsCompleted = [
    { name: 'Completed Notes', value: completedNotes },
    { name: 'Pending Notes', value: Math.max(0, pendingNotes - overdueNotes) },
    { name: 'Overdue Notes', value: overdueNotes },
  ].filter((x) => x.value > 0 || x.name !== 'Overdue Notes');

  return {
    bounds,
    generatedAt: new Date().toISOString(),
    executiveSummary,
    infographicSummary,
    insuranceRoster,
    kpis: {
      totalActivities: periodActivities.length || periodNotes.length + periodComments.length,
      totalComments: periodComments.length,
      totalNotes: periodNotes.length,
      pendingNotes,
      completedNotes,
      overdueNotes,
      activeRecords: effectiveRecords.length,
      approvedRecords,
      overdueRecords,
      avgCycleDays,
    },
    trends: {
      activityByDay,
      pendingVsCompleted,
    },
    breakdowns: {
      byEmployee,
      byEntity,
      byPayer,
      byModule,
      byStage,
      byDesignation,
    },
    recurringIssues,
    bottlenecks,
    observations,
    achievements,
    recommendations,
    keyFindings,
  };
}
