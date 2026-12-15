import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit2,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { BusinessNote, NoteCategory, NoteColor } from '../types/business';
import { formatDateID, toISODateLocal } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';

const CATEGORY_OPTIONS: {
  value: NoteCategory;
  labelId: string;
  labelEn: string;
}[] = [
  { value: 'umum', labelId: 'Umum', labelEn: 'General' },
  { value: 'operasional', labelId: 'Operasional', labelEn: 'Operations' },
  { value: 'belanja', labelId: 'Daftar Belanja', labelEn: 'Shopping List' },
  { value: 'ide', labelId: 'Ide Usaha', labelEn: 'Business Ideas' },
  { value: 'penting', labelId: 'Penting', labelEn: 'Important' },
];

const COLOR_STYLES: Record<
  NoteColor,
  {
    labelId: string;
    labelEn: string;
    cardClass: string;
    dotClass: string;
    accentTextClass: string;
  }
> = {
  default: {
    labelId: 'Putih Bersih',
    labelEn: 'Clean White',
    cardClass: 'bg-white border-[#E9ECEF] dark:bg-[#131B24] dark:border-[#243241]',
    dotClass: 'bg-[#9CA3AF]',
    accentTextClass: 'text-[#6B7280] dark:text-[#94A3B8]',
  },
  emerald: {
    labelId: 'Hijau Mint',
    labelEn: 'Mint Green',
    cardClass: 'bg-[#F3FBF6] border-[#CBEAD7] dark:bg-[#10231A] dark:border-[#1F4533]',
    dotClass: 'bg-[#16A34A]',
    accentTextClass: 'text-[#15803D] dark:text-[#34D399]',
  },
  amber: {
    labelId: 'Kuning Hangat',
    labelEn: 'Warm Amber',
    cardClass: 'bg-[#FFFDF4] border-[#F6E3A4] dark:bg-[#231D10] dark:border-[#4A3B19]',
    dotClass: 'bg-[#D97706]',
    accentTextClass: 'text-[#B45309] dark:text-[#FBBF24]',
  },
  sky: {
    labelId: 'Biru Langit',
    labelEn: 'Sky Blue',
    cardClass: 'bg-[#F4F9FE] border-[#C9E0F7] dark:bg-[#101E2C] dark:border-[#213B56]',
    dotClass: 'bg-[#0284C7]',
    accentTextClass: 'text-[#0369A1] dark:text-[#38BDF8]',
  },
  rose: {
    labelId: 'Merah Muda',
    labelEn: 'Soft Rose',
    cardClass: 'bg-[#FFF6F7] border-[#F8CFD4] dark:bg-[#271519] dark:border-[#53262E]',
    dotClass: 'bg-[#E11D48]',
    accentTextClass: 'text-[#BE123C] dark:text-[#FB7185]',
  },
};

