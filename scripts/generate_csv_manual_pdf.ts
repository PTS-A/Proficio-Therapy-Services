import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

const outPath = path.resolve('docs/CRED_SOFT_CLINICAL_STAFF_CSV_IMPORT_MANUAL.pdf');
const doc = new PDFDocument({ margin: 40, size: 'A4' });
const stream = fs.createWriteStream(outPath);
doc.pipe(stream);

// Primary Header
doc.rect(40, 40, 515, 65).fill('#1E3A8A');
doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('CRED SOFT - Clinical Staff CSV Intake Manual', 55, 52);
doc.fontSize(10).font('Helvetica').text("Proficio Therapy Services • AGES Learning Solutions • PSTG • Child's Play", 55, 75);
doc.fontSize(8).text('Document Reference: CS-CSV-MANUAL-2026 • Automated Batch Ingestion Specification', 55, 88);

doc.moveDown(3);
doc.fillColor('#0F172A').fontSize(14).font('Helvetica-Bold').text('1. Executive Overview & Purpose', 40, 125);
doc.fontSize(9.5).font('Helvetica').fillColor('#334155').text(
  'This manual defines the authoritative CSV roster specifications for onboarding, synchronizing, and batch updating clinical personnel into CRED SOFT. Upon upload via Clinical Staff Hub -> AI Smart Intake & CSV Import, records are automatically mapped, validated against National Provider Identifier (NPI) registry rules, linked to operating entities, and synced across Total Clinical Staff, Dashboards, Staff Trackers, and Payer Matrices.',
  40, 145, { width: 515, lineGap: 3 }
);

doc.moveDown(1.5);
doc.fillColor('#0F172A').fontSize(14).font('Helvetica-Bold').text('2. Mandatory & Optional CSV Column Specifications');
doc.moveDown(0.5);

const headers = [
  { name: 'First Name', req: 'Required', desc: 'Clinician legal first name (e.g. Sarah)' },
  { name: 'Last Name', req: 'Required', desc: 'Clinician legal last name (e.g. Jenkins)' },
  { name: 'Discipline', req: 'Required', desc: 'BCBA, BT, RBT, PS, SLP, or OT' },
  { name: 'NPI', req: 'Conditional', desc: '10-digit NPI. Mandatory for BCBA/SLP/OT; Optional for BTs' },
  { name: 'Legal Entity', req: 'Required', desc: "AGES Learning Solutions, PSTG Inc, or Child's Play Therapy" },
  { name: 'Clinic Location', req: 'Required', desc: 'Physical facility/clinic name or address' },
  { name: 'State', req: 'Required', desc: 'Primary operating state: CA or UT' },
  { name: 'Email Address', req: 'Required', desc: 'Work or professional contact email' },
  { name: 'License #', req: 'Optional', desc: 'State medical/behavioral license identifier' },
  { name: 'CAQH ProView ID', req: 'Optional', desc: '8-digit CAQH ID for commercial panel rosters' },
  { name: 'Employment Status', req: 'Optional', desc: 'Active, Part-time, Full-time, or On Leave' }
];

let y = doc.y + 5;
// Table Header
doc.rect(40, y, 515, 20).fill('#2B4C9D');
doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
doc.text('Column Header', 45, y + 5);
doc.text('Requirement', 170, y + 5);
doc.text('Description & Validation Rules', 250, y + 5);

y += 20;
doc.font('Helvetica').fontSize(8.5);

headers.forEach((h, i) => {
  const rowBg = i % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
  doc.rect(40, y, 515, 18).fill(rowBg);
  doc.fillColor('#0F172A').font('Helvetica-Bold').text(h.name, 45, y + 4);
  const reqColor = h.req === 'Required' ? '#DC2626' : h.req === 'Conditional' ? '#D97706' : '#64748B';
  doc.fillColor(reqColor).font('Helvetica-Bold').text(h.req, 170, y + 4);
  doc.fillColor('#334155').font('Helvetica').text(h.desc, 250, y + 4, { width: 300 });
  y += 18;
});

doc.y = y + 15;
doc.fillColor('#0F172A').fontSize(14).font('Helvetica-Bold').text('3. Key Business Rules & Exemptions');
doc.fontSize(9.5).font('Helvetica').fillColor('#334155');
doc.moveDown(0.4);
doc.text('• NPI Exemption for Behavior Technicians (BT): Entry-level Behavior Technicians do not require an Individual NPI. They bill incident-to under supervising BCBA NPIs.', { indent: 10 });
doc.moveDown(0.3);
doc.text('• Deprecated Categories: ASRPT is an obsolete legacy category and must never be used as a discipline or category.', { indent: 10 });
doc.moveDown(0.3);
doc.text('• Shared Clinics: Clinics can be shared across multiple entities via the clinic_entity_locations junction table.', { indent: 10 });
doc.moveDown(0.3);
doc.text('• Effective Date Integrity: The parser records only extracted real dates (YYYY-MM-DD), never the date of upload.', { indent: 10 });

doc.moveDown(1.5);
doc.fillColor('#0F172A').fontSize(14).font('Helvetica-Bold').text('4. Sample Non-Confidential CSV Rows');
doc.fontSize(8.5).font('Courier').fillColor('#1E293B');
doc.moveDown(0.4);

const sampleCsv = 
  'First Name,Last Name,Discipline,NPI,Legal Entity,Clinic Location,State,Email Address\n' +
  'Sarah,Jenkins,BCBA,1982736450,AGES Learning Solutions,San Jose Clinic,CA,sjenkins@ageslearning.com\n' +
  'Michael,Chang,SLP,1849203912,Proficio Speech Group,Salt Lake Clinic,UT,mchang@proficiospeech.com\n' +
  "David,Rodriguez,BT,,Child's Play Therapy,Pleasanton Clinic,CA,drodriguez@childsplay.com\n" +
  "Emily,Watson,OT,1592837401,Child's Play Therapy,San Jose Clinic,CA,ewatson@childsplay.com";

doc.rect(40, doc.y, 515, 65).fill('#F1F5F9');
doc.fillColor('#0F172A').text(sampleCsv, 48, doc.y + 6, { lineGap: 3 });

doc.end();
stream.on('finish', () => {
  console.log('Successfully generated docs/CRED_SOFT_CLINICAL_STAFF_CSV_IMPORT_MANUAL.pdf');
});
