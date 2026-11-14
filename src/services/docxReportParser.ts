import mammoth from 'mammoth';
import { CredentialingStage, Discipline } from '../types';

export interface ExtractedDocxRecord {
  clinicianName: string;
  npi?: string;
  discipline?: Discipline | string;
  entityName?: string;
  entityId?: string;
  payerName: string;
  payerId?: string;
  locationName?: string;
  locationId?: string;
  effectiveDate?: string;
  recredentialingDate?: string;
  extractedStatus: string;
  standardizedStage: CredentialingStage;
  comments: string[];
  commentType: 'General' | 'Payer' | 'Clinician' | 'Escalation';
  sourceText: string;
  confidence: number;
}

export interface DocxParseResult {
  fileName: string;
  fileSizeBytes: number;
  extractedAt: string;
  records: ExtractedDocxRecord[];
  headings: string[];
  rawTextPreview: string;
  stats: {
    totalItems: number;
    effectiveDatesFound: number;
    statusesDetected: number;
    commentsCount: number;
  };
}

// 18 Standard Credentialing Stages mapping dictionary
const STAGE_KEYWORDS: Array<{ stage: CredentialingStage; keywords: string[] }> = [
  { stage: 'Approved', keywords: ['approved', 'effective', 'contracted', 'active billing', 'credentialed', 'participating'] },
  { stage: 'Linked', keywords: ['linked', 'roster linked', 'rendering linked', 'group tin linked'] },
  { stage: 'Linking Pending', keywords: ['linking pending', 'pending link', 'awaiting linking'] },
  { stage: 'Payer Review', keywords: ['payer review', 'under review', 'committee review', 'in review', 'processing', 'panel review'] },
  { stage: 'Application Submitted', keywords: ['submitted', 'application submitted', 'sent to payer', 'filed'] },
  { stage: 'Resubmitted', keywords: ['resubmitted', 're-submitted', 'second submission'] },
  { stage: 'Additional Documents Requested', keywords: ['additional documents', 'adr', 'docs requested', 'rfi', 'more info'] },
  { stage: 'Correction Required', keywords: ['correction required', 'discrepancy', 'error on form', 'amendment', 'action required', 'urgent action', 'signature needed', 'clinician signature', 'pending signature'] },
  { stage: 'CAQH Pending', keywords: ['caqh pending', 'reattestation due', 'caqh attestation', 'proview'] },
  { stage: 'PAVE Pending', keywords: ['pave pending', 'pave portal', 'medi-cal pending', 'dhcs'] },
  { stage: 'Documents Complete', keywords: ['documents complete', 'file complete', 'docs verified'] },
  { stage: 'Documents Pending', keywords: ['documents pending', 'awaiting w9', 'missing license', 'documents needed'] },
  { stage: 'Application Preparation', keywords: ['application preparation', 'preparing packet', 'intake processing'] },
  { stage: 'Intake', keywords: ['intake', 'new intake', 'onboarding'] },
  { stage: 'Overdue', keywords: ['overdue', 'past sla', 'escalated overdue', 'tat exceeded'] },
  { stage: 'Recredentialing Due', keywords: ['recredentialing due', 'recredential due', 'cycle renewal', 'recertification'] },
  { stage: 'Closed / Not Contracted', keywords: ['denied', 'rejected', 'closed without action', 'terminated', 'closed / not contracted'] },
];

export function mapTextToStandardStage(text: string): CredentialingStage {
  const lower = (text || '').toLowerCase().trim();
  for (const item of STAGE_KEYWORDS) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      return item.stage;
    }
  }
  return 'Application Submitted';
}

// Clean date parser that never falls back to today and outputs MM-DD-YYYY
export function extractCleanDate(text: string): string | undefined {
  if (!text) return undefined;

  // Format: MM-DD-YYYY or MM/DD/YYYY
  const usMatch = text.match(/\b(0?[1-9]|1[0-2])[-\/](0?[1-9]|[12]\d|3[01])[-\/](20\d{2})\b/);
  if (usMatch) {
    const month = usMatch[1].padStart(2, '0');
    const day = usMatch[2].padStart(2, '0');
    const year = usMatch[3];
    return `${month}-${day}-${year}`;
  }

  // Format: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/\b(20\d{2})[-\/](0[1-9]|1[0-2])[-\/](0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return `${isoMatch[2]}-${isoMatch[3]}-${isoMatch[1]}`;
  }

  // Format: Month DD, YYYY
  const wordMatch = text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/i);
  if (wordMatch) {
    const months: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    const mStr = months[wordMatch[1].slice(0, 3).toLowerCase()];
    const dStr = wordMatch[2].padStart(2, '0');
    const yStr = wordMatch[3];
    if (mStr) return `${mStr}-${dStr}-${yStr}`;
  }

  return undefined;
}

export function detectDisciplineFromText(text: string): Discipline {
  const upper = text.toUpperCase();
  if (upper.includes('SLP') || upper.includes('SPEECH')) return 'Speech';
  if (upper.includes('OT') || upper.includes('OCCUPATIONAL')) return 'OT';
  return 'ABA';
}

