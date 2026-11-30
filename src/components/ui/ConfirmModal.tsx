import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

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
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  tone = 'danger',
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3.5">
        <div
          className={`shrink-0 p-2.5 rounded-[12px] border ${
            tone === 'danger'
              ? 'bg-[#FDECEC] border-[#F8CACA] text-[#EF5350]'
              : 'bg-[#FEF5E7] border-[#F9DFB5] text-[#D97706]'
          }`}
        >
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-[#5D677B] leading-relaxed">{description}</p>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-[#182230] bg-white border border-[#E8EBF2] rounded-[10px] hover:bg-[#F2F4FA] transition-colors whitespace-nowrap shrink-0"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`px-4 py-2 text-sm font-semibold text-white rounded-[10px] transition-colors whitespace-nowrap shrink-0 ${
            tone === 'danger'
              ? 'bg-[#EF5350] hover:bg-[#DC3D3A]'
              : 'bg-[#F5A623] hover:bg-[#D98D13]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
