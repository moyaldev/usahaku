import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
  disabled?: boolean;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  minDropdownWidth?: number;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  required = false,
  disabled = false,
  ariaLabel,
  className = '',
  buttonClassName = '',
  size = 'md',
  align = 'left',
  minDropdownWidth = 220,
}) => {
  const { t } = usePreferences();
  const resolvedPlaceholder = placeholder ?? t('-- Pilih opsi --', '-- Select option --');
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('Cari pilihan...', 'Search options...');
  const resolvedEmptyText = emptyText ?? t('Tidak ada pilihan yang cocok.', 'No matching options.');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxListHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 260,
    maxListHeight: 240,
  });

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = `${opt.label} ${opt.sublabel || ''} ${opt.keywords || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const desiredW = Math.min(
      Math.max(rect.width, minDropdownWidth),
      viewportW - 24
    );

    const searchHeaderH = 54;
    const estimatedItemsH = Math.min(
      240,
      Math.max(64, filteredOptions.length * 44 + 16)
    );
    const desiredTotalH = searchHeaderH + estimatedItemsH;

    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    const openUpward = spaceBelow < Math.min(desiredTotalH, 210) && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxListHeight = Math.max(120, Math.min(240, availableSpace - searchHeaderH));
    const renderedH = Math.min(desiredTotalH, searchHeaderH + maxListHeight);

    const top = openUpward
      ? Math.max(12, rect.top - renderedH - 6)
      : Math.min(viewportH - renderedH - 12, rect.bottom + 6);

    let left = align === 'right' ? rect.right - desiredW : rect.left;
    left = Math.max(12, Math.min(left, viewportW - desiredW - 12));

    setCoords({ top, left, width: desiredW, maxListHeight });
  }, [align, filteredOptions.length, minDropdownWidth]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const currentIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    setHighlightedIdx(currentIdx >= 0 ? currentIdx : 0);
    updatePosition();
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open, options, updatePosition, value]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
  }, [filteredOptions.length, open, updatePosition]);

  useEffect(() => {
    if (highlightedIdx >= filteredOptions.length) {
      setHighlightedIdx(Math.max(0, filteredOptions.length - 1));
    }
  }, [filteredOptions.length, highlightedIdx]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current && menuRef.current.contains(target)) {
        return;
      }
      updatePosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIdx}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIdx, open]);

  const handleSelect = (opt: SearchableSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIdx((prev) =>
          prev - 1 < 0 ? filteredOptions.length - 1 : prev - 1
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightedIdx] || filteredOptions[0];
      if (target && !target.disabled) {
        handleSelect(target);
      }
    }
  };

  const sizeClasses =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs rounded-lg gap-1.5'
      : 'px-3.5 py-2.5 text-sm rounded-xl gap-2';

  return (
    <div className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || resolvedPlaceholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between border border-[#E9ECEF] bg-white text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] hover:border-[#16A34A]/55 disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${buttonClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption ? 'text-[#111827]' : 'text-[#6B7280]'
          }`}
        >
          {selectedOption ? selectedOption.label : resolvedPlaceholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#6B7280] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#16A34A]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            data-searchable-select-portal="true"
            role="listbox"
            aria-label={ariaLabel || resolvedPlaceholder}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }}
            className="z-[110] bg-white border border-[#E9ECEF] rounded-[18px] shadow-[0_20px_48px_-10px_rgba(15,23,17,0.22)] overflow-hidden animate-modal-in"
          >
            {/* Search Box di Bagian Atas Kotak Dropdown */}
            <div className="p-2 bg-[#F8F9FA] border-b border-[#E9ECEF]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIdx(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={resolvedSearchPlaceholder}
                  aria-label={resolvedSearchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 text-xs border border-[#E9ECEF] rounded-[10px] bg-white text-[#111827] placeholder:text-[#6B7280]/75 focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setHighlightedIdx(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label={t('Hapus kata kunci pencarian', 'Clear search query')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Pilihan */}
            <div
              ref={listRef}
              style={{ maxHeight: `${coords.maxListHeight}px` }}
              className="overflow-y-auto p-1.5 space-y-0.5"
            >
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-xs text-center text-[#6B7280]">
                  {resolvedEmptyText}
                </p>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={`${opt.value}_${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      data-option-index={idx}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelect(opt)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left rounded-[10px] transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-[#DCFCE7] text-[#15803D] font-semibold'
                          : isHighlighted
                          ? 'bg-[#F1F3F5] text-[#111827]'
                          : 'text-[#111827] hover:bg-[#F1F3F5]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-[13px] truncate leading-snug">
                          {opt.label}
                        </p>
                        {opt.sublabel && (
                          <p className="text-[11px] font-mono text-[#6B7280] truncate mt-0.5">
                            {opt.sublabel}
                          </p>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
