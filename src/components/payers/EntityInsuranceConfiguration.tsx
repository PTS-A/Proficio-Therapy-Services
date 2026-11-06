import React, { useState, useMemo, useEffect } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { 
  Building2, 
  Search, 
  Check, 
  CheckSquare, 
  Square, 
  Save, 
  RotateCcw, 
  Layers, 
  ShieldCheck, 
  AlertCircle,
  HelpCircle,
  Sparkles,
  Filter
} from 'lucide-react';
import { AUTHORITATIVE_INSURANCE_ELIGIBILITY } from '../../data/insuranceEligibilityData';
import { safeStorage } from '../../utils/safeStorage';
import { AnimatedSuccessModal } from '../common/AnimatedSuccessModal';

export const EntityInsuranceConfiguration: React.FC = () => {
  const { 
    entities, 
    payers, 
    updateEntity, 
    addToast 
  } = useCredentialing();

  const [selectedEntityId, setSelectedEntityId] = useState<string>(() => {
    return entities[0]?.id || 'ent-1';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState<'ALL' | 'CA' | 'UT'>('ALL');
  const [selectedDiscipline, setSelectedDiscipline] = useState<'ALL' | 'ABA' | 'Speech' | 'OT'>('ALL');
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successDetails, setSuccessDetails] = useState({ title: '', message: '' });

  // Entity-to-Payer ID assignments stored in safeStorage / entity state
  const [entityPayerMap, setEntityPayerMap] = useState<Record<string, string[]>>(() => {
    try {
      const saved = safeStorage.getItem('cred_entity_payer_assignments');
      if (saved) return JSON.parse(saved);
    } catch {}

    // Default initialization based on authoritative eligibility
    const initialMap: Record<string, string[]> = {};
    entities.forEach((ent) => {
      const entName = (ent.dba || ent.legalName || '').toLowerCase();
      let hint: 'AGES' | 'PSTG' | 'CPTS' = 'AGES';
      if (entName.includes('speech') || entName.includes('pstg')) hint = 'PSTG';
      else if (entName.includes('child') || entName.includes('cpts')) hint = 'CPTS';

      const eligiblePayerNames = AUTHORITATIVE_INSURANCE_ELIGIBILITY
        .filter((item) => !item.entityHint || item.entityHint === hint)
        .map((item) => item.payerName.toLowerCase());

      const matchedIds = payers
        .filter((p) => eligiblePayerNames.some((en) => p.name.toLowerCase().includes(en) || en.includes(p.name.toLowerCase())))
        .map((p) => p.id);

      initialMap[ent.id] = matchedIds.length > 0 ? matchedIds : payers.map((p) => p.id);
    });
    return initialMap;
  });

  const activeEntity = entities.find((e) => e.id === selectedEntityId) || entities[0];
  const assignedPayerIds = entityPayerMap[selectedEntityId] || [];

  // Filter payers for the configuration catalog
  const filteredPayers = useMemo(() => {
    return payers.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchType = p.type.toLowerCase().includes(q);
        if (!matchName && !matchType) return false;
      }

      if (selectedState !== 'ALL') {
        const states = p.statesServed || [];
        if (states.length > 0 && !states.includes(selectedState)) return false;
      }

      if (selectedDiscipline !== 'ALL') {
        const disc = (p as any).disciplines || (p as any).supportedDisciplines;
        if (Array.isArray(disc) && disc.length > 0 && !disc.includes(selectedDiscipline)) return false;
      }

      return true;
    });
  }, [payers, searchQuery, selectedState, selectedDiscipline]);

  const handleTogglePayer = (payerId: string) => {
    setEntityPayerMap((prev) => {
      const current = prev[selectedEntityId] || [];
      const updated = current.includes(payerId)
        ? current.filter((id) => id !== payerId)
        : [...current, payerId];
      return { ...prev, [selectedEntityId]: updated };
    });
  };

  const handleSelectAllVisible = () => {
    const visibleIds = filteredPayers.map((p) => p.id);
    setEntityPayerMap((prev) => {
      const current = prev[selectedEntityId] || [];
      const merged = Array.from(new Set([...current, ...visibleIds]));
      return { ...prev, [selectedEntityId]: merged };
    });
  };

  const handleDeselectAllVisible = () => {
    const visibleIds = new Set(filteredPayers.map((p) => p.id));
    setEntityPayerMap((prev) => {
      const current = prev[selectedEntityId] || [];
      const updated = current.filter((id) => !visibleIds.has(id));
      return { ...prev, [selectedEntityId]: updated };
    });
  };

  const handleResetToAuthoritative = () => {
    if (!activeEntity) return;
    const entName = (activeEntity.dba || activeEntity.legalName || '').toLowerCase();
    let hint: 'AGES' | 'PSTG' | 'CPTS' = 'AGES';
    if (entName.includes('speech') || entName.includes('pstg')) hint = 'PSTG';
    else if (entName.includes('child') || entName.includes('cpts')) hint = 'CPTS';

    const eligiblePayerNames = AUTHORITATIVE_INSURANCE_ELIGIBILITY
      .filter((item) => !item.entityHint || item.entityHint === hint)
      .map((item) => item.payerName.toLowerCase());

    const matchedIds = payers
      .filter((p) => eligiblePayerNames.some((en) => p.name.toLowerCase().includes(en) || en.includes(p.name.toLowerCase())))
      .map((p) => p.id);

    setEntityPayerMap((prev) => ({
      ...prev,
      [selectedEntityId]: matchedIds,
    }));

    addToast(`Reset ${activeEntity.dba || activeEntity.legalName} to authoritative insurance defaults.`, 'info');
  };

  const handleSaveConfiguration = async () => {
    setIsSaving(true);
    try {
      safeStorage.setItem('cred_entity_payer_assignments', JSON.stringify(entityPayerMap));

      // Also persist to entity object in context
      if (activeEntity && updateEntity) {
        await updateEntity(activeEntity.id, {
          assignedPayerIds: assignedPayerIds,
        } as any);
      }

      setSuccessDetails({
        title: 'Entity Insurance Configuration Saved',
        message: `Successfully configured ${assignedPayerIds.length} insurance networks for ${activeEntity?.dba || activeEntity?.legalName}. All clinical staff matrices and trackers now reflect this selection.`,
      });
      setShowSuccessModal(true);
      addToast('Entity insurance configuration saved successfully.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Failed to save entity insurance configuration', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <Layers className="w-5 h-5 text-[#2B4C9D]" />
              <span>Entity-Specific Insurance Network Configuration</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select which insurance payers each operating legal entity contracts with. Some entities only accept specific payers.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleResetToAuthoritative}
              className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition-colors cursor-pointer"
              title="Reset to authoritative CSV eligibility"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>

            <button
              onClick={handleSaveConfiguration}
              disabled={isSaving}
              className="bg-[#2B4C9D] hover:bg-[#223E80] text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center space-x-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </div>

        {/* Operating Entity Selector Pills */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-600 mr-1">Select Legal Entity:</span>
          {entities.map((ent) => {
            const isSelected = ent.id === selectedEntityId;
            const count = (entityPayerMap[ent.id] || []).length;
            return (
              <button
                key={ent.id}
                type="button"
                onClick={() => setSelectedEntityId(ent.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#2B4C9D] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{ent.dba || ent.legalName}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {count} Assigned
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Catalog Search & Filter Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search payers by name or type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2B4C9D]/20 focus:border-[#2B4C9D]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* State filter */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {(['ALL', 'CA', 'UT'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setSelectedState(st)}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    selectedState === st ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'ALL' ? 'All States' : st}
                </button>
              ))}
            </div>

            {/* Discipline filter */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
              {(['ALL', 'ABA', 'Speech', 'OT'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setSelectedDiscipline(d)}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    selectedDiscipline === d ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d === 'ALL' ? 'All Lines' : d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Multi-Select Controls & Count */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="font-bold text-[#2B4C9D] hover:underline flex items-center space-x-1 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Select All Visible ({filteredPayers.length})</span>
            </button>
            <button
              type="button"
              onClick={handleDeselectAllVisible}
              className="text-slate-500 hover:text-rose-600 flex items-center space-x-1 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Deselect All Visible</span>
            </button>
          </div>

          <div className="text-xs text-slate-600">
            <strong>{assignedPayerIds.length}</strong> of {payers.length} total payers configured for{' '}
            <span className="font-bold text-[#2B4C9D]">{activeEntity?.dba || activeEntity?.legalName}</span>
          </div>
        </div>
      </div>

      {/* Grid of Insurance Checkbox Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {filteredPayers.length === 0 ? (
          <div className="col-span-full py-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 text-xs">
            No insurance payers match your filter criteria.
          </div>
        ) : (
          filteredPayers.map((payer) => {
            const isAssigned = assignedPayerIds.includes(payer.id);
            return (
              <div
                key={payer.id}
                role="button"
                tabIndex={0}
                onClick={() => handleTogglePayer(payer.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTogglePayer(payer.id);
                  }
                }}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                  isAssigned
                    ? 'bg-blue-50/60 border-[#2B4C9D] shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2.5 truncate">
                    <div
                      className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        isAssigned
                          ? 'bg-[#2B4C9D] border-[#2B4C9D] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isAssigned && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {payer.name}
                    </span>
                  </div>

                  <span className="text-[10px] px-1.5 py-0.5 rounded-md font-mono font-bold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                    {payer.type}
                  </span>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Portal: {payer.submissionMethod || 'Online'}</span>
                  <span>States: {(payer.statesServed || ['CA']).join(', ')}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Animated Success Modal */}
      <AnimatedSuccessModal
        isOpen={showSuccessModal}
        title={successDetails.title}
        message={successDetails.message}
        onClose={() => setShowSuccessModal(false)}
      />
    </div>
  );
};
