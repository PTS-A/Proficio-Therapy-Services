/**
 * CREDORA — Free Open-Source Export Builders (PDF, PNG Image, Word .doc)
 * Uses already-installed jsPDF / jspdf-autotable + native Canvas SVG rasterization
 * + HTML-compatible Word MIME export. Zero paid services or extra dependencies.
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PeriodAnalyticsResult } from './aiAnalyticsEngine';

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports a structured executive PDF for either the Infographic Page or AI Report Maker.
 */
export function exportAnalyticsToPdf(
  result: PeriodAnalyticsResult,
  title: string,
  kind: 'infographic' | 'ai_report'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 48;

  // Header band
  doc.setFillColor(43, 76, 157);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(title || (kind === 'infographic' ? 'CREDORA AI Infographic Briefing' : 'CREDORA AI Executive Report'), margin, 38);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Reporting Period: ${result.bounds.label}   |   Generated: ${new Date(result.generatedAt).toLocaleString()}`, margin, 58);

  y = 108;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Executive Summary', margin, y);
  y += 16;

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  const summaryText = kind === 'infographic' ? result.infographicSummary : result.executiveSummary;
  const summaryLines = doc.splitTextToSize(summaryText, pageWidth - margin * 2);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 13 + 16;

  // Insurance Credentialing Roster Table (for Reports)
  if (kind === 'ai_report' && result.insuranceRoster.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Insurance Payer', 'Total', 'Approved / Effective', 'Pending / In Progress', 'Overdue']],
      body: result.insuranceRoster.map((r) => [
        r.payerName,
        String(r.totalStaff),
        r.approvedStaff.join(', ') || '—',
        r.pendingStaff.join(', ') || '—',
        r.overdueStaff.join(', ') || '—',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8.5 },
      styles: { fontSize: 7.5, cellPadding: 5, valign: 'top' },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 20;
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Metric', 'Value', 'Metric', 'Value']],
      body: [
        ['Notes + Comments', String(result.kpis.totalNotes + result.kpis.totalComments), 'Tracked Records', String(result.kpis.activeRecords)],
        ['Staff Comments', String(result.kpis.totalComments), 'Approved / Effective', String(result.kpis.approvedRecords)],
        ['Total Notes', String(result.kpis.totalNotes), 'Overdue Records', String(result.kpis.overdueRecords)],
        ['Pending / Overdue Notes', `${result.kpis.pendingNotes} / ${result.kpis.overdueNotes}`, 'Avg Cycle Time', `${result.kpis.avgCycleDays} days`],
      ],
      theme: 'grid',
      headStyles: { fillColor: [43, 76, 157], fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 6 },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 20;
  }

  const addBulletSection = (heading: string, items: string[]) => {
    if (!items.length) return;
    if (y > 700) {
      doc.addPage();
      y = 48;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(heading, margin, y);
    y += 14;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    for (const item of items) {
      const lines = doc.splitTextToSize(`• ${item}`, pageWidth - margin * 2 - 8);
      if (y + lines.length * 12 > 790) {
        doc.addPage();
        y = 48;
      }
      doc.text(lines, margin + 4, y);
      y += lines.length * 12 + 4;
    }
    y += 10;
  };

  addBulletSection('Key Findings & Observations', kind === 'ai_report' ? result.keyFindings : result.observations);
  addBulletSection('Bottlenecks Identified', result.bottlenecks);
  addBulletSection('Achievements & Completed Work', result.achievements);
  addBulletSection('Recommendations', result.recommendations);

  // Breakdown tables
  const addBreakdownTable = (heading: string, rows: Array<{ name: string; count: number; sharePct: number }>) => {
    if (!rows.length) return;
    if (y > 650) {
      doc.addPage();
      y = 48;
    }
    autoTable(doc, {
      startY: y,
      head: [[heading, 'Count', 'Share']],
      body: rows.map((r) => [r.name, String(r.count), `${r.sharePct}%`]),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 5 },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 18;
  };

  addBreakdownTable('Entity-Wise Breakdown', result.breakdowns.byEntity);
  addBreakdownTable('Insurance Payer Breakdown', result.breakdowns.byPayer);
  addBreakdownTable('Employee-Wise Activity', result.breakdowns.byEmployee);
  addBreakdownTable('Recurring Issue Themes', result.recurringIssues.map((r) => ({ name: `${r.theme} (${r.severity})`, count: r.count, sharePct: 0 })));

  const safeSlug = `${kind}_${result.bounds.startKey}_${result.bounds.endKey}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`CREDORA_${safeSlug}.pdf`);
}

