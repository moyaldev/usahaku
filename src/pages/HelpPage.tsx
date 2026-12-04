import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Headset,
  MessageCircle,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { usePreferences } from '../context/PreferencesContext';
import { useStore } from '../context/StoreContext';
import {
  SUPPORT_FAQS,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_SERVICES,
  SUPPORT_TEL_URL,
  SupportFaqCategory,
  buildSupportWhatsAppUrl,
} from '../data/supportFaq';

type CategoryFilter = 'all' | SupportFaqCategory;

export const HelpPage: React.FC = () => {
  const { t } = usePreferences();
  const { user, data, notify } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(SUPPORT_FAQS[0]?.id ?? null);
  const [copied, setCopied] = useState(false);

  const categories: { key: CategoryFilter; labelId: string; labelEn: string }[] = [
    { key: 'all', labelId: 'Semua', labelEn: 'All' },
    { key: 'akun', labelId: 'Akun & Login', labelEn: 'Account & Login' },
    { key: 'operasional', labelId: 'Penjualan & Stok', labelEn: 'Sales & Stock' },
    { key: 'keuangan', labelId: 'Keuangan & Laporan', labelEn: 'Finance & Reports' },
    { key: 'data', labelId: 'Backup & Cloud', labelEn: 'Backup & Cloud' },
  ];

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SUPPORT_FAQS.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.questionId.toLowerCase().includes(q) ||
        item.questionEn.toLowerCase().includes(q) ||
        item.answerId.toLowerCase().includes(q) ||
        item.answerEn.toLowerCase().includes(q) ||
        item.categoryLabelId.toLowerCase().includes(q) ||
        item.categoryLabelEn.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  const directContactMessage = t(
    `Halo Admin UsahaKu, saya butuh bantuan untuk usaha "${data.profile.namaUsaha}" (ID: ${
      user?.registrationId || '-'
    }). Kendala saya belum ada di daftar FAQ.`,
    `Hello UsahaKu Admin, I need help for "${data.profile.namaUsaha}" (ID: ${
      user?.registrationId || '-'
    }). My issue is not listed in the FAQ.`
  );

  const directWhatsAppUrl = buildSupportWhatsAppUrl(directContactMessage);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_PHONE_DISPLAY);
      setCopied(true);
      notify('success', t('Nomor layanan disalin', 'Support number copied'), SUPPORT_PHONE_DISPLAY);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('info', t('Nomor Layanan Resmi', 'Official Support Number'), SUPPORT_PHONE_DISPLAY);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-[#E8EBF2] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0">
          <span className="w-12 h-12 rounded-2xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
            <Headset className="w-6 h-6" />
          </span>
          <div className="space-y-1 min-w-0">
            <h2 className="text-xl font-bold text-[#182230] tracking-tight">
              {t('Pusat Layanan & Bantuan', 'Support & Help Center')}
            </h2>
            <p className="text-sm text-[#5D677B] leading-relaxed max-w-2xl">
              {t(
                'Temukan solusi kendala login, pencatatan transaksi, laporan keuangan, hingga sinkronisasi cloud. Jika layanan atau solusi belum tersedia di bawah, hubungi langsung nomor layanan kami.',
                'Find troubleshooting steps for sign-in, sales, stock, financial reports, and cloud sync. If you do not find what you need below, contact our support number directly.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={directWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>
              {t(
                `Hubungi ${SUPPORT_PHONE_DISPLAY}`,
                `Contact ${SUPPORT_PHONE_DISPLAY}`
              )}
            </span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyPhone()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-[#182230] bg-[#F7F8FC] hover:bg-[#E8F8F0] border border-[#E8EBF2] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#16A36A]" />
            ) : (
              <Copy className="w-4 h-4 text-[#5D677B]" />
            )}
            <span className="font-mono tabular-nums">{SUPPORT_PHONE_DISPLAY}</span>
          </button>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: FAQ & Kendala (8 cols) */}
        <section className="xl:col-span-8 bg-white border border-[#E8EBF2] rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-[#E8EBF2] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#182230]">
                  {t('FAQ & Solusi Kendala', 'FAQ & Troubleshooting')}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t(
                    `${filteredFaqs.length} panduan tersedia`,
                    `${filteredFaqs.length} guides available`
                  )}
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('Cari kendala atau kata kunci...', 'Search issues or keywords...')}
                  aria-label={t('Cari FAQ bantuan', 'Search help FAQ')}
                  className="w-full pl-9 pr-8 py-2 text-xs bg-[#F7F8FC] border border-[#E8EBF2] rounded-xl text-[#182230] placeholder:text-[#5D677B]/70 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('Hapus kata kunci', 'Clear search')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5D677B] hover:text-[#182230]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div
              role="tablist"
              aria-label={t('Filter kategori bantuan', 'Filter help categories')}
              className="flex flex-wrap items-center gap-1.5"
            >
              {categories.map((cat) => {
                const isSelected = activeCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveCategory(cat.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#E8F8F0] text-[#15803D] border border-[#15803D]/25'
                        : 'bg-[#F7F8FC] text-[#5D677B] hover:text-[#182230] border border-transparent'
                    }`}
                  >
                    {t(cat.labelId, cat.labelEn)}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[#182230]">
                {t(
                  'Tidak ada FAQ yang cocok dengan pencarian Anda.',
                  'No FAQ entries match your search.'
                )}
              </p>
              <p className="text-xs text-[#5D677B] max-w-md mx-auto leading-relaxed">
                {t(
                  'Jika kendala yang Anda alami belum tercantum, silakan langsung hubungi nomor layanan kami untuk dibantu secara personal.',
                  'If your issue is not listed, please contact our support number directly for personalized assistance.'
                )}
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#5D677B] hover:text-[#182230] bg-[#F7F8FC] border border-[#E8EBF2] rounded-xl transition-colors"
                >
                  {t('Tampilkan Semua FAQ', 'Show All FAQs')}
                </button>
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t(`Chat ${SUPPORT_PHONE_DISPLAY}`, `Chat ${SUPPORT_PHONE_DISPLAY}`)}</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E8EBF2]">
              {filteredFaqs.map((faq) => {
                const isExpanded = expandedId === faq.id;
                return (
                  <div key={faq.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === faq.id ? null : faq.id))
                      }
                      aria-expanded={isExpanded}
                      className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-[#F8FBF9] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] font-semibold text-[#15803D]">
                          {t(faq.categoryLabelId, faq.categoryLabelEn)}
                        </p>
                        <p className="text-sm font-semibold text-[#182230] leading-snug">
                          {t(faq.questionId, faq.questionEn)}
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#5D677B] shrink-0 mt-1 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-[#15803D]' : ''
                        }`}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-5 pb-4 pt-0 text-xs sm:text-[13px] text-[#5D677B] leading-relaxed max-w-3xl">
                        {t(faq.answerId, faq.answerEn)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Available Services & Direct Contact (4 cols) */}
        <div className="xl:col-span-4 space-y-5">
          {/* Services List */}
          <section className="bg-white border border-[#E8EBF2] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E8EBF2]">
              <h3 className="text-base font-bold text-[#182230]">
                {t('Layanan yang Tersedia', 'Available Services')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t(
                  'Pilih layanan untuk langsung terhubung ke Admin',
                  'Choose a service to connect directly with Admin'
                )}
              </p>
            </div>
            <div className="divide-y divide-[#E8EBF2]">
              {SUPPORT_SERVICES.map((svc) => (
                <a
                  key={svc.id}
                  href={buildSupportWhatsAppUrl(
                    `${t(svc.whatsappTextId, svc.whatsappTextEn)}${
                      svc.id === 'reset_pw' || svc.id === 'reactivate'
                        ? user?.registrationId || ''
                        : ''
                    }`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-[#F8FBF9] transition-colors group"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-[#182230] group-hover:text-[#15803D]">
                      {t(svc.titleId, svc.titleEn)}
                    </p>
                    <p className="text-xs text-[#5D677B] leading-relaxed">
                      {t(svc.descId, svc.descEn)}
                    </p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#5D677B] group-hover:text-[#15803D] shrink-0 mt-0.5" />
                </a>
              ))}
            </div>
          </section>

          {/* Direct Contact Card for Unlisted Issues */}
          <section className="bg-[#0F3D2E] text-white rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5 text-[#DDF7EC]" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-snug">
                  {t('Kendala belum ada di daftar?', 'Issue not listed here?')}
                </h3>
                <p className="text-xs text-white/80 leading-relaxed mt-1">
                  {t(
                    'Hubungi langsung pemilik & admin UsahaKu untuk bantuan teknis, reset akun, atau permintaan khusus.',
                    'Reach the UsahaKu owner & admin directly for technical help, account resets, or custom requests.'
                  )}
                </p>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
              <span className="text-xs text-white/80">
                {t('Nomor Layanan', 'Support Number')}
              </span>
              <span className="text-sm font-mono tabular-nums font-bold text-[#DDF7EC]">
                {SUPPORT_PHONE_DISPLAY}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row xl:flex-col gap-2">
              <a
                href={directWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F3D2E] bg-white hover:bg-[#E8F8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    `Chat WhatsApp (${SUPPORT_PHONE_DISPLAY})`,
                    `WhatsApp Chat (${SUPPORT_PHONE_DISPLAY})`
                  )}
                </span>
              </a>

              <a
                href={SUPPORT_TEL_URL}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    `Telepon ${SUPPORT_PHONE_DISPLAY}`,
                    `Call ${SUPPORT_PHONE_DISPLAY}`
                  )}
                </span>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
