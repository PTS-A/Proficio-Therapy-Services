import React, { useState, useEffect } from 'react';
import { formatDateMMDDYYYY, isValidMMDDYYYY } from '../../utils/dateFormat';

interface DateInputMMDDYYYYProps {
  value?: string | null;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  title?: string;
  ariaLabel?: string;
}

/**
 * Enforces strict MM-DD-YYYY (Month-Date-Year) date entry and display across all forms and modals.
 * Automatically converts any legacy YYYY-MM-DD prop value to MM-DD-YYYY for display,
 * auto-inserts hyphens as the user types, and validates strictly against MM-DD-YYYY.
 */
export const DateInputMMDDYYYY: React.FC<DateInputMMDDYYYYProps> = ({
  value,
  onChange,
  className = '',
  placeholder = 'MM-DD-YYYY',
  required = false,
  disabled = false,
  id,
  name,
  title,
  ariaLabel,
}) => {
  const normalizedProp = value ? formatDateMMDDYYYY(value, '') : '';
  const [draft, setDraft] = useState<string>(normalizedProp);
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    const next = value ? formatDateMMDDYYYY(value, '') : '';
    setDraft(next);
    if (!next || isValidMMDDYYYY(next)) {
      setHasError(false);
    }
  }, [value]);

  const formatDigitsAsMMDDYYYY = (raw: string): string => {
    // Allow pasting ISO YYYY-MM-DD or MM/DD/YYYY directly
    const trimmed = raw.trim();
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(trimmed)) {
      const converted = formatDateMMDDYYYY(trimmed, '');
      if (converted) return converted;
    }

    const digits = raw.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!raw.trim()) {
      setDraft('');
      setHasError(false);
      onChange('');
      return;
    }

    const formatted = formatDigitsAsMMDDYYYY(raw);
    setDraft(formatted);

    if (formatted.length === 10) {
      if (isValidMMDDYYYY(formatted)) {
        setHasError(false);
        onChange(formatted);
      } else {
        setHasError(true);
      }
    } else {
      setHasError(false);
    }
  };

  const handleBlur = () => {
    if (!draft.trim()) {
      setHasError(false);
      if (value) onChange('');
      return;
    }
    if (!isValidMMDDYYYY(draft)) {
      setHasError(true);
    } else {
      setHasError(false);
      if (draft !== value) {
        onChange(draft);
      }
    }
  };

  return (
    <div className="w-full">
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={draft}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        title={title || 'Format: MM-DD-YYYY'}
        aria-label={ariaLabel || placeholder}
        className={`${className} ${hasError ? 'border-rose-500 ring-1 ring-rose-500/40' : ''}`}
      />
      {hasError && (
        <p className="text-[10px] text-rose-600 font-semibold mt-0.5">
          Use valid MM-DD-YYYY format
        </p>
      )}
    </div>
  );
};