export const NotesPage: React.FC = () => {
  const { data, addNote, updateNote, togglePinNote, deleteNote, notify } = useStore();
  const { t } = usePreferences();

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'semua' | NoteCategory>('semua');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal Form Tambah / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<BusinessNote | null>(null);
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const [kategori, setKategori] = useState<NoteCategory>('umum');
  const [warna, setWarna] = useState<NoteColor>('default');
  const [disematkan, setDisematkan] = useState(false);
  const [tanggal, setTanggal] = useState(() => toISODateLocal(new Date()));

  // Modal Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState<BusinessNote | null>(null);

  const notes = useMemo(() => data.notes || [], [data.notes]);

  const stats = useMemo(() => {
    const pinned = notes.filter((n) => n.disematkan).length;
    const important = notes.filter((n) => n.kategori === 'penting').length;
    return {
      total: notes.length,
      pinned,
      important,
    };
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (categoryFilter !== 'semua' && n.kategori !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        n.judul.toLowerCase().includes(q) ||
        n.isi.toLowerCase().includes(q) ||
        n.kategori.toLowerCase().includes(q)
      );
    });
  }, [notes, categoryFilter, searchQuery]);

  const pinnedNotes = useMemo(
    () => filteredNotes.filter((n) => n.disematkan),
    [filteredNotes]
  );
  const regularNotes = useMemo(
    () => filteredNotes.filter((n) => !n.disematkan),
    [filteredNotes]
  );

  const openAddModal = () => {
    setEditingNote(null);
    setJudul('');
    setIsi('');
    setKategori('umum');
    setWarna('default');
    setDisematkan(false);
    setTanggal(toISODateLocal(new Date()));
    setIsFormOpen(true);
  };

  const openEditModal = (note: BusinessNote) => {
    setEditingNote(note);
    setJudul(note.judul);
    setIsi(note.isi);
    setKategori(note.kategori);
    setWarna(note.warna);
    setDisematkan(note.disematkan);
    setTanggal(note.tanggal || toISODateLocal(new Date()));
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingNote) {
      const res = updateNote(editingNote.id, {
        judul,
        isi,
        kategori,
        warna,
        disematkan,
        tanggal,
      });
      if (res.ok) setIsFormOpen(false);
    } else {
      const res = addNote({
        judul,
        isi,
        kategori,
        warna,
        disematkan,
        tanggal,
      });
      if (res.ok) setIsFormOpen(false);
    }
  };

  const handleCopyNote = async (note: BusinessNote) => {
    const text = `${note.judul}${note.isi ? `\n\n${note.isi}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(note.id);
      notify('info', t('Catatan disalin', 'Note copied'));
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === note.id ? null : prev));
      }, 1800);
    } catch {
      notify('error', t('Gagal menyalin catatan', 'Failed to copy note'));
    }
  };

  const getCategoryLabel = (cat: NoteCategory): string => {
    const found = CATEGORY_OPTIONS.find((c) => c.value === cat);
    return found ? t(found.labelId, found.labelEn) : cat;
  };

  const renderNoteCard = (note: BusinessNote) => {
    const colorSpec = COLOR_STYLES[note.warna] || COLOR_STYLES.default;
    const isCopied = copiedId === note.id;

    return (
      <article
        key={note.id}
        className={`group rounded-[20px] border p-5 flex flex-col justify-between transition-all ${colorSpec.cardClass}`}
      >
        <div>
          {/* Card Header Metadata */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${colorSpec.dotClass}`} />
              <span
                className={`text-[11px] font-bold uppercase tracking-[0.05em] truncate ${colorSpec.accentTextClass}`}
              >
                {getCategoryLabel(note.kategori)}
              </span>
              <span className="text-[11px] text-[#6B7280] tabular-nums shrink-0">
                · {formatDateID(note.tanggal)}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => togglePinNote(note.id)}
                title={
                  note.disematkan
                    ? t('Lepas sematan', 'Unpin note')
                    : t('Sematkan di atas', 'Pin to top')
                }
                aria-label={
                  note.disematkan
                    ? t('Lepas sematan', 'Unpin note')
                    : t('Sematkan di atas', 'Pin to top')
                }
                className={`p-1.5 rounded-[9px] transition-colors ${
                  note.disematkan
                    ? 'text-[#15803D] bg-[#DCFCE7] dark:bg-[#15803D]/25 dark:text-[#34D399]'
                    : 'text-[#6B7280] hover:text-[#111827] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {note.disematkan ? (
                  <PinOff className="w-3.5 h-3.5" />
                ) : (
                  <Pin className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyNote(note)}
                title={t('Salin isi catatan', 'Copy note text')}
                aria-label={t('Salin isi catatan', 'Copy note text')}
                className="p-1.5 rounded-[9px] text-[#6B7280] hover:text-[#111827] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                {isCopied ? (
                  <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => openEditModal(note)}
                title={t('Edit catatan', 'Edit note')}
                aria-label={t('Edit catatan', 'Edit note')}
                className="p-1.5 rounded-[9px] text-[#6B7280] hover:text-[#111827] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(note)}
                title={t('Hapus catatan', 'Delete note')}
                aria-label={t('Hapus catatan', 'Delete note')}
                className="p-1.5 rounded-[9px] text-[#6B7280] hover:text-[#EF4444] hover:bg-[#FEE2E2] dark:hover:bg-red-500/15 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Clickable Body to Open Edit/Read View */}
          <button
            type="button"
            onClick={() => openEditModal(note)}
            className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-lg"
          >
            <h3 className="text-[15px] font-bold text-[#111827] leading-snug line-clamp-2">
              {note.judul}
            </h3>
            {note.isi ? (
              <p className="mt-2 text-xs sm:text-[13px] text-[#6B7280] whitespace-pre-line leading-relaxed line-clamp-6">
                {note.isi}
              </p>
            ) : (
              <p className="mt-2 text-xs italic text-[#9CA3AF]">
                {t('Tidak ada isi rincian catatan.', 'No additional note details.')}
              </p>
            )}
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
          <span>
            {note.disematkan ? t('Disematkan', 'Pinned') : t('Catatan usaha', 'Business note')}
          </span>
          <button
            type="button"
            onClick={() => openEditModal(note)}
            className="font-semibold text-[#16A34A] hover:underline whitespace-nowrap"
          >
            {t('Buka & Edit', 'Open & Edit')}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Ringkasan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#111827] tracking-tight">
            {t('Catatan', 'Notes')}
          </h2>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[12px] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Tambah Catatan', 'New Note')}</span>
        </button>
      </div>

      {/* Ringkasan KPI Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0E1610] text-white border border-[#0E1610] rounded-[20px] p-5">
          <p className="text-xs font-medium text-white/65">
            {t('Total Catatan Tersimpan', 'Total Saved Notes')}
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-white tracking-tight mt-2">
            {stats.total}
          </p>
        </div>

        <div className="bg-white border border-[#E9ECEF] rounded-[20px] p-5">
          <p className="text-xs font-medium text-[#6B7280]">
            {t('Catatan Disematkan', 'Pinned Notes')}
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#16A34A] tracking-tight mt-2">
            {stats.pinned}
          </p>
        </div>

        <div className="bg-white border border-[#E9ECEF] rounded-[20px] p-5">
          <p className="text-xs font-medium text-[#6B7280]">
            {t('Kategori Penting', 'Important Category')}
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#D97706] tracking-tight mt-2">
            {stats.important}
          </p>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <div className="bg-white border border-[#E9ECEF] rounded-[20px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Cari judul atau isi catatan...', 'Search note title or content...')}
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-[#E9ECEF] rounded-[11px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('Hapus pencarian', 'Clear search')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F3F5] border border-[#E9ECEF] rounded-[12px]">
          <button
            type="button"
            onClick={() => setCategoryFilter('semua')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'semua'
                ? 'bg-[#111827] text-white shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {t('Semua', 'All')}
          </button>
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategoryFilter(cat.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.value
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {t(cat.labelId, cat.labelEn)}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Catatan */}
      {notes.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title={t('Belum Ada Catatan Usaha', 'No Business Notes Yet')}
          description={t(
            'Catat daftar belanja stok, SOP karyawan, catatan pemasok, atau ide promosi usaha agar tersimpan rapi dan tersinkronisasi ke cloud.',
            'Write down restock shopping lists, staff SOPs, supplier notes, or promo ideas so everything stays organized and synced to the cloud.'
          )}
          actionLabel={t('Buat Catatan Pertama', 'Create First Note')}
          onAction={openAddModal}
        />
      ) : filteredNotes.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t('Catatan Tidak Ditemukan', 'No Matching Notes')}
          description={t(
            'Tidak ada catatan yang cocok dengan kata kunci atau kategori yang dipilih.',
            'No notes matched your search query or selected category.'
          )}
          actionLabel={t('Reset Filter', 'Reset Filters')}
          onAction={() => {
            setSearchQuery('');
            setCategoryFilter('semua');
          }}
        />
      ) : (
        <div className="space-y-6">
          {pinnedNotes.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#16A34A]">
                <Pin className="w-3.5 h-3.5" />
                <span>
                  {t('Disematkan', 'Pinned')} ({pinnedNotes.length})
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pinnedNotes.map(renderNoteCard)}
              </div>
            </section>
          )}

          {regularNotes.length > 0 && (
            <section className="space-y-3">
              {pinnedNotes.length > 0 && (
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6B7280]">
                  {t('Catatan Lainnya', 'Other Notes')} ({regularNotes.length})
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {regularNotes.map(renderNoteCard)}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal Tambah / Edit Catatan */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={
          editingNote
            ? t('Edit Catatan Usaha', 'Edit Business Note')
            : t('Tambah Catatan Baru', 'New Business Note')
        }
        subtitle={t(
          'Semua catatan tersimpan otomatis di akun UsahaKu Anda.',
          'All notes are securely synced to your UsahaKu account.'
        )}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                {t('Judul Catatan', 'Note Title')}
              </label>
              <input
                type="text"
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder={t(
                  'Misal: Daftar belanja bahan baku minggu ini',
                  'E.g., Weekly inventory restock checklist'
                )}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E9ECEF] rounded-[11px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                {t('Tanggal', 'Date')}
              </label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E9ECEF] rounded-[11px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                {t('Kategori', 'Category')}
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as NoteCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E9ECEF] rounded-[11px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(opt.labelId, opt.labelEn)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                {t('Warna Kartu', 'Card Color')}
              </label>
              <div className="flex items-center gap-2.5 h-[42px]">
                {(Object.keys(COLOR_STYLES) as NoteColor[]).map((colorKey) => {
                  const spec = COLOR_STYLES[colorKey];
                  const selected = warna === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => setWarna(colorKey)}
                      title={t(spec.labelId, spec.labelEn)}
                      aria-label={t(spec.labelId, spec.labelEn)}
                      className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform ${
                        selected
                          ? 'scale-110 border-[#16A34A] ring-2 ring-[#22C55E]/25'
                          : 'border-[#E9ECEF] hover:scale-105'
                      } ${spec.cardClass}`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full ${spec.dotClass}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t('Isi Catatan', 'Note Content')}
            </label>
            <textarea
              rows={8}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              placeholder={t(
                'Tulis rincian catatan, daftar barang, nomor kontak penting, atau langkah kerja toko di sini...',
                'Write detailed notes, item checklists, important contacts, or store reminders here...'
              )}
              className="w-full px-3.5 py-3 text-sm bg-white border border-[#E9ECEF] rounded-[11px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] leading-relaxed resize-y"
            />
            <div className="mt-2 flex items-center text-[11px] text-[#6B7280]">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-[#111827]">
                <input
                  type="checkbox"
                  checked={disematkan}
                  onChange={(e) => setDisematkan(e.target.checked)}
                  className="w-4 h-4 rounded border-[#E9ECEF] text-[#16A34A] focus:ring-[#22C55E]"
                />
                <span>{t('Sematkan catatan di bagian atas', 'Pin note to top')}</span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E9ECEF] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#E9ECEF] rounded-[11px] hover:bg-[#F1F3F5] transition-colors whitespace-nowrap shrink-0"
            >
              {t('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors whitespace-nowrap shrink-0"
            >
              {editingNote ? t('Simpan Perubahan', 'Save Changes') : t('Simpan Catatan', 'Save Note')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Hapus */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteNote(deleteTarget.id);
        }}
        title={t('Hapus Catatan?', 'Delete Note?')}
        description={
          deleteTarget
            ? t(
                `Catatan "${deleteTarget.judul}" akan dihapus permanen dan tidak bisa dikembalikan.`,
                `Note "${deleteTarget.judul}" will be permanently deleted and cannot be undone.`
              )
            : ''
        }
        confirmLabel={t('Hapus Catatan', 'Delete Note')}
      />
    </div>
  );
};
