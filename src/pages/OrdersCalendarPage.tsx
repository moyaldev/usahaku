import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OrderAgenda, OrderStatus } from '../types/business';
import { formatDateID, formatIDR, toISODateLocal } from '../utils/formatters';
import {
  formatReadableDateWithDay,
  getDaysInMonth,
  MONTH_NAMES_ID,
  parseSmartDateQuery,
  toISODate,
  WEEKDAY_NAMES_ID,
} from '../utils/dateSearch';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { SearchableSelect } from '../components/ui/SearchableSelect';

const STATUS_OPTIONS: { value: OrderStatus; label: string; colorClass: string }[] = [
  { value: 'menunggu', label: 'Menunggu', colorClass: 'text-amber-700' },
  { value: 'diproses', label: 'Diproses', colorClass: 'text-[#0F766E]' },
  { value: 'selesai', label: 'Selesai', colorClass: 'text-[#16A36A]' },
  { value: 'dibatalkan', label: 'Dibatalkan', colorClass: 'text-[#EF5350]' },
];

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const OrdersCalendarPage: React.FC = () => {
  const { data, addOrder, updateOrder, updateOrderStatus, deleteOrder } = useStore();

  const [viewMode, setViewMode] = useState<'daftar' | 'kalender'>('kalender');
  const [statusFilter, setStatusFilter] = useState<'semua' | OrderStatus>('semua');
  const [selectedDate, setSelectedDate] = useState<string>('');

  // State bulan kalender & card pencarian cepat tanggal/hari/bulan/tahun
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [calendarSearch, setCalendarSearch] = useState('');
  const [dateSearchOpen, setDateSearchOpen] = useState(false);
  const dateSearchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dateSearchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (target instanceof Element && target.closest('[data-searchable-select-portal="true"]')) {
        return;
      }
      if (dateSearchRef.current && !dateSearchRef.current.contains(target)) {
        setDateSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDateSearchOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [dateSearchOpen]);

  // Modal Tambah/Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<OrderAgenda | null>(null);
  const [judul, setJudul] = useState('');
  const [tipe, setTipe] = useState<'pesanan' | 'pengingat'>('pesanan');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [kontak, setKontak] = useState('');
  const [produkRingkasan, setProdukRingkasan] = useState('');
  const [estimasiNilai, setEstimasiNilai] = useState('');
  const [status, setStatus] = useState<OrderStatus>('menunggu');
  const [tanggalPesan, setTanggalPesan] = useState(() => toISODateLocal(new Date()));
  const [tenggatWaktu, setTenggatWaktu] = useState(() => toISODateLocal(new Date()));
  const [catatan, setCatatan] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<OrderAgenda | null>(null);

  const todayStr = toISODateLocal(new Date());

  const openAdd = (defaultDate?: string) => {
    setEditing(null);
    setJudul('');
    setTipe('pesanan');
    setCustomerId('');
    setCustomerName('');
    setKontak('');
    setProdukRingkasan('');
    setEstimasiNilai('');
    setStatus('menunggu');
    setTanggalPesan(todayStr);
    setTenggatWaktu(defaultDate || todayStr);
    setCatatan('');
    setIsFormOpen(true);
  };

  const openEdit = (ord: OrderAgenda) => {
    setEditing(ord);
    setJudul(ord.judul);
    setTipe(ord.tipe);
    setCustomerId(ord.customerId || '');
    setCustomerName(ord.customerName);
    setKontak(ord.kontak);
    setProdukRingkasan(ord.produkRingkasan);
    setEstimasiNilai(String(ord.estimasiNilai || ''));
    setStatus(ord.status);
    setTanggalPesan(ord.tanggalPesan);
    setTenggatWaktu(ord.tenggatWaktu);
    setCatatan(ord.catatan);
    setIsFormOpen(true);
  };

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const cust = data.customers.find((c) => c.id === id);
    if (cust) {
      setCustomerName(cust.nama);
      setKontak(cust.kontak);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      judul: judul.trim(),
      tipe,
      customerId: customerId || undefined,
      customerName: customerName.trim() || 'Internal / Umum',
      kontak: kontak.trim(),
      produkRingkasan: produkRingkasan.trim(),
      estimasiNilai: Math.max(0, Number(estimasiNilai) || 0),
      status,
      tanggalPesan,
      tenggatWaktu,
      catatan: catatan.trim(),
    };

    const res = editing ? updateOrder(editing.id, payload) : addOrder(payload);
    if (res.ok) setIsFormOpen(false);
  };

  const filteredOrders = useMemo(() => {
    return data.orders
      .filter((o) => {
        if (statusFilter !== 'semua' && o.status !== statusFilter) return false;
        if (selectedDate && o.tenggatWaktu !== selectedDate) return false;
        return true;
      })
      .sort((a, b) => a.tenggatWaktu.localeCompare(b.tenggatWaktu));
  }, [data.orders, selectedDate, statusFilter]);

  const calendarDays = useMemo(() => {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    // Senin = 0, Minggu = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const totalDays = lastDay.getDate();

    const cells: { dateStr: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateStr: null, dayNum: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr: iso, dayNum: d });
    }
    return cells;
  }, [calendarCursor]);

  const cursorYear = calendarCursor.getFullYear();
  const cursorMonth = calendarCursor.getMonth();
  const daysInCursorMonth = getDaysInMonth(cursorYear, cursorMonth);

  const parsedCalendarSearch = useMemo(
    () => parseSmartDateQuery(calendarSearch, cursorYear, cursorMonth),
    [calendarSearch, cursorYear, cursorMonth]
  );

  const calendarYearOptions = useMemo(() => {
    const nowY = new Date().getFullYear();
    const minY = Math.min(nowY - 15, cursorYear - 5);
    const maxY = Math.max(nowY + 15, cursorYear + 5);
    const years: number[] = [];
    for (let y = minY; y <= maxY; y++) years.push(y);
    return years;
  }, [cursorYear]);

  const handleCalendarSearchChange = (val: string) => {
    setCalendarSearch(val);
    if (!val.trim()) return;
    const parsed = parseSmartDateQuery(val, cursorYear, cursorMonth);
    if (parsed.targetYear !== undefined || parsed.targetMonth !== undefined) {
      const nextY = parsed.targetYear ?? cursorYear;
      const nextM = parsed.targetMonth ?? cursorMonth;
      setCalendarCursor(new Date(nextY, nextM, 1));
    }
    if (parsed.exactIso) {
      setSelectedDate(parsed.exactIso);
    }
  };

  const handleJumpToDay = (dayNum: number) => {
    const safeDay = Math.min(dayNum, daysInCursorMonth);
    const iso = toISODate(cursorYear, cursorMonth, safeDay);
    setSelectedDate(iso);
  };

  const selectedDayInCursorMonth = useMemo(() => {
    if (!selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return '';
    const [y, m, d] = selectedDate.split('-').map(Number);
    if (y === cursorYear && m - 1 === cursorMonth) return String(d);
    return '';
  }, [selectedDate, cursorYear, cursorMonth]);

  const monthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(calendarCursor);

  const urgentReminders = useMemo(
    () =>
      data.orders.filter(
        (o) => (o.status === 'menunggu' || o.status === 'diproses') && o.tenggatWaktu <= todayStr
      ),
    [data.orders, todayStr]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">Pesanan &amp; Kalender Agenda Usaha</h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            Kelola pre-order pelanggan, tenggat waktu pengiriman, dan pengingat aktivitas usaha.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAdd(selectedDate || todayStr)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pesanan / Agenda</span>
        </button>
      </div>

      {/* Pengingat Aktif Hari Ini (Dropdown List, bukan box alert) */}
      {urgentReminders.length > 0 && (
        <CollapsibleCard
          title="Perlu Perhatian Hari Ini"
          subtitle="Klik untuk melihat pesanan atau agenda yang jatuh tempo hari ini"
          countLabel={`${urgentReminders.length} item`}
          tone="warning"
          defaultOpen={false}
          icon={<Clock className="w-4 h-4 text-[#D97706]" />}
        >
          <ul className="divide-y divide-[#E6EBE8]">
            {urgentReminders.map((u) => (
              <li
                key={u.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#182230] truncate">{u.judul}</p>
                  <p className="text-xs text-[#5D677B]">
                    {u.customerName} · Tenggat{' '}
                    <span className="font-mono font-medium">{formatDateID(u.tenggatWaktu)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m] = u.tenggatWaktu.split('-').map(Number);
                      if (y && m) setCalendarCursor(new Date(y, m - 1, 1));
                      setSelectedDate(u.tenggatWaktu);
                      setViewMode('kalender');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Lihat Tanggal
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </CollapsibleCard>
      )}

      {/* Mode & Filter Bar */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
          <button
            type="button"
            onClick={() => setViewMode('kalender')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'kalender'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            Kalender &amp; Daftar
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('daftar');
              setSelectedDate('');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'daftar'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            Tabel Lengkap ({data.orders.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="px-2.5 py-1.5 text-xs font-medium text-[#15803D] bg-[#E8F8F0] border border-[#15803D]/20 rounded-lg"
            >
              Tanggal: {formatDateID(selectedDate)} ×
            </button>
          )}
          <SearchableSelect
            className="w-44"
            size="sm"
            ariaLabel="Filter status agenda"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as 'semua' | OrderStatus)}
            searchPlaceholder="Cari status..."
            options={[
              { value: 'semua', label: 'Semua Status' },
              ...STATUS_OPTIONS.map((s) => ({
                value: s.value,
                label: `Status: ${s.label}`,
              })),
            ]}
          />
        </div>
      </div>

      {/* Kalender & Daftar */}
      {viewMode === 'kalender' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Kalender Bulanan */}
          <div className="xl:col-span-7 bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E6EBE8]">
              <h3 className="text-base font-bold text-[#182230] capitalize">{monthLabel}</h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                    )
                  }
                  aria-label="Bulan sebelumnya"
                  className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Tombol Hari Ini yang memunculkan Card Pencarian Tanggal */}
                <div ref={dateSearchRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setDateSearchOpen((prev) => !prev)}
                    aria-expanded={dateSearchOpen}
                    aria-label="Buka card cari tanggal"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
                      dateSearchOpen
                        ? 'bg-[#15803D] text-white border-[#15803D] shadow-xs'
                        : 'text-[#182230] bg-white hover:bg-[#F4F8F5] border-[#E6EBE8]'
                    }`}
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>Hari Ini</span>
                  </button>

                  {dateSearchOpen && (
                    <div
                      role="dialog"
                      aria-label="Card Pencarian Tanggal"
                      className="absolute right-0 mt-2 w-[min(90vw,400px)] bg-white border border-[#DCE5DF] rounded-2xl shadow-[0_20px_48px_-10px_rgba(15,61,46,0.22)] overflow-hidden z-40 animate-modal-in"
                    >
                      <div className="h-1 w-full bg-gradient-to-r from-[#0F3D2E] via-[#15803D] to-[#16A34A]" />
                      <div className="px-4 py-3 bg-[#F8FBF9] border-b border-[#E6EBE8] flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-bold text-[#0F3D2E]">
                            Cari Tanggal, Hari, Bulan &amp; Tahun
                          </h4>
                          <p className="text-[11px] text-[#5D677B] mt-0.5">
                            Ketik langsung atau pilih komponen tanggal yang ingin dituju.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDateSearchOpen(false)}
                          aria-label="Tutup card cari tanggal"
                          className="p-1.5 text-[#5D677B] hover:text-[#182230] hover:bg-white rounded-lg border border-transparent hover:border-[#E6EBE8] transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-4 space-y-3.5">
                        {/* Pencarian Bebas Tanggal / Hari / Bulan / Tahun */}
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            autoFocus
                            value={calendarSearch}
                            onChange={(e) => handleCalendarSearchChange(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (parsedCalendarSearch.exactIso) {
                                  setSelectedDate(parsedCalendarSearch.exactIso);
                                  setDateSearchOpen(false);
                                } else if (parsedCalendarSearch.matchingIsosInView.length > 0) {
                                  setSelectedDate(parsedCalendarSearch.matchingIsosInView[0]);
                                  setDateSearchOpen(false);
                                }
                              }
                            }}
                            placeholder="Cth: 17 Agu 2026, Jumat, Desember 2026..."
                            aria-label="Cari tanggal, hari, bulan, dan tahun pada kalender"
                            className="w-full pl-8 pr-8 py-2 text-xs border border-[#DCE5DF] rounded-xl bg-[#FAFDFB] text-[#182230] placeholder:text-[#5D677B]/75 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                          />
                          {calendarSearch && (
                            <button
                              type="button"
                              onClick={() => setCalendarSearch('')}
                              aria-label="Hapus pencarian kalender"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5D677B] hover:text-[#182230]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Pilihan Langsung Tanggal, Hari, Bulan & Tahun */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                              Tanggal
                            </label>
                            <SearchableSelect
                              size="sm"
                              minDropdownWidth={160}
                              ariaLabel="Lompat langsung ke tanggal"
                              value={selectedDayInCursorMonth}
                              onChange={(val) => {
                                if (val) handleJumpToDay(Number(val));
                                else setSelectedDate('');
                              }}
                              placeholder="Pilih Tgl"
                              searchPlaceholder="Cari tanggal..."
                              options={[
                                { value: '', label: 'Pilih Tgl' },
                                ...Array.from({ length: daysInCursorMonth }, (_, i) => i + 1).map(
                                  (d) => ({
                                    value: String(d),
                                    label: `Tanggal ${d}`,
                                  })
                                ),
                              ]}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                              Hari
                            </label>
                            <SearchableSelect
                              size="sm"
                              minDropdownWidth={160}
                              ariaLabel="Cari berdasarkan hari"
                              value={
                                parsedCalendarSearch.targetWeekday !== undefined
                                  ? String(parsedCalendarSearch.targetWeekday)
                                  : ''
                              }
                              onChange={(val) => {
                                if (!val) {
                                  setCalendarSearch('');
                                  return;
                                }
                                const dayName = WEEKDAY_NAMES_ID[Number(val)];
                                if (dayName) {
                                  handleCalendarSearchChange(
                                    `${dayName} ${MONTH_NAMES_ID[cursorMonth]} ${cursorYear}`
                                  );
                                }
                              }}
                              placeholder="Semua Hari"
                              searchPlaceholder="Cari nama hari..."
                              options={[
                                { value: '', label: 'Semua Hari' },
                                ...WEEKDAY_NAMES_ID.map((wName, idx) => ({
                                  value: String(idx),
                                  label: wName,
                                })),
                              ]}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                              Bulan
                            </label>
                            <SearchableSelect
                              size="sm"
                              minDropdownWidth={170}
                              ariaLabel="Lompat langsung ke bulan"
                              value={String(cursorMonth)}
                              onChange={(val) =>
                                setCalendarCursor(new Date(cursorYear, Number(val), 1))
                              }
                              searchPlaceholder="Cari bulan..."
                              options={MONTH_NAMES_ID.map((mName, idx) => ({
                                value: String(idx),
                                label: mName,
                              }))}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                              Tahun
                            </label>
                            <SearchableSelect
                              size="sm"
                              minDropdownWidth={150}
                              ariaLabel="Lompat langsung ke tahun"
                              value={String(cursorYear)}
                              onChange={(val) =>
                                setCalendarCursor(new Date(Number(val), cursorMonth, 1))
                              }
                              searchPlaceholder="Cari tahun..."
                              options={calendarYearOptions.map((y) => ({
                                value: String(y),
                                label: String(y),
                              }))}
                            />
                          </div>
                        </div>

                        {/* Hasil Tanggal Cocok */}
                        {calendarSearch.trim() && (
                          <div className="pt-2 border-t border-[#E6EBE8]">
                            {parsedCalendarSearch.matchingIsosInView.length > 0 ? (
                              <div className="space-y-1.5">
                                <span className="block text-[11px] font-semibold text-[#5D677B]">
                                  Tanggal ditemukan ({parsedCalendarSearch.matchingIsosInView.length}):
                                </span>
                                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                                  {parsedCalendarSearch.matchingIsosInView.map((iso) => (
                                    <button
                                      key={iso}
                                      type="button"
                                      onClick={() => {
                                        setSelectedDate(iso);
                                        setDateSearchOpen(false);
                                      }}
                                      className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-lg border transition-colors ${
                                        selectedDate === iso
                                          ? 'bg-[#15803D] text-white border-[#15803D]'
                                          : 'bg-[#E8F8F0] text-[#15803D] border-[#15803D]/25 hover:bg-[#D1FAE5]'
                                      }`}
                                    >
                                      {formatReadableDateWithDay(iso)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <p className="text-[11px] text-[#5D677B]">
                                {parsedCalendarSearch.hint
                                  ? `Menampilkan ${parsedCalendarSearch.hint}. Pilih tanggal langsung atau ketik angka tanggal.`
                                  : 'Ketik angka tanggal, nama hari, bulan, atau tahun.'}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Footer Card: Lompat ke Hari Ini & Tutup */}
                        <div className="pt-3 border-t border-[#E6EBE8] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const now = new Date();
                              setCalendarCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                              setSelectedDate(todayStr);
                              setCalendarSearch('');
                              setDateSearchOpen(false);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-xl transition-colors"
                          >
                            Pilih Hari Ini ({formatReadableDateWithDay(todayStr)})
                          </button>
                          <button
                            type="button"
                            onClick={() => setDateSearchOpen(false)}
                            className="px-3 py-1.5 text-xs font-medium text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5] rounded-xl transition-colors"
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                    )
                  }
                  aria-label="Bulan berikutnya"
                  className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 mt-4 text-center text-xs font-semibold text-[#5D677B]">
              {WEEKDAYS_ID.map((w) => (
                <div key={w} className="py-1.5">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 mt-1">
              {calendarDays.map((cell, idx) => {
                if (!cell.dateStr || !cell.dayNum) {
                  return <div key={`empty_${idx}`} className="h-16 sm:h-20" />;
                }
                const dayOrders = data.orders.filter((o) => o.tenggatWaktu === cell.dateStr);
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDate;
                const isMatchedSearch = parsedCalendarSearch.matchingIsosInView.includes(
                  cell.dateStr
                );
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() =>
                      setSelectedDate((prev) => (prev === cell.dateStr ? '' : cell.dateStr!))
                    }
                    className={`h-16 sm:h-20 p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                      isSelected
                        ? 'border-[#15803D] bg-[#E8F8F0]/80 ring-1 ring-[#15803D]'
                        : isMatchedSearch
                        ? 'border-[#15803D]/60 bg-[#D1FAE5]/55'
                        : isToday
                        ? 'border-slate-400 bg-slate-50'
                        : 'border-[#E8EBF2] hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isSelected || isToday ? 'font-bold text-[#15803D]' : 'text-[#182230]'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {dayOrders.length > 0 && (
                      <div className="space-y-0.5 overflow-hidden">
                        <p className="text-[10px] font-semibold text-[#16A36A] truncate">
                          {dayOrders.length} agenda
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daftar Agenda Terpilih (Dropdown Card) */}
          <div className="xl:col-span-5">
            <CollapsibleCard
              title={
                selectedDate ? `Agenda ${formatDateID(selectedDate)}` : 'Daftar Agenda & Pesanan'
              }
              countLabel={`${filteredOrders.length} item`}
              headerAction={
                selectedDate ? (
                  <button
                    type="button"
                    onClick={() => openAdd(selectedDate)}
                    className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap"
                  >
                    + Tambah
                  </button>
                ) : undefined
              }
            >
              {filteredOrders.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-[#5D677B]">
                    Tidak ada agenda atau pesanan di filter ini.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E6EBE8] max-h-[460px] overflow-y-auto">
                  {filteredOrders.map((ord) => (
                    <li key={ord.id} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-[#5D677B]">
                            {ord.tipe === 'pengingat' ? 'Pengingat Usaha' : 'Pesanan Pelanggan'} ·
                            Tenggat <span className="font-mono">{formatDateID(ord.tenggatWaktu)}</span>
                          </p>
                          <p className="text-sm font-semibold text-[#182230] mt-0.5">{ord.judul}</p>
                          <p className="text-xs text-[#5D677B] mt-0.5">
                            {ord.customerName}
                            {ord.produkRingkasan ? ` · ${ord.produkRingkasan}` : ''}
                          </p>
                        </div>
                        {ord.estimasiNilai > 0 && (
                          <span className="text-xs font-mono font-semibold text-[#182230] shrink-0">
                            {formatIDR(ord.estimasiNilai)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <SearchableSelect
                          className="w-36"
                          size="sm"
                          minDropdownWidth={165}
                          ariaLabel={`Ubah status ${ord.judul}`}
                          value={ord.status}
                          onChange={(val) =>
                            updateOrderStatus(ord.id, val as OrderStatus)
                          }
                          searchPlaceholder="Cari status..."
                          options={STATUS_OPTIONS.map((st) => ({
                            value: st.value,
                            label: st.label,
                          }))}
                        />

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(ord)}
                            aria-label={`Edit ${ord.judul}`}
                            className="p-1.5 text-[#5D677B]/75 hover:text-[#182230] rounded-lg"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ord)}
                            aria-label={`Hapus ${ord.judul}`}
                            className="p-1.5 text-[#5D677B]/75 hover:text-[#EF5350] rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleCard>
          </div>
        </div>
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="Belum ada pesanan atau agenda"
          description="Catat pesanan pre-order pelanggan atau pengingat jadwal restok agar tidak ada yang terlewat."
          actionLabel="Tambah Pesanan / Agenda"
          onAction={() => openAdd(todayStr)}
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">Agenda / Pesanan</th>
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4">Tgl Pesan</th>
                  <th className="py-3 px-4">Tenggat</th>
                  <th className="py-3 px-4 text-right">Estimasi Nilai</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {filteredOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#F7F8FC]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#182230]">{ord.judul}</p>
                      <p className="text-xs text-[#5D677B]">{ord.produkRingkasan || ord.catatan}</p>
                    </td>
                    <td className="py-3 px-4 text-[#182230]">{ord.customerName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#5D677B] whitespace-nowrap">
                      {formatDateID(ord.tanggalPesan)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#182230] whitespace-nowrap">
                      {formatDateID(ord.tenggatWaktu)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                      {ord.estimasiNilai > 0 ? formatIDR(ord.estimasiNilai) : '-'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SearchableSelect
                        className="w-36"
                        size="sm"
                        minDropdownWidth={165}
                        ariaLabel={`Ubah status ${ord.judul}`}
                        value={ord.status}
                        onChange={(val) =>
                          updateOrderStatus(ord.id, val as OrderStatus)
                        }
                        searchPlaceholder="Cari status..."
                        options={STATUS_OPTIONS.map((st) => ({
                          value: st.value,
                          label: st.label,
                        }))}
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(ord)}
                          aria-label={`Edit ${ord.judul}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ord)}
                          aria-label={`Hapus ${ord.judul}`}
                          className="p-2 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Pesanan */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editing ? 'Edit Pesanan / Agenda' : 'Tambah Pesanan atau Agenda'}
        subtitle="Catat jadwal pesanan pelanggan atau pengingat aktivitas penting usaha Anda."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl">
            <button
              type="button"
              onClick={() => setTipe('pesanan')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                tipe === 'pesanan'
                  ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              Pesanan Pelanggan
            </button>
            <button
              type="button"
              onClick={() => setTipe('pengingat')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                tipe === 'pengingat'
                  ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              Pengingat Aktivitas Usaha
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              Judul Pesanan / Agenda *
            </label>
            <input
              type="text"
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Pre-Order 10 Box Brownies atau Restok Kemasan"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Pelanggan Terdaftar (Opsional)
              </label>
              <SearchableSelect
                ariaLabel="Pelanggan Terdaftar"
                value={customerId}
                onChange={handleSelectCustomer}
                placeholder="-- Input manual --"
                searchPlaceholder="Cari nama atau kontak pelanggan..."
                emptyText="Pelanggan tidak ditemukan."
                options={[
                  { value: '', label: '-- Input manual --' },
                  ...data.customers.map((c) => ({
                    value: c.id,
                    label: c.nama,
                    sublabel: c.kontak || undefined,
                    keywords: `${c.kontak || ''} ${c.alamat || ''}`,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nama Kontak / Pihak Terkait
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama pemesan atau pemasok"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Ringkasan Produk / Item
              </label>
              <input
                type="text"
                value={produkRingkasan}
                onChange={(e) => setProdukRingkasan(e.target.value)}
                placeholder="Contoh: 10x Brownies Almond"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Estimasi Nilai (IDR)
              </label>
              <input
                type="number"
                min={0}
                value={estimasiNilai}
                onChange={(e) => setEstimasiNilai(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Tanggal Pesan
              </label>
              <SmartDateInput
                ariaLabel="Tanggal Pesan"
                value={tanggalPesan}
                onChange={setTanggalPesan}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Tenggat Waktu *
              </label>
              <SmartDateInput
                ariaLabel="Tenggat Waktu"
                required
                value={tenggatWaktu}
                onChange={setTenggatWaktu}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">Status</label>
              <SearchableSelect
                ariaLabel="Status Pesanan"
                value={status}
                onChange={(val) => setStatus(val as OrderStatus)}
                searchPlaceholder="Cari status..."
                options={STATUS_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.label,
                }))}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">Catatan</label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Detail pengiriman, jam ambil, atau instruksi khusus"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>

          <div className="pt-4 border-t border-[#E6EBE8] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteOrder(deleteTarget.id);
        }}
        title="Hapus Pesanan / Agenda?"
        description={`"${deleteTarget?.judul || ''}" akan dihapus dari kalender dan daftar agenda usaha.`}
        confirmLabel="Hapus"
      />
    </div>
  );
};
