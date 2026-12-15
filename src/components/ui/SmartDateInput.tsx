import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import {
  formatReadableDateWithDay,
  getDaysInMonth,
  MONTH_NAMES_ID,
  parseSmartDateQuery,
  toISODate,
  WEEKDAYS_MON_FIRST,
} from '../../utils/dateSearch';
import { toISODateLocal } from '../../utils/formatters';
import { SearchableSelect } from './SearchableSelect';
import { usePreferences } from '../../context/PreferencesContext';

interface SmartDateInputProps {
  value: string;
  onChange: (isoDate: string) => void;
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  align?: 'left' | 'right';
}

export const SmartDateInput: React.FC<SmartDateInputProps> = ({
  value,
  onChange,
  required = false,
  placeholder,
  ariaLabel,
  className = '',
  align = 'left',
}) => {
  const { t } = usePreferences();
  const resolvedPlaceholder = placeholder ?? t('Pilih tanggal', 'Select date');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 324,
  });

  const initialDate = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value]);

  const [cursorYear, setCursorYear] = useState(initialDate.year);
  const [cursorMonth, setCursorMonth] = useState(initialDate.month);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popW = Math.min(336, window.innerWidth - 24);
    const popH = 385;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popH || spaceBelow >= rect.top
        ? Math.min(window.innerHeight - popH - 12, rect.bottom + 6)
        : Math.max(12, rect.top - popH - 6);

    let left = align === 'right' ? rect.right - popW : rect.left;
    left = Math.max(12, Math.min(left, window.innerWidth - popW - 12));

    setCoords({ top, left, width: popW });
  }, [align]);

  useEffect(() => {
    if (open) {
      setCursorYear(initialDate.year);
      setCursorMonth(initialDate.month);
      setQuery('');
      updatePosition();
    }
  }, [open, initialDate.month, initialDate.year, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (target instanceof Element && target.closest('[data-searchable-select-portal="true"]')) {
        return;
      }
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();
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

  const parsedQuery = useMemo(
    () => parseSmartDateQuery(query, cursorYear, cursorMonth),
    [query, cursorYear, cursorMonth]
  );

  // Langsung lompat ke bulan/tahun saat user mengetik pencarian tanggal/bulan/tahun
  useEffect(() => {
    if (!query.trim()) return;
    if (parsedQuery.targetYear !== undefined) {
      setCursorYear(parsedQuery.targetYear);
    }
    if (parsedQuery.targetMonth !== undefined) {
      setCursorMonth(parsedQuery.targetMonth);
    }
  }, [query, parsedQuery.targetMonth, parsedQuery.targetYear]);

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const minY = Math.min(currentYear - 20, cursorYear - 5);
    const maxY = Math.max(currentYear + 20, cursorYear + 5);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y++) list.push(y);
    return list;
  }, [cursorYear]);

  const daysInCurrentMonth = getDaysInMonth(cursorYear, cursorMonth);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(cursorYear, cursorMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: { iso: string | null; day: number | null }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInCurrentMonth; d++) {
      cells.push({ iso: toISODate(cursorYear, cursorMonth, d), day: d });
    }
    return cells;
  }, [cursorYear, cursorMonth, daysInCurrentMonth]);

  const todayIso = toISODateLocal(new Date());

  const handleSelectIso = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const handleShiftMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const handleDirectDaySelect = (dayNum: number) => {
    const safeDay = Math.min(dayNum, daysInCurrentMonth);
    handleSelectIso(toISODate(cursorYear, cursorMonth, safeDay));
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (parsedQuery.exactIso) {
        handleSelectIso(parsedQuery.exactIso);
      } else if (parsedQuery.matchingIsosInView.length > 0) {
        handleSelectIso(parsedQuery.matchingIsosInView[0]);
      }
    }
  };

  const selectedDayNum = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const [y, m, d] = value.split('-').map(Number);
    if (y === cursorYear && m - 1 === cursorMonth) return String(d);
    return '';
  }, [value, cursorYear, cursorMonth]);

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
        aria-label={ariaLabel || resolvedPlaceholder}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-mono text-[#111827] bg-white border border-[#E9ECEF] hover:border-[#16A34A]/60 rounded-[12px] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all text-left"
      >
        <span className="truncate">
          {value ? formatReadableDateWithDay(value) : resolvedPlaceholder}
        </span>
        <Calendar className="w-4 h-4 text-[#16A34A] shrink-0" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }}
            className="z-[90] bg-white border border-[#E9ECEF] rounded-[18px] shadow-[0_20px_48px_-10px_rgba(15,23,17,0.22)] p-3.5 space-y-3"
          >
            {/* Pencarian cepat Tanggal / Hari / Bulan / Tahun */}
            <div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={t('Cari tgl, hari, bulan, tahun (cth: 17 Agu 2026 / Jumat)', 'Search date, day, month, year...')}
                  className="w-full pl-8 pr-7 py-2 text-xs border border-[#E9ECEF] rounded-[10px] bg-[#F8F9FA] text-[#111827] placeholder:text-[#6B7280]/75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
                  autoFocus
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label={t('Hapus pencarian tanggal', 'Clear date search')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {parsedQuery.matchingIsosInView.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {parsedQuery.matchingIsosInView.slice(0, 5).map((iso) => (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleSelectIso(iso)}
                      className="px-2 py-1 text-[11px] font-mono font-medium bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0] border border-[#16A34A]/25 rounded-md transition-colors"
                    >
                      {formatReadableDateWithDay(iso)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Lompat langsung ke Tanggal, Bulan, dan Tahun */}
            <div className="grid grid-cols-12 gap-1.5 items-center">
              <SearchableSelect
                className="col-span-3"
                size="sm"
                minDropdownWidth={140}
                ariaLabel="Pilih tanggal"
                value={selectedDayNum}
                onChange={(val) => {
                  if (val) handleDirectDaySelect(Number(val));
                }}
                placeholder="Tgl"
                searchPlaceholder="Cari tgl..."
                options={[
                  { value: '', label: 'Tgl' },
                  ...Array.from({ length: daysInCurrentMonth }, (_, i) => i + 1).map((d) => ({
                    value: String(d),
                    label: String(d),
                  })),
                ]}
              />

              <SearchableSelect
                className="col-span-5"
                size="sm"
                minDropdownWidth={165}
                ariaLabel="Pilih bulan"
                value={String(cursorMonth)}
                onChange={(val) => setCursorMonth(Number(val))}
                searchPlaceholder="Cari bulan..."
                options={MONTH_NAMES_ID.map((mName, idx) => ({
                  value: String(idx),
                  label: mName,
                }))}
              />

              <SearchableSelect
                className="col-span-4"
                size="sm"
                minDropdownWidth={140}
                ariaLabel="Pilih tahun"
                value={String(cursorYear)}
                onChange={(val) => setCursorYear(Number(val))}
                searchPlaceholder="Cari tahun..."
                options={yearOptions.map((y) => ({
                  value: String(y),
                  label: String(y),
                }))}
              />
            </div>

            {/* Navigasi Bulan Cepat */}
            <div className="flex items-center justify-between pt-1 border-t border-[#E9ECEF]">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Bulan sebelumnya"
                className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] rounded-lg"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-[#111827]">
                {MONTH_NAMES_ID[cursorMonth]} <span className="font-mono">{cursorYear}</span>
              </span>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Bulan berikutnya"
                className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] rounded-lg"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Grid Hari (Senin - Minggu) */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_MON_FIRST.map((w) => (
                <div key={w} className="text-[11px] font-semibold text-[#6B7280] py-1">
                  {w}
                </div>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.iso || !cell.day) {
                  return <div key={`e_${idx}`} className="h-8" />;
                }
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayIso;
                const isHighlighted = parsedQuery.matchingIsosInView.includes(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectIso(cell.iso!)}
                    className={`h-8 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[#111827] text-white font-bold'
                        : isHighlighted
                        ? 'bg-[#DCFCE7] text-[#15803D] font-bold ring-1 ring-[#16A34A]'
                        : isToday
                        ? 'bg-[#DCFCE7] text-[#15803D] font-bold border border-[#16A34A]/35'
                        : 'text-[#111827] hover:bg-[#F1F3F5]'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Footer Aksi Cepat */}
            <div className="pt-2 border-t border-[#E9ECEF] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSelectIso(todayIso)}
                className="px-2.5 py-1 text-xs font-semibold text-[#15803D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-md transition-colors"
              >
                {t('Hari Ini', 'Today')}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2.5 py-1 text-xs font-medium text-[#6B7280] hover:text-[#111827]"
              >
                {t('Tutup', 'Close')}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
