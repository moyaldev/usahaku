import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-[60] flex flex-col gap-2.5 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: (
            <span className="w-7 h-7 rounded-[8px] bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          ),
          error: (
            <span className="w-7 h-7 rounded-[8px] bg-[#FDECEC] text-[#EF5350] flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </span>
          ),
          warning: (
            <span className="w-7 h-7 rounded-[8px] bg-[#FEF5E7] text-[#F5A623] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
          ),
          info: (
            <span className="w-7 h-7 rounded-[8px] bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </span>
          ),
        };

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 bg-white border border-[#E9ECEF] rounded-[16px] p-3.5 shadow-[0_12px_32px_rgba(15,23,17,0.12)]"
          >
            {iconMap[toast.type]}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#111827]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="p-1 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] rounded-[8px] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
