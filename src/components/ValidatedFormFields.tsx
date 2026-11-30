import React, { useRef } from 'react';
import { FieldInputClass, FieldTextareaClass } from './ModuleChrome';

export function sanitizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11);
}

export function isNAValue(value: string | undefined | null): boolean {
  return (value || '').trim().toUpperCase() === 'N/A';
}

export function isValidNumericPhoneOrNA(
  value: string,
  isNA: boolean,
  required = false
): boolean {
  if (isNA || isNAValue(value)) return true;
  const trimmed = value.trim();
  if (!trimmed) return !required;
  return /^\d{7,11}$/.test(trimmed);
}

export function isValidEmailOrNA(
  value: string,
  isNA: boolean,
  required = false
): boolean {
  if (isNA || isNAValue(value)) return true;
  const trimmed = value.trim();
  if (!trimmed) return !required;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export const PHONE_VALIDATION_ERROR =
  'Enter a valid numeric phone number (7–11 digits) or check N/A.';
export const EMAIL_VALIDATION_ERROR =
  'Enter a valid email address or check N/A.';

export const LOCKED_NA_INPUT_STYLE: React.CSSProperties = {
  backgroundColor: '#E2E8F0',
  color: '#475569',
  cursor: 'not-allowed',
};

interface NAFieldInputProps {
  label: string;
  required?: boolean;
  value: string;
  onChange: (nextValue: string) => void;
  isNA: boolean;
  onToggleNA: (nextNA: boolean) => void;
  kind?: 'text' | 'tel' | 'email';
  placeholder?: string;
  autoCapitalize?: string;
  autoCorrect?: string;
  spellCheck?: boolean;
  error?: string;
  labelClassName?: string;
}

export const NAFieldInput: React.FC<NAFieldInputProps> = ({
  label,
  required = false,
  value,
  onChange,
  isNA,
  onToggleNA,
  kind = 'text',
  placeholder,
  autoCapitalize,
  autoCorrect,
  spellCheck,
  error,
  labelClassName = 'text-xs font-semibold text-slate-700 dark:text-slate-300',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isTel = kind === 'tel';
  const isEmail = kind === 'email';

  const handleCheckboxChange = (checked: boolean) => {
    onToggleNA(checked);
    if (checked) {
      onChange('N/A');
    } else {
      onChange(isNAValue(value) ? '' : value);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }
  };

  const handleValueChange = (raw: string) => {
    if (isNA) return;
    if (isTel) {
      onChange(sanitizePhoneDigits(raw));
    } else {
      onChange(raw);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (!isTel || isNA) return;
    e.preventDefault();
    const pasted = e.clipboardData.getData('text') || '';
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const merged = value.slice(0, start) + pasted + value.slice(end);
    onChange(sanitizePhoneDigits(merged));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className={`block ${labelClassName}`}>
          {label}
          {required ? ' *' : ''}
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            checked={isNA}
            onChange={(e) => handleCheckboxChange(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-[#F59E0B] cursor-pointer"
          />
          <span>N/A</span>
        </label>
      </div>
      <input
        ref={inputRef}
        type={isNA ? 'text' : isTel ? 'tel' : isEmail ? 'email' : 'text'}
        inputMode={isTel && !isNA ? 'numeric' : undefined}
        maxLength={isTel && !isNA ? 11 : undefined}
        required={required && !isNA && !isTel && !isEmail}
        disabled={isNA}
        readOnly={isNA}
        autoCapitalize={isEmail ? 'none' : autoCapitalize}
        autoCorrect={isEmail ? 'off' : autoCorrect}
        spellCheck={isEmail ? false : spellCheck}
        value={isNA ? 'N/A' : value}
        onChange={(e) => handleValueChange(e.target.value)}
        onPaste={isTel ? handlePaste : undefined}
        placeholder={isNA ? 'N/A' : placeholder}
        style={isNA ? LOCKED_NA_INPUT_STYLE : undefined}
        className={`${FieldInputClass}${isTel ? ' font-mono' : ''}`}
      />
      {error && !isNA && (
        <p className="mt-1 text-[11px] font-semibold leading-snug" style={{ color: '#E11D48' }}>
          {error}
        </p>
      )}
    </div>
  );
};

interface NATextareaFieldProps {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  isNA: boolean;
  onToggleNA: (nextNA: boolean) => void;
  rows?: number;
  placeholder?: string;
  labelClassName?: string;
}

export const NATextareaField: React.FC<NATextareaFieldProps> = ({
  label,
  value,
  onChange,
  isNA,
  onToggleNA,
  rows = 2,
  placeholder,
  labelClassName = 'text-xs font-semibold text-slate-700 dark:text-slate-300',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleCheckboxChange = (checked: boolean) => {
    onToggleNA(checked);
    if (checked) {
      onChange('N/A');
    } else {
      onChange(isNAValue(value) ? '' : value);
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 0);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className={`block ${labelClassName}`}>{label}</label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none shrink-0">
          <input
            type="checkbox"
            checked={isNA}
            onChange={(e) => handleCheckboxChange(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-[#F59E0B] cursor-pointer"
          />
          <span>N/A</span>
        </label>
      </div>
      <textarea
        ref={textareaRef}
        rows={rows}
        disabled={isNA}
        readOnly={isNA}
        value={isNA ? 'N/A' : value}
        onChange={(e) => {
          if (!isNA) onChange(e.target.value);
        }}
        placeholder={isNA ? 'N/A' : placeholder}
        style={isNA ? LOCKED_NA_INPUT_STYLE : undefined}
        className={FieldTextareaClass}
      />
    </div>
  );
};
