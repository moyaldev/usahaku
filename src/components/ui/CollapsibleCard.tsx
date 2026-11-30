import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleCardProps {
  title: string;
  subtitle?: string;
  countLabel?: string;
  icon?: React.ReactNode;
  headerAction?: React.ReactNode;
  defaultOpen?: boolean;
  tone?: 'default' | 'warning' | 'success';
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleCard: React.FC<CollapsibleCardProps> = ({
  title,
  subtitle,
  countLabel,
  icon,
  headerAction,
  defaultOpen = true,
  tone = 'default',
  children,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  const toneText =
    tone === 'warning'
      ? 'text-[#B45309]'
      : tone === 'success'
      ? 'text-[#15803D]'
      : 'text-[#5D677B]';

  return (
    <section
      className={`bg-white border border-[#E6EBE8] rounded-2xl shadow-[0_2px_10px_rgba(15,61,46,0.035)] overflow-hidden transition-shadow duration-200 hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] ${className}`}
    >
      <div className="px-5 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 flex items-center gap-3 text-left group"
        >
          {icon && (
            <span className="w-9 h-9 rounded-xl bg-[#F4F8F5] border border-[#E6EBE8] flex items-center justify-center shrink-0">
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="text-[15px] font-bold text-[#182230] tracking-tight truncate">
                {title}
              </h3>
              {countLabel && (
                <>
                  <span className="text-[#CBD5E1]" aria-hidden="true">
                    ·
                  </span>
                  <span className={`text-xs font-semibold font-mono tabular-nums ${toneText}`}>
                    {countLabel}
                  </span>
                </>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-[#5D677B] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <span className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5D677B] group-hover:bg-[#F4F8F5] group-hover:text-[#182230] transition-colors shrink-0">
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </span>
        </button>

        {headerAction && (
          <div className="shrink-0 pl-2 border-l border-[#E6EBE8]">{headerAction}</div>
        )}
      </div>

      {isOpen && (
        <div className="border-t border-[#E6EBE8] bg-white px-5 pb-4 pt-1">{children}</div>
      )}
    </section>
  );
};
