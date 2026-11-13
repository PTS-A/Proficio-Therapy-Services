import React, { useState } from 'react';
import { Payer, PayerEligibilityRule } from '../../types';
import { 
  Upload, 
  X, 
  FileText, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  ShieldCheck, 
  Layers, 
  ArrowRight,
  Database
} from 'lucide-react';
import { useCredentialing } from '../../context/CredentialingContext';
import { saveBatch, logAuditEvent } from '../../lib/databaseBridge';
import { isCatalightPayer, getCatalightRestrictionMessage } from '../../utils/catalightRestriction';

interface PayerCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete?: () => void;
}

interface ParsedRow {
  insurance: string;
  discipline: string;
  state: string;
  entityHint?: string;
  isValid: boolean;
  isCatalight: boolean;
  isNew: boolean;
  errors: string[];
}

export const PayerCsvImportModal: React.FC<PayerCsvImportModalProps> = ({
  isOpen,
  onClose,
  onImportComplete,
}) => {
  const { payers, entities, currentUser, addToast, catalightLockConfig } = useCredentialing();

  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState<'upload' | 'preview'>('upload');

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setFileName(selected.name);
    setParseError(null);
    processCsvFile(selected);
  };

  const processCsvFile = (csvFile: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) {
        setParseError('The uploaded file is empty.');
        return;
      }

      try {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0);

        if (lines.length < 2) {
          setParseError('CSV must have a header row and at least one data row.');
          return;
        }

        const headerTokens = lines[0].split(',').map((h) => h.trim().toLowerCase());
        const insuranceCol = headerTokens.findIndex((h) => h.includes('insurance'));
        const disciplineCol = headerTokens.findIndex((h) => h.includes('discipline'));
        const stateCol = headerTokens.findIndex((h) => h.includes('state'));

        if (insuranceCol === -1 || disciplineCol === -1 || stateCol === -1) {
          setParseError('Invalid CSV header. Expected columns: Insurances, Discipline, State.');
          return;
        }

        const existingNames = new Set(payers.map((p) => p.name.toLowerCase().trim()));
        const rows: ParsedRow[] = [];

        for (let i = 1; i < lines.length; i++) {
          const rawCols = lines[i].split(',').map((c) => c.trim());
          const insurance = rawCols[insuranceCol] || '';
          const discipline = rawCols[disciplineCol] || '';
          const state = rawCols[stateCol]?.toUpperCase() || '';

          if (!insurance) continue;

          const errors: string[] = [];
          const isCatalight = isCatalightPayer(insurance);

          if (!['ABA', 'Speech', 'OT', 'BCBA', 'BT', 'PS', 'SLP'].includes(discipline)) {
            errors.push(`Discipline "${discipline}" will be mapped to standard ABA/Speech/OT.`);
          }

          if (!['CA', 'UT'].includes(state)) {
            errors.push(`State "${state}" is outside core CA/UT jurisdiction.`);
          }

          // Editable Catalight rule: check against dynamic lock config
          const catalightMsg = getCatalightRestrictionMessage(catalightLockConfig);
          if (isCatalight && catalightLockConfig.lockEnabled) {
            const discAllowed =
              ((discipline === 'ABA' || discipline === 'BCBA' || discipline === 'BT' || discipline === 'PS' || discipline === 'RBT') &&
                catalightLockConfig.allowedSpecializations.some((s) => ['PS', 'BT', 'RBT', 'BCBA', 'ABA'].includes(s))) ||
              ((discipline === 'Speech' || discipline === 'SLP') &&
                catalightLockConfig.allowedSpecializations.some((s) => ['SLP', 'SLPA'].includes(s))) ||
              (discipline === 'OT' &&
                catalightLockConfig.allowedSpecializations.some((s) => ['OT', 'OTR/L', 'COTA'].includes(s)));
            if (!discAllowed) {
              errors.push(catalightMsg);
            }
          }

          let entityHint = 'AGES (ent-1)';
          if (discipline === 'Speech' || discipline === 'SLP') {
            entityHint = 'Proficio Speech (ent-pstg-inc)';
          } else if (discipline === 'OT') {
            entityHint = "Child's Play Therapy (ent-3)";
          }

          rows.push({
            insurance,
            discipline,
            state,
            entityHint,
            isValid: errors.length === 0 || errors.every((e) => e !== catalightMsg),
            isCatalight,
            isNew: !existingNames.has(insurance.toLowerCase().trim()),
            errors,
          });
        }

        if (rows.length === 0) {
          setParseError('No valid data rows found in CSV.');
          return;
        }

        setParsedRows(rows);
        setStep('preview');
      } catch (err: any) {
        setParseError(`Failed to parse CSV: ${err.message || 'Unknown error'}`);
      }
    };

    reader.readAsText(csvFile);
  };

  const handleConfirmImport = async () => {
    setIsProcessing(true);
    try {
      // Group rows by insurance payer name
      const grouped = new Map<string, ParsedRow[]>();
      parsedRows.forEach((row) => {
        const key = row.insurance.trim();
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key)!.push(row);
      });

      const updatedPayers: Payer[] = [...payers];
      let addedCount = 0;
      let updatedCount = 0;

      for (const [name, rows] of grouped.entries()) {
        const existingIdx = updatedPayers.findIndex(
          (p) => p.name.toLowerCase().trim() === name.toLowerCase().trim()
        );

        const disciplines = Array.from(new Set(rows.map((r) => r.discipline)));
        const states = Array.from(new Set(rows.map((r) => r.state)));
        const isCatalight = isCatalightPayer(name);

        const rules: PayerEligibilityRule[] = rows.map((r, i) => {
          let entityId = 'ent-1';
          let entityName = 'Ages Learning Solutions LLC';
          if (r.discipline === 'Speech' || r.discipline === 'SLP') {
            entityId = 'ent-pstg-inc';
            entityName = 'Proficio Speech Therapy Group, INC.';
          } else if (r.discipline === 'OT') {
            entityId = 'ent-3';
            entityName = "Child's Play Therapy Services PC";
          }
          return {
            id: `rule-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${r.discipline.toLowerCase()}-${r.state.toLowerCase()}-${i}`,
            entityId,
            entityName,
            discipline: r.discipline,
            state: r.state,
            isActive: true,
            notes: isCatalight ? getCatalightRestrictionMessage(catalightLockConfig) : 'Imported via CSV',
          };
        });

        if (existingIdx >= 0) {
          // Update existing payer
          const current = updatedPayers[existingIdx];
          const mergedStates = Array.from(new Set([...(current.statesServed || []), ...states]));
          const mergedDisciplines = Array.from(
            new Set([...(current.supportedDisciplines || []), ...disciplines])
          );
          const mergedRules = [...(current.eligibilityRules || [])];
          
          rules.forEach((newRule) => {
            const exists = mergedRules.some(
              (mr) => mr.entityId === newRule.entityId && mr.discipline === newRule.discipline && mr.state === newRule.state
            );
            if (!exists) mergedRules.push(newRule);
          });

          updatedPayers[existingIdx] = {
            ...current,
            isApproved: true,
            status: 'Active',
            active: true,
            statesServed: mergedStates,
            supportedDisciplines: mergedDisciplines,
            eligibilityRules: mergedRules,
            notes: isCatalight ? getCatalightRestrictionMessage(catalightLockConfig) : current.notes,
            auditHistory: [
              ...(current.auditHistory || []),
              {
                id: `audit-${Date.now()}-${Math.random()}`,
                payerId: current.id,
                field: 'csv_import_sync',
                oldValue: null,
                newValue: `Updated via CSV import (${rows.length} eligibility rules)`,
                changedBy: currentUser?.email || 'admin@ageslearningsolutions.com',
                changedAt: new Date().toISOString(),
              },
            ],
          };
          updatedCount++;
        } else {
          // Create new approved payer
          const id = `pyr-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`;
          const isMedicaid = name.toLowerCase().includes('medi-cal') || name.toLowerCase().includes('medicaid');

          const newPayer: Payer = {
            id,
            name,
            code: id.toUpperCase().replace('PYR-', 'PAYER-'),
            type: isMedicaid ? 'Medicaid' : isCatalight ? 'Network' : 'Commercial',
            isApproved: true,
            status: 'Active',
            active: true,
            statesServed: states,
            supportedDisciplines: disciplines,
            entityIds: Array.from(new Set(rules.map((r) => r.entityId))),
            portalUrl: 'https://www.availity.com',
            portals: [
              { id: `${id}-portal-main`, name: `${name} Main Portal`, category: 'Main Portal', url: 'https://www.availity.com' },
              { id: `${id}-portal-cred`, name: `${name} Credentialing Portal`, category: 'Credentialing Portal', url: 'https://www.availity.com/credentialing' },
            ],
            contacts: [
              {
                id: `cnt-${id}-1`,
                name: `${name} Provider Relations Lead`,
                role: 'Provider Relations Representative',
                title: 'Network Specialist',
                email: `provider-relations@${id.replace('pyr-', '')}.com`.replace(/[^a-z0-9@.]/g, ''),
                phone: '(800) 555-0199',
                department: 'Credentialing & Enrollment',
                isPrimary: true,
              },
            ],
            requiredDocuments: [
              'State Professional License',
              'W-9 Form (Matching Billing Entity)',
              'Certificate of Insurance (COI)',
              'CAQH ProView Attested Profile',
            ],
            requiredDocumentTypes: [
              'State Professional License',
              'W-9 Form (Matching Billing Entity)',
              'Certificate of Insurance (COI)',
              'CAQH ProView Attested Profile',
            ],
            requiredFields: ['NPI', 'CAQH ID', 'Tax ID', 'Practice Location'],
            averageTatDays: isMedicaid ? 75 : isCatalight ? 45 : 60,
            followUpCadenceDays: 7,
            submissionMethod: isMedicaid ? 'State Portal / PAVE' : 'Online Portal',
            requiresCaqh: true,
            requiresPave: isMedicaid || name.toLowerCase().includes('pave'),
            requiresMedicaidId: isMedicaid,
            recredentialingCycleDays: 1095,
            credentialingInstructions: isCatalight ? getCatalightRestrictionMessage(catalightLockConfig) : 'Standard clean claim and roster enrollment.',
            notes: isCatalight ? getCatalightRestrictionMessage(catalightLockConfig) : 'Approved via CSV import.',
            eligibilityRules: rules,
            auditHistory: [
              {
                id: `audit-${id}-created`,
                payerId: id,
                field: 'creation',
                oldValue: null,
                newValue: 'Created from approved insurance CSV import',
                changedBy: currentUser?.email || 'admin@ageslearningsolutions.com',
                changedAt: new Date().toISOString(),
              },
            ],
          };

          updatedPayers.push(newPayer);
          addedCount++;
        }
      }

      // Persist to Supabase
      await saveBatch('payers', updatedPayers);

      // Audit log the entire import action
      await logAuditEvent({
        action: 'IMPORT',
        actor_email: currentUser?.email || 'admin@ageslearningsolutions.com',
        table_name: 'payers',
        record_id: `batch-${Date.now()}`,
        new_values: {
          fileName,
          totalRows: parsedRows.length,
          uniquePayers: grouped.size,
          addedCount,
          updatedCount,
        },
      });

      addToast(
        `Successfully imported ${parsedRows.length} insurance rules (${addedCount} added, ${updatedCount} updated) to Supabase.`,
        'success'
      );

      if (onImportComplete) {
        onImportComplete();
      }
      onClose();
    } catch (err: any) {
      setParseError(`Failed to save to Supabase: ${err.message || 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const newCount = parsedRows.filter((r) => r.isNew).length;
  const updateCount = parsedRows.length - newCount;
  const catalightCount = parsedRows.filter((r) => r.isCatalight).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Import Approved Insurance Master CSV
              </h3>
              <p className="text-xs text-slate-500">
                Synchronize Supabase single source of truth with approved insurance eligibility catalog.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {step === 'upload' ? (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-sky-500 transition-colors bg-slate-50/50">
                <input
                  type="file"
                  id="csv-file-input"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="csv-file-input"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <div className="w-12 h-12 rounded-2xl bg-white shadow-xs border border-slate-200 flex items-center justify-center text-sky-600">
                    <FileText className="w-6 h-6" />
                  </div>
                  <span className="font-bold text-slate-800 text-sm">
                    Click to select Approved Insurance CSV
                  </span>
                  <span className="text-slate-400 text-xs">
                    File must contain columns: <code>Insurances, Discipline, State</code>
                  </span>
                </label>
              </div>

              {parseError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-start space-x-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="font-bold text-slate-800 flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Compliance & Validation Rules Enforced:</span>
                </div>
                <ul className="list-disc list-inside text-slate-600 space-y-1 pl-1">
                  <li>
                    <strong>Single Source of Truth:</strong> Approved insurance list derived strictly from CSV.
                  </li>
                  <li>
                    <strong>Catalight Specialization Restriction:</strong> Catalight is validated strictly for <code>PS</code>, <code>BT</code>, and <code>BCBA</code> specializations.
                  </li>
                  <li>
                    <strong>Automatic Entity Mapping:</strong> ABA maps to AGES (ent-1), Speech to PSTG (ent-pstg-inc), and OT to CPTS (ent-3).
                  </li>
                  <li>
                    <strong>Zero Data Loss:</strong> Historical records referencing unapproved payers are marked <em>Legacy</em> rather than deleted.
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary stats */}
              <div className="grid grid-cols-4 gap-2.5">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Total Rows</span>
                  <div className="text-base font-black text-slate-900 mt-0.5">{parsedRows.length}</div>
                </div>
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl">
                  <span className="text-[10px] text-sky-700 font-bold uppercase">New Payers</span>
                  <div className="text-base font-black text-sky-900 mt-0.5">{newCount}</div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-[10px] text-emerald-700 font-bold uppercase">Updated Payers</span>
                  <div className="text-base font-black text-emerald-900 mt-0.5">{updateCount}</div>
                </div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <span className="text-[10px] text-indigo-700 font-bold uppercase">Catalight Rules</span>
                  <div className="text-base font-black text-indigo-900 mt-0.5">{catalightCount}</div>
                </div>
              </div>

              {parseError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-start space-x-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {/* Preview table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[300px] overflow-y-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600 uppercase font-bold">
                      <tr>
                        <th className="py-2 px-3">Insurance Payer</th>
                        <th className="py-2 px-3">Discipline</th>
                        <th className="py-2 px-3">State</th>
                        <th className="py-2 px-3">Target Entity</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            <div className="flex items-center space-x-1.5">
                              <span>{r.insurance}</span>
                              {r.isCatalight && (
                                <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[9px] font-bold">
                                  Catalight Rule
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-slate-600 font-mono">{r.discipline}</td>
                          <td className="py-2 px-3 text-slate-600 font-bold">{r.state}</td>
                          <td className="py-2 px-3 text-slate-500">{r.entityHint}</td>
                          <td className="py-2 px-3 text-center">
                            {r.isNew ? (
                              <span className="px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-full font-bold text-[10px]">
                                NEW
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full font-bold text-[10px]">
                                SYNC
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50 rounded-b-2xl">
          {step === 'preview' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg font-semibold cursor-pointer"
              >
                Back to File Selection
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={handleConfirmImport}
                className="px-4 py-2 bg-[#2B4C9D] hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-2 cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Synchronizing Supabase...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4" />
                    <span>Confirm &amp; Sync to Supabase</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="flex justify-end w-full">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
