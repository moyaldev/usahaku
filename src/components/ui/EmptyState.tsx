import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="bg-white border border-[#E9ECEF] rounded-[20px] p-9 sm:p-12 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-[14px] bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] flex items-center justify-center mb-4">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-[16px] font-bold text-[#111827] tracking-tight">{title}</h3>
      <p className="text-sm text-[#6B7280] mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};