/**
 * Exports a Word-compatible .doc document with structured tables and escaped HTML.
 */
export function exportAnalyticsToWord(result: PeriodAnalyticsResult, title: string): void {
  const listHtml = (items: string[]) =>
    items.map((i) => `<li style="margin-bottom:4px;">${escapeHtml(i)}</li>`).join('');

  const tableHtml = (heading: string, rows: Array<{ name: string; count: number; sharePct: number }>) => {
    if (!rows.length) return '';
    return `
      <h3 style="color:#1e293b;margin-top:20px;margin-bottom:8px;">${escapeHtml(heading)}</h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#2B4C9D;color:#ffffff;">
            <th style="padding:8px;border:1px solid #cbd5e1;text-align:left;">Name</th>
            <th style="padding:8px;border:1px solid #cbd5e1;text-align:right;">Count</th>
            <th style="padding:8px;border:1px solid #cbd5e1;text-align:right;">Share</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r, idx) => `
            <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              <td style="padding:7px;border:1px solid #cbd5e1;">${escapeHtml(r.name)}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;">${r.count}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;">${r.sharePct}%</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  };

  const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; color: #0f172a; line-height: 1.5; margin: 36px; }
    h1 { color: #2B4C9D; border-bottom: 2px solid #2B4C9D; padding-bottom: 6px; }
    h2 { color: #1e293b; margin-top: 22px; }
    .meta { color: #64748b; font-size: 12px; margin-bottom: 18px; }
    .kpi td { border: 1px solid #cbd5e1; padding: 10px; text-align: center; background: #f8fafc; }
    .kpi strong { font-size: 18px; color: #2B4C9D; display: block; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">Reporting Period: <strong>${escapeHtml(result.bounds.label)}</strong> | Generated: ${escapeHtml(new Date(result.generatedAt).toLocaleString())}</p>

  <h2>Executive Summary (Insurance &amp; Clinical Staff)</h2>
  <p>${escapeHtml(result.executiveSummary)}</p>

  ${
    result.insuranceRoster.length > 0
      ? `<h2>Insurance Credentialing Roster — Clinical Staff by Payer</h2>
         <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:18px;">
           <thead>
             <tr style="background:#0f172a;color:#ffffff;">
               <th style="padding:7px;border:1px solid #cbd5e1;text-align:left;">Insurance Payer</th>
               <th style="padding:7px;border:1px solid #cbd5e1;text-align:right;">Total</th>
               <th style="padding:7px;border:1px solid #cbd5e1;text-align:left;">Approved / Effective</th>
               <th style="padding:7px;border:1px solid #cbd5e1;text-align:left;">Pending / In Progress</th>
               <th style="padding:7px;border:1px solid #cbd5e1;text-align:left;">Overdue</th>
             </tr>
           </thead>
           <tbody>
             ${result.insuranceRoster
               .map(
                 (r, idx) => `
               <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};vertical-align:top;">
                 <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;">${escapeHtml(r.payerName)}</td>
                 <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;">${r.totalStaff}</td>
                 <td style="padding:6px;border:1px solid #cbd5e1;color:#065f46;">${escapeHtml(r.approvedStaff.join(', ') || '—')}</td>
                 <td style="padding:6px;border:1px solid #cbd5e1;color:#92400e;">${escapeHtml(r.pendingStaff.join(', ') || '—')}</td>
                 <td style="padding:6px;border:1px solid #cbd5e1;color:#be123c;">${escapeHtml(r.overdueStaff.join(', ') || '—')}</td>
               </tr>`
               )
               .join('')}
           </tbody>
         </table>`
      : ''
  }

  <table class="kpi" style="width:100%;border-collapse:collapse;margin:16px 0;">
    <tr>
      <td><strong>${result.kpis.totalActivities}</strong>Total Activities</td>
      <td><strong>${result.kpis.totalComments}</strong>Comments Logged</td>
      <td><strong>${result.kpis.activeRecords}</strong>Tracked Records</td>
      <td><strong>${result.kpis.approvedRecords}</strong>Approved / Effective</td>
      <td><strong>${result.kpis.overdueRecords}</strong>Overdue Records</td>
    </tr>
  </table>

  <h2>Key Findings</h2>
  <ul>${listHtml(result.keyFindings)}</ul>

  <h2>Bottlenecks &amp; Recurring Issues</h2>
  <ul>${listHtml(result.bottlenecks)}</ul>
  ${
    result.recurringIssues.length
      ? `<ul>${result.recurringIssues
          .map((i) => `<li><strong>${escapeHtml(i.theme)}</strong> (${escapeHtml(i.severity)}) — ${i.count} reference(s)</li>`)
          .join('')}</ul>`
      : ''
  }

  <h2>Operational Observations</h2>
  <ul>${listHtml(result.observations)}</ul>

  <h2>Achievements</h2>
  <ul>${listHtml(result.achievements)}</ul>

  <h2>Recommendations</h2>
  <ul>${listHtml(result.recommendations)}</ul>

  ${tableHtml('Entity-Wise Breakdown', result.breakdowns.byEntity)}
  ${tableHtml('Insurance Payer Breakdown', result.breakdowns.byPayer)}
  ${tableHtml('Employee-Wise Activity', result.breakdowns.byEmployee)}
  ${tableHtml('Designation Distribution', result.breakdowns.byDesignation)}
</body>
</html>`;

  const blob = new Blob([docHtml], { type: 'application/msword;charset=utf-8' });
  const safeSlug = `${result.bounds.startKey}_${result.bounds.endKey}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  downloadBlob(blob, `CREDORA_AI_Report_${safeSlug}.doc`);
}

/**
 * Generates and downloads a crisp high-resolution PNG Infographic summary card
 * rendered via native HTML5 Canvas (zero paid dependencies, zero cross-origin taint).
 */
export function exportInfographicToPng(result: PeriodAnalyticsResult, title: string): void {
  const width = 1200;
  const height = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = '#2B4C9D';
  ctx.fillRect(0, 0, width, 128);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(title || 'CREDORA AI Infographic Summary', 48, 60);
  ctx.fillStyle = '#DBEAFE';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Period: ${result.bounds.label}   •   Generated: ${new Date(result.generatedAt).toLocaleString()}`, 48, 96);

  // KPI strip
  const kpis = [
    { label: 'Notes + Comments', value: String(result.kpis.totalNotes + result.kpis.totalComments), color: '#4F46E5' },
    { label: 'Staff Comments', value: String(result.kpis.totalComments), color: '#0284C7' },
    { label: 'Notes (Done)', value: `${result.kpis.totalNotes} (${result.kpis.completedNotes})`, color: '#10B981' },
    { label: 'Approved', value: String(result.kpis.approvedRecords), color: '#0D9488' },
    { label: 'Overdue', value: String(result.kpis.overdueRecords), color: '#E11D48' },
  ];
  const cardW = (width - 96 - 64) / 5;
  kpis.forEach((k, idx) => {
    const x = 48 + idx * (cardW + 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, 156, cardW, 108);
    ctx.strokeRect(x, 156, cardW, 108);
    ctx.fillStyle = k.color;
    ctx.fillRect(x, 156, cardW, 5);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.value, x + 18, 212);
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.label.toUpperCase(), x + 18, 240);
  });

  // Executive Summary Card
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.fillRect(48, 288, width - 96, 130);
  ctx.strokeRect(48, 288, width - 96, 130);
  ctx.fillStyle = '#2B4C9D';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('EXECUTIVE SUMMARY', 72, 320);

  ctx.fillStyle = '#334155';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  const words = result.infographicSummary.split(' ');
  let line = '';
  let ly = 348;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width - 144) {
      ctx.fillText(line, 72, ly);
      line = w;
      ly += 22;
      if (ly > 400) break;
    } else {
      line = test;
    }
  }
  if (line && ly <= 405) ctx.fillText(line, 72, ly);

  // Horizontal Bar Charts: Entity & Payer
  const drawBars = (x: number, yStart: number, boxW: number, heading: string, rows: Array<{ name: string; count: number; sharePct: number }>, color: string) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.fillRect(x, yStart, boxW, 270);
    ctx.strokeRect(x, yStart, boxW, 270);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(heading, x + 22, yStart + 32);

    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    rows.slice(0, 5).forEach((r, i) => {
      const ry = yStart + 62 + i * 38;
      const label = r.name.length > 26 ? `${r.name.slice(0, 24)}…` : r.name;
      ctx.fillStyle = '#334155';
      ctx.font = '13px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, x + 22, ry + 14);
      const barMaxW = boxW - 240;
      const barW = Math.max(6, (r.count / maxCount) * barMaxW);
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(x + 200, ry + 2, barMaxW, 16);
      ctx.fillStyle = color;
      ctx.fillRect(x + 200, ry + 2, barW, 16);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(String(r.count), x + 200 + barMaxW + 8, ry + 14);
    });
  };

  drawBars(48, 444, 540, 'ENTITY-WISE BREAKDOWN', result.breakdowns.byEntity, '#2B4C9D');
  drawBars(612, 444, 540, 'INSURANCE PAYER BREAKDOWN', result.breakdowns.byPayer, '#0284C7');

  // Bottom Highlights: Bottlenecks & Achievements
  const drawBullets = (x: number, yStart: number, boxW: number, heading: string, items: string[], accent: string) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.fillRect(x, yStart, boxW, 250);
    ctx.strokeRect(x, yStart, boxW, 250);
    ctx.fillStyle = accent;
    ctx.fillRect(x, yStart, 6, 250);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(heading, x + 24, yStart + 32);

    ctx.fillStyle = '#334155';
    ctx.font = '13.5px system-ui, -apple-system, sans-serif';
    let by = yStart + 62;
    for (const item of items.slice(0, 4)) {
      const ws = `• ${item}`.split(' ');
      let l = '';
      for (const w of ws) {
        const t = l ? `${l} ${w}` : w;
        if (ctx.measureText(t).width > boxW - 48) {
          ctx.fillText(l, x + 24, by);
          l = `  ${w}`;
          by += 18;
          if (by > yStart + 228) break;
        } else {
          l = t;
        }
      }
      if (l && by <= yStart + 228) {
        ctx.fillText(l, x + 24, by);
        by += 26;
      }
    }
  };

  drawBullets(48, 740, 540, 'BOTTLENECKS & WATCH ITEMS', result.bottlenecks, '#D97706');
  drawBullets(612, 740, 540, 'ACHIEVEMENTS & RECOMMENDATIONS', [...result.achievements.slice(0, 2), ...result.recommendations.slice(0, 2)], '#16A34A');

  canvas.toBlob((blob) => {
    if (!blob) return;
    const safeSlug = `${result.bounds.startKey}_${result.bounds.endKey}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadBlob(blob, `CREDORA_Infographic_${safeSlug}.png`);
  }, 'image/png');
}
