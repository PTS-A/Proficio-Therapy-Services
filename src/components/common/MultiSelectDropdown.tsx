import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check, X, Search } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
  badge?: string;
  group?: string;
}

interface MultiSelectDropdownProps {
  label?: string;
  placeholder?: string;
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  className?: string;
  maxDisplayCount?: number;
  showSelectAll?: boolean;
}

export const MultiSelectDropdown: React.FC<MultiSelectDropdownProps> = ({
  label,
  placeholder = 'Select options...',
  options,
  selectedValues,
  onChange,
  className = '',
  maxDisplayCount = 2,
  showSelectAll = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    } else {
      setSearchTerm('');
    }
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const term = searchTerm.toLowerCase();
    return options.filter((opt) => opt.label.toLowerCase().includes(term) || opt.value.toLowerCase().includes(term));
  }, [options, searchTerm]);

  const handleToggle = (value: string) => {
    if (selectedValues.includes(value)) {
      onChange(selectedValues.filter((v) => v !== value));
    } else {
      onChange([...selectedValues, value]);
    }
  };

  const handleSelectAll = () => {
    if (selectedValues.length === options.length) {
      onChange([]);
    } else {
      onChange(options.map((o) => o.value));
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange([]);
  };

  const selectedLabels = useMemo(() => {
    const map = new Map(options.map((o) => [o.value, o.label]));
    return selectedValues.map((v) => map.get(v) || v);
  }, [selectedValues, options]);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {label && (
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(!isOpen);
          }
        }}
        className={`w-full min-h-[38px] px-3 py-1.5 bg-white border rounded-xl text-xs flex items-center justify-between gap-1.5 transition-all cursor-pointer select-none ${
          isOpen ? 'border-[#2B4C9D] ring-2 ring-[#2B4C9D]/15' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 overflow-hidden">
          {selectedValues.length === 0 ? (
            <span className="text-slate-400 truncate">{placeholder}</span>
          ) : selectedValues.length <= maxDisplayCount ? (
            selectedLabels.map((lbl, idx) => (
              <span
                key={selectedValues[idx]}
                className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-medium border border-slate-200/80"
              >
                <span className="truncate max-w-[120px]">{lbl}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggle(selectedValues[idx]);
                  }}
                  className="hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </span>
              </span>
            ))
          ) : (
            <div className="flex items-center space-x-1.5">
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#2B4C9D] text-[11px] font-bold border border-blue-200">
                {selectedValues.length} Selected
              </span>
              <span className="text-slate-500 text-[11px] truncate max-w-[140px]">
                {selectedLabels.slice(0, 2).join(', ')}...
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center space-x-1 text-slate-400 shrink-0">
          {selectedValues.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 hover:text-slate-700 transition-colors cursor-pointer"
              title="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#2B4C9D]' : ''}`} />
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute z-50 mt-1 w-full min-w-[220px] bg-white border border-slate-200 rounded-2xl shadow-xl p-2 space-y-1.5 animate-in fade-in zoom-in-95 duration-100 max-h-[320px] flex flex-col">
          {/* Search Input */}
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#2B4C9D] focus:bg-white transition-colors"
            />
          </div>

          {/* Quick Actions (Select All / Clear) */}
          {showSelectAll && options.length > 1 && (
            <div className="flex items-center justify-between px-1.5 py-1 text-[11px] border-b border-slate-100 shrink-0">
              <button
                type="button"
                onClick={handleSelectAll}
                className="font-semibold text-[#2B4C9D] hover:underline cursor-pointer"
              >
                {selectedValues.length === options.length ? 'Deselect All' : 'Select All'}
              </button>
              {selectedValues.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  Clear ({selectedValues.length})
                </button>
              )}
            </div>
          )}

          {/* Options List */}
          <div className="overflow-y-auto space-y-0.5 flex-1 pr-1">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400">
                No matching options found
              </div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = selectedValues.includes(option.value);
                return (
                  <div
                    key={option.value}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleToggle(option.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggle(option.value);
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between text-left transition-colors cursor-pointer select-none ${
                      isSelected ? 'bg-blue-50 text-[#2B4C9D] font-bold' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <div
                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center transition-colors shrink-0 ${
                          isSelected ? 'bg-[#2B4C9D] border-[#2B4C9D] text-white' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                      <span className="truncate">{option.label}</span>
                    </div>
                    {option.badge && (
                      <span className="text-[10px] text-slate-400 font-mono ml-2 shrink-0">
                        {option.badge}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
