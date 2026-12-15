import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Headset,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import {
  SUPPORT_FAQS,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_SERVICES,
  SUPPORT_TEL_URL,
  buildSupportWhatsAppUrl,
} from '../../data/supportFaq';

export const LoginSupportWidget: React.FC = () => {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(
    SUPPORT_FAQS[0]?.id ?? null
  );
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loginFaqs = SUPPORT_FAQS.filter((item) => item.showOnLogin);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_PHONE_DISPLAY);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts; direct call/WhatsApp links remain active.
    }
  };

  const generalWhatsAppUrl = buildSupportWhatsAppUrl(
    t(
      'Halo Admin UsahaKu, saya butuh bantuan terkait login / layanan yang tidak ada di daftar FAQ.',
      'Hello UsahaKu Admin, I need help with login or a service not listed in the FAQ.'
    )
  );

  return (
    <div ref={containerRef} className="fixed bottom-5 right-5 z-40">
      {/* Floating Support Panel */}
      {open && (
        <div
          role="dialog"
          aria-label={t('Layanan dan Bantuan UsahaKu', 'UsahaKu Help and Support')}
          className="fixed bottom-20 right-4 left-4 sm:left-auto sm:right-5 sm:w-[400px] max-h-[78vh] flex flex-col bg-white border border-[#E9ECEF] rounded-[20px] shadow-[0_18px_48px_rgba(14,22,16,0.2)] overflow-hidden animate-modal-in"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#0E1610] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-[#19281D] flex items-center justify-center shrink-0">
                <Headset className="w-5 h-5 text-[#22C55E]" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-tight truncate">
                  {t('Layanan & Bantuan', 'Support & Help')}
                </h3>
                <p className="text-[11px] text-white/65 truncate mt-0.5">
                  {t('FAQ Login & Layanan Resmi UsahaKu', 'Login FAQ & Official Support')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('Tutup panel bantuan', 'Close help panel')}
              className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
            {/* Available Services */}
            <section className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">
                {t('Layanan yang Tersedia', 'Available Services')}
              </p>
              <div className="divide-y divide-[#F1F3F5] border border-[#E9ECEF] rounded-[14px] bg-[#F8F9FA] overflow-hidden">
                {SUPPORT_SERVICES.map((svc) => (
                  <a
                    key={svc.id}
                    href={buildSupportWhatsAppUrl(t(svc.whatsappTextId, svc.whatsappTextEn))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5 hover:bg-white transition-colors group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111827] group-hover:text-[#16A34A]">
                        {t(svc.titleId, svc.titleEn)}
                      </p>
                      <p className="text-[11px] text-[#6B7280] leading-snug mt-0.5">
                        {t(svc.descId, svc.descEn)}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#16A34A] whitespace-nowrap shrink-0 mt-0.5">
                      {t('Ajukan', 'Request')} →
                    </span>
                  </a>
                ))}
              </div>
            </section>

            {/* Login FAQ Accordion */}
            <section className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#6B7280]">
                {t('FAQ & Kendala Login', 'FAQ & Sign-In Troubleshooting')}
              </p>
              <div className="divide-y divide-[#F1F3F5] border border-[#E9ECEF] rounded-[14px] overflow-hidden bg-white">
                {loginFaqs.map((faq) => {
                  const isExpanded = expandedFaqId === faq.id;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFaqId((prev) => (prev === faq.id ? null : faq.id))
                        }
                        aria-expanded={isExpanded}
                        className="w-full px-3.5 py-3 text-left flex items-start justify-between gap-2.5 hover:bg-[#F8F9FA] transition-colors"
                      >
                        <span className="text-xs font-semibold text-[#111827] leading-snug">
                          {t(faq.questionId, faq.questionEn)}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#6B7280] shrink-0 mt-0.5 transition-transform duration-150 ${
                            isExpanded ? 'rotate-180 text-[#16A34A]' : ''
                          }`}
                        />
                      </button>
                      {isExpanded && (
                        <div className="px-3.5 pb-3 pt-0.5 text-xs text-[#6B7280] leading-relaxed">
                          {t(faq.answerId, faq.answerEn)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Footer Fallback Direct Contact */}
          <div className="p-4 border-t border-[#E9ECEF] bg-[#F8F9FA] space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111827]">
                {t('Layanan yang dicari tidak ada?', 'Did not find what you need?')}
              </p>
              <span className="text-xs font-mono tabular-nums font-bold text-[#16A34A] shrink-0">
                {SUPPORT_PHONE_DISPLAY}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={generalWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    `Hubungi Nomor ${SUPPORT_PHONE_DISPLAY}`,
                    `Contact ${SUPPORT_PHONE_DISPLAY}`
                  )}
                </span>
              </a>

              <a
                href={SUPPORT_TEL_URL}
                title={t(`Telepon ${SUPPORT_PHONE_DISPLAY}`, `Call ${SUPPORT_PHONE_DISPLAY}`)}
                aria-label={t(`Telepon ${SUPPORT_PHONE_DISPLAY}`, `Call ${SUPPORT_PHONE_DISPLAY}`)}
                className="inline-flex items-center justify-center p-2.5 text-[#111827] bg-white hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[11px] transition-colors shrink-0"
              >
                <Phone className="w-4 h-4 text-[#16A34A]" />
              </a>

              <button
                type="button"
                onClick={() => void handleCopyPhone()}
                title={t('Salin nomor layanan', 'Copy support number')}
                aria-label={t('Salin nomor layanan', 'Copy support number')}
                className="inline-flex items-center justify-center p-2.5 text-[#111827] bg-white hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[11px] transition-colors shrink-0"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[#16A34A]" />
                ) : (
                  <Copy className="w-4 h-4 text-[#6B7280]" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Headset Launcher Button (Bottom-Right) */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={t('Buka Layanan dan Bantuan', 'Open Support and Help')}
        title={t('Layanan & Bantuan', 'Support & Help')}
        className="group inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#0F1711] hover:bg-[#1B261E] text-white shadow-[0_12px_30px_rgba(0,0,0,0.28)] border border-[#243328] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] focus-visible:ring-offset-2"
      >
        <span className="w-8 h-8 rounded-full bg-[#17221A] text-[#22C55E] flex items-center justify-center shrink-0">
          {open ? <X className="w-4 h-4" /> : <Headset className="w-5 h-5" />}
        </span>
        <span className="text-xs font-semibold pr-0.5">
          {t('Bantuan', 'Help')}
        </span>
      </button>
    </div>
  );
};
