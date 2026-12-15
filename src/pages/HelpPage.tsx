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
      <section className="bg-white border border-[#E9ECEF] rounded-[20px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-[12px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
            <Headset className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-[#111827] tracking-tight">
              {t('Layanan & Bantuan', 'Help & Support')}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {t('FAQ kendala & kontak admin langsung.', 'FAQ guides & direct admin support.')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={directWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[12px] transition-colors whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold text-[#111827] bg-white hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[12px] transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Copy className="w-4 h-4 text-[#6B7280]" />
            )}
            <span className="font-mono tabular-nums">{SUPPORT_PHONE_DISPLAY}</span>
          </button>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: FAQ & Kendala (8 cols) */}
        <section className="xl:col-span-8 bg-white border border-[#E9ECEF] rounded-[20px] overflow-hidden">
          <div className="p-5 border-b border-[#E9ECEF] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#111827]">
                  {t('FAQ & Solusi Kendala', 'FAQ & Troubleshooting')}
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {t(
                    `${filteredFaqs.length} panduan tersedia`,
                    `${filteredFaqs.length} guides available`
                  )}
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('Cari kendala atau kata kunci...', 'Search issues or keywords...')}
                  aria-label={t('Cari FAQ bantuan', 'Search help FAQ')}
                  className="w-full pl-9 pr-8 py-2 text-xs bg-[#F8F9FA] border border-[#E9ECEF] rounded-[11px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#22C55E]/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('Hapus kata kunci', 'Clear search')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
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
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F1F3F5] border border-[#E9ECEF] rounded-[12px]"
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
                    className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#111827] text-white shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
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
              <p className="text-sm font-semibold text-[#111827]">
                {t(
                  'Tidak ada FAQ yang cocok dengan pencarian Anda.',
                  'No FAQ entries match your search.'
                )}
              </p>
              <p className="text-xs text-[#6B7280] max-w-md mx-auto leading-relaxed">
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
                  className="px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F1F3F5] bg-white border border-[#E9ECEF] rounded-[11px] transition-colors"
                >
                  {t('Tampilkan Semua FAQ', 'Show All FAQs')}
                </button>
                <a
                  href={directWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t(`Chat ${SUPPORT_PHONE_DISPLAY}`, `Chat ${SUPPORT_PHONE_DISPLAY}`)}</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F3F5]">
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
                      className="w-full px-5 py-4 text-left flex items-start justify-between gap-4 hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] font-semibold text-[#16A34A]">
                          {t(faq.categoryLabelId, faq.categoryLabelEn)}
                        </p>
                        <p className="text-sm font-semibold text-[#111827] leading-snug">
                          {t(faq.questionId, faq.questionEn)}
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#6B7280] shrink-0 mt-1 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-[#16A34A]' : ''
                        }`}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-5 pb-4 pt-0 text-xs sm:text-[13px] text-[#6B7280] leading-relaxed max-w-3xl">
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
          <section className="bg-white border border-[#E9ECEF] rounded-[20px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E9ECEF]">
              <h3 className="text-base font-bold text-[#111827]">
                {t('Layanan yang Tersedia', 'Available Services')}
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {t(
                  'Pilih layanan untuk langsung terhubung ke Admin',
                  'Choose a service to connect directly with Admin'
                )}
              </p>
            </div>
            <div className="divide-y divide-[#F1F3F5]">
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
                  className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-[#F8F9FA] transition-colors group"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-[#111827] group-hover:text-[#16A34A]">
                      {t(svc.titleId, svc.titleEn)}
                    </p>
                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {t(svc.descId, svc.descEn)}
                    </p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#6B7280] group-hover:text-[#16A34A] shrink-0 mt-0.5" />
                </a>
              ))}
            </div>
          </section>

          {/* Direct Contact Card for Unlisted Issues */}
          <section className="bg-[#0E1610] text-white border border-[#0E1610] rounded-[20px] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-[11px] bg-[#19281D] flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5 text-[#22C55E]" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-snug">
                  {t('Kendala belum ada di daftar?', 'Issue not listed?')}
                </h3>
                <p className="text-xs text-white/65 mt-0.5">
                  {t('Hubungi admin langsung.', 'Contact admin directly.')}
                </p>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-[12px] bg-[#19281D] border border-white/10 flex items-center justify-between gap-2">
              <span className="text-xs text-white/70">
                {t('Nomor Layanan', 'Support Number')}
              </span>
              <span className="text-sm font-mono tabular-nums font-bold text-[#22C55E]">
                {SUPPORT_PHONE_DISPLAY}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row xl:flex-col gap-2">
              <a
                href={directWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0E1610] bg-white hover:bg-[#DCFCE7] rounded-[11px] transition-colors whitespace-nowrap shrink-0"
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
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-[11px] transition-colors whitespace-nowrap shrink-0"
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
