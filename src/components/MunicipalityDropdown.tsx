import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, MapPin, Search, X } from 'lucide-react';
import { BATANGAS_MUNICIPALITIES } from '../types/resilink';

export interface MunicipalityDropdownProps {
  value: string;
  onChange: (value: string) => void;
  includeAllBatangas?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

interface FloatingPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

export const MunicipalityDropdown: React.FC<MunicipalityDropdownProps> = ({
  value,
  onChange,
  includeAllBatangas = false,
  placeholder,
  disabled = false,
  className = '',
  ariaLabel = 'City or municipality selector',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [pos, setPos] = useState<FloatingPosition>({ top: 0, left: 0, width: 240 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedPlaceholder =
    placeholder || (includeAllBatangas ? 'All Batangas' : 'Choose city / municipality');

  const sortedLgus = useMemo(
    () => [...BATANGAS_MUNICIPALITIES].sort((a, b) => a.localeCompare(b)),
    []
  );

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: string[] = [];
    if (includeAllBatangas && (!q || 'all batangas'.includes(q))) {
      list.push('All Batangas');
    }
    for (const lgu of sortedLgus) {
      if (!q || lgu.toLowerCase().includes(q)) {
        list.push(lgu);
      }
    }
    return list;
  }, [includeAllBatangas, query, sortedLgus]);

  const lguMatchCount = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedLgus.length;
    return sortedLgus.filter((lgu) => lgu.toLowerCase().includes(q)).length;
  }, [query, sortedLgus]);

  const computePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const minWidth = Math.max(rect.width, 232);
    const maxAllowedLeft = Math.max(8, window.innerWidth - minWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxAllowedLeft);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    if (spaceBelow < 275 && spaceAbove > spaceBelow) {
      setPos({
        bottom: window.innerHeight - rect.top + 6,
        left,
        width: minWidth,
      });
    } else {
      setPos({
        top: rect.bottom + 6,
        left,
        width: minWidth,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    computePosition();
    setHighlightIndex(0);
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && panelRef.current?.contains(target)) {
        return;
      }
      computePosition();
    };

    const handleResize = () => setOpen(false);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => (options.length ? (i + 1) % options.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) =>
        options.length ? (i - 1 + options.length) % options.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = options[highlightIndex] || options[0];
      if (target) {
        handleSelect(target);
      }
    }
  };

  const displayLabel = value ? value : resolvedPlaceholder;
  const isPlaceholder = !value;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          if (!open) setQuery('');
          setOpen((prev) => !prev);
        }}
        className={`w-full min-h-[44px] sm:min-h-[40px] sm:h-10 px-3 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-left transition-all duration-200 ease-out hover:border-[#F59E0B]/80 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/50 disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      >
        <span
          className={`truncate ${
            isPlaceholder
              ? 'text-slate-400 dark:text-slate-500'
              : 'text-[#0F172A] dark:text-slate-100 font-medium'
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#F59E0B]' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: pos.width,
              zIndex: 10050,
            }}
            className="font-sans antialiased text-slate-900 dark:text-slate-100 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B] shadow-2xl overflow-hidden"
          >
            {/* Sticky Quick Search Header */}
            <div className="sticky top-0 z-10 p-2 border-b border-[#CBD5E1] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#1E293B]">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Filter city or municipality..."
                  aria-label="Filter city or municipality"
                  className="w-full h-10 pl-8 pr-16 max-sm:text-base sm:text-sm font-sans antialiased rounded-lg border border-[#CBD5E1] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/50"
                />
                <div className="absolute right-1.5 flex items-center gap-1">
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear filter"
                      className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                    {lguMatchCount}/34
                  </span>
                </div>
              </div>
            </div>

            {/* Scrollable 34-LGU List */}
            <div className="max-h-60 overflow-y-auto overscroll-contain lgu-dropdown-scroll p-1 space-y-0.5">
              {options.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                  No Batangas LGU matches &ldquo;{query.trim()}&rdquo;
                </div>
              ) : (
                options.map((opt, idx) => {
                  const isSelected = value === opt;
                  const isHighlighted = idx === highlightIndex;
                  const isAllBatangas = opt === 'All Batangas';
                  return (
                    <React.Fragment key={opt}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightIndex(idx)}
                        onClick={() => handleSelect(opt)}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-lg text-sm sm:text-xs flex items-center justify-between gap-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#F59E0B]/18 text-[#0F172A] dark:text-amber-200 font-bold'
                            : isHighlighted
                            ? 'bg-slate-200/70 dark:bg-slate-700/60 text-[#0F172A] dark:text-slate-100'
                            : 'text-[#0F172A] dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/50'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <MapPin
                            className={`w-3 h-3 shrink-0 ${
                              isSelected
                                ? 'text-[#D97706] dark:text-[#F59E0B]'
                                : isAllBatangas
                                ? 'text-[#F59E0B]'
                                : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{opt}</span>
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B] shrink-0" />
                        )}
                      </button>
                      {isAllBatangas && options.length > 1 && (
                        <div className="my-1 border-b border-[#CBD5E1]/70 dark:border-slate-700/70" />
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
