import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { usePreferences } from '../../context/PreferencesContext';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
}) => {
  const { t } = usePreferences();
  const resolvedConfirm = confirmLabel ?? t('Ya, Lanjutkan', 'Yes, Continue');
  const resolvedCancel = cancelLabel ?? t('Batal', 'Cancel');

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div
          className={`shrink-0 w-10 h-10 rounded-xl border flex items-center justify-center ${
            tone === 'danger'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#D97706]'
          }`}
        >
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-[#5D677B] leading-relaxed pt-0.5">{description}</p>
      </div>

      <div className="mt-6 pt-4 border-t border-[#E6EBE8] flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-[#182230] bg-white border border-[#E6EBE8] rounded-xl hover:bg-[#F4F8F5] transition-colors whitespace-nowrap shrink-0"
        >
          {resolvedCancel}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-4 py-2 text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap shrink-0 ${
            tone === 'danger'
              ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
              : 'bg-[#D97706] hover:bg-[#B45309]'
          }`}
        >
          {resolvedConfirm}
        </button>
      </div>
    </Modal>
  );
};