export async function parseDocxReportFile(file: File): Promise<DocxParseResult> {
  const arrayBuffer = await file.arrayBuffer();

  // 1. Extract HTML to retain table structure and headings
  const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
  const rawTextResult = await mammoth.extractRawText({ arrayBuffer });

  const rawHtml = htmlResult.value || '';
  const rawText = rawTextResult.value || '';

  const headings: string[] = [];
  const records: ExtractedDocxRecord[] = [];

  // Parse using browser DOMParser
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  // Collect headings
  doc.querySelectorAll('h1, h2, h3, h4').forEach((el) => {
    const txt = el.textContent?.trim();
    if (txt) headings.push(txt);
  });

  // Extract from HTML tables if present
  const tables = doc.querySelectorAll('table');
  if (tables.length > 0) {
    tables.forEach((table) => {
      const rows = Array.from(table.querySelectorAll('tr'));
      if (rows.length < 2) return;

      const headerCells = Array.from(rows[0].querySelectorAll('th, td')).map((c) =>
        (c.textContent || '').trim().toLowerCase()
      );

      for (let i = 1; i < rows.length; i++) {
        const cells = Array.from(rows[i].querySelectorAll('td')).map((c) =>
          (c.textContent || '').trim()
        );
        if (cells.every((c) => !c)) continue;

        let clinicianName = '';
        let payerName = '';
        let effectiveDate: string | undefined;
        let recredentialingDate: string | undefined;
        let status = '';
        let commentsText = '';
        let entityName = '';

        headerCells.forEach((header, colIdx) => {
          const val = cells[colIdx] || '';
          if (!val) return;

          if (header.includes('clinician') || header.includes('provider') || header.includes('staff') || header.includes('name')) {
            clinicianName = val;
          } else if (header.includes('payer') || header.includes('insurance') || header.includes('network') || header.includes('plan')) {
            payerName = val;
          } else if (header.includes('recred') || header.includes('recredentialing')) {
            recredentialingDate = extractCleanDate(val);
          } else if (header.includes('effective') || header.includes('approval date') || header.includes('start')) {
            effectiveDate = extractCleanDate(val);
          } else if (header.includes('status') || header.includes('stage') || header.includes('state')) {
            status = val;
          } else if (header.includes('note') || header.includes('comment') || header.includes('narrative') || header.includes('update')) {
            commentsText = val;
          } else if (header.includes('entity') || header.includes('organization') || header.includes('group')) {
            entityName = val;
          }
        });

        // Fallbacks if columns weren't named standard
        if (!clinicianName && cells[0]) clinicianName = cells[0];
        if (!payerName && cells[1]) payerName = cells[1];
        if (!status && cells[2]) status = cells[2];

        if (clinicianName || payerName) {
          const comments: string[] = [];
          if (commentsText) comments.push(commentsText);

          // Classify comment type
          let commentType: 'General' | 'Payer' | 'Clinician' | 'Escalation' = 'General';
          const lowerC = commentsText.toLowerCase();
          if (lowerC.includes('escalat') || lowerC.includes('urgent') || lowerC.includes('overdue')) {
            commentType = 'Escalation';
          } else if (lowerC.includes('payer') || lowerC.includes('portal') || lowerC.includes('representative')) {
            commentType = 'Payer';
          } else if (lowerC.includes('clinician') || lowerC.includes('signature') || lowerC.includes('license')) {
            commentType = 'Clinician';
          }

          records.push({
            clinicianName: clinicianName || 'Unassigned Clinician',
            payerName: payerName || 'Commercial Payer',
            entityName: entityName || undefined,
            effectiveDate,
            recredentialingDate,
            extractedStatus: status || 'Application Submitted',
            standardizedStage: mapTextToStandardStage(status || commentsText),
            comments,
            commentType,
            sourceText: cells.join(' | '),
            confidence: effectiveDate && clinicianName ? 0.95 : 0.8,
          });
        }
      }
    });
  }

  // If table parser yielded nothing or fewer than paragraphs, extract narrative items
  if (records.length === 0) {
    const paragraphs = rawText.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 15);
    paragraphs.forEach((p) => {
      const effDate = extractCleanDate(p);
      const stage = mapTextToStandardStage(p);
      
      // Look for clinician name e.g. "Jane Doe" or "Dr. Smith"
      const nameMatch = p.match(/(?:Dr\.\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})/);
      const payerMatch = p.match(/\b(Aetna|Blue Shield|Anthem|Kaiser|Cigna|Optum|UnitedHealthcare|Magellan|Health Net|Molina|Medi-Cal|PAVE|Partnership)\b/i);

      if (nameMatch || payerMatch || effDate) {
        records.push({
          clinicianName: nameMatch ? nameMatch[1] : 'Clinician Review',
          payerName: payerMatch ? payerMatch[1] : 'Insurance Network',
          effectiveDate: effDate,
          extractedStatus: stage,
          standardizedStage: stage,
          comments: [p],
          commentType: p.toLowerCase().includes('escalat') ? 'Escalation' : 'General',
          sourceText: p,
          confidence: 0.75,
        });
      }
    });
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    extractedAt: new Date().toISOString(),
    records,
    headings,
    rawTextPreview: rawText.slice(0, 1500),
    stats: {
      totalItems: records.length,
      effectiveDatesFound: records.filter((r) => Boolean(r.effectiveDate)).length,
      statusesDetected: records.length,
      commentsCount: records.reduce((acc, r) => acc + r.comments.length, 0),
    },
  };
}
