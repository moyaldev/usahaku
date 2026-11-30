import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  const { t } = usePreferences();

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F3D2E]/40 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col bg-white border border-[#DCE5DF] rounded-2xl shadow-[0_24px_56px_-12px_rgba(15,61,46,0.22)] overflow-hidden animate-modal-in`}
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#0F3D2E] via-[#15803D] to-[#16A34A] shrink-0" />
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#F8FBF9] border-b border-[#E6EBE8]">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="text-[17px] font-bold text-[#0F3D2E] tracking-tight leading-snug"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#5D677B] mt-1 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Tutup jendela', 'Close dialog')}
            className="p-2 -mr-1.5 text-[#5D677B] hover:text-[#182230] hover:bg-white border border-transparent hover:border-[#E6EBE8] rounded-xl transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
