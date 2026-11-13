import React, { useState, useEffect } from 'react';
import { Lock, Unlock, X, Check, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  ALL_CATALIGHT_SPECIALIZATION_OPTIONS,
  CatalightLockConfig,
  DEFAULT_CATALIGHT_LOCK_CONFIG,
  getCatalightRestrictionMessage,
} from '../../utils/catalightRestriction';
import { useCredentialing } from '../../context/CredentialingContext';

interface CatalightLockModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CatalightLockModal: React.FC<CatalightLockModalProps> = ({ isOpen, onClose }) => {
  const { catalightLockConfig, updateCatalightLockConfig, addToast } = useCredentialing();

  const [lockEnabled, setLockEnabled] = useState<boolean>(catalightLockConfig.lockEnabled);
  const [allowedSpecializations, setAllowedSpecializations] = useState<string[]>(
    catalightLockConfig.allowedSpecializations
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLockEnabled(catalightLockConfig.lockEnabled);
      const validSet = new Set<string>(ALL_CATALIGHT_SPECIALIZATION_OPTIONS);
      const filtered = (catalightLockConfig.allowedSpecializations || []).filter((s) => validSet.has(s));
      setAllowedSpecializations(
        filtered.length > 0 ? filtered : [...DEFAULT_CATALIGHT_LOCK_CONFIG.allowedSpecializations]
      );
    }
  }, [isOpen, catalightLockConfig]);

  if (!isOpen) return null;

  const toggleSpec = (spec: string) => {
    setAllowedSpecializations((prev) => {
      if (prev.includes(spec)) {
        if (prev.length <= 1 && lockEnabled) {
          addToast('At least one permitted specialization must remain selected while lock is active.', 'error');
          return prev;
        }
        return prev.filter((s) => s !== spec);
      }
      return [...prev, spec];
    });
  };

  const handleSave = async () => {
    if (lockEnabled && allowedSpecializations.length === 0) {
      addToast('Select at least one specialization or unlock the restriction.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const nextConfig: CatalightLockConfig = {
        lockEnabled,
        allowedSpecializations,
      };
      await updateCatalightLockConfig(nextConfig);
      addToast(
        lockEnabled
          ? `Catalight lock updated (${allowedSpecializations.join(', ')}) and saved to Supabase.`
          : 'Catalight specialization lock unlocked and saved to Supabase.',
        'success'
      );
      onClose();
    } catch (err: any) {
      addToast(`Failed to save Catalight lock settings: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = () => {
    setLockEnabled(DEFAULT_CATALIGHT_LOCK_CONFIG.lockEnabled);
    setAllowedSpecializations([...DEFAULT_CATALIGHT_LOCK_CONFIG.allowedSpecializations]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                lockEnabled ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {lockEnabled ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Catalight Insurance Restriction Lock</h3>
              <p className="text-[11px] text-slate-500">
                Editable restriction persisted in Supabase across all credentialing views
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Lock Mode Toggle */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-900">
                {lockEnabled ? 'Specialization Lock Active' : 'Specialization Lock Unlocked'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {lockEnabled
                  ? 'Only selected specializations can be assigned to Catalight.'
                  : 'All clinical specializations can be credentialed for Catalight.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLockEnabled((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer ${
                lockEnabled
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {lockEnabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{lockEnabled ? 'Unlock All' : 'Enable Lock'}</span>
            </button>
          </div>

          {/* Permitted Specializations Multi-Select */}
          <div className={lockEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-800">
                Permitted Specializations ({allowedSpecializations.length})
              </label>
              <button
                type="button"
                onClick={handleResetDefault}
                className="text-[11px] font-semibold text-[#2B4C9D] hover:underline flex items-center space-x-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default (PS, BT, RBT, BCBA)</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_CATALIGHT_SPECIALIZATION_OPTIONS.map((spec) => {
                const selected = allowedSpecializations.includes(spec);
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => toggleSpec(spec)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center space-x-1.5 cursor-pointer ${
                      selected
                        ? 'bg-[#2B4C9D] text-white border-[#2B4C9D] shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{spec}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Policy Preview */}
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-[11px] flex items-start space-x-2">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <span>{getCatalightRestrictionMessage({ lockEnabled, allowedSpecializations })}</span>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end space-x-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#2B4C9D] hover:bg-[#1e3a8a] text-white shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? 'Saving to Supabase...' : 'Save Lock Settings'}
          </button>
        </div>
      </div>
    </div>
  );
};
