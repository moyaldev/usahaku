import React, { useLayoutEffect, useRef } from 'react';
import { formatThousandsDots, stripNonDigits } from '../../utils/formatters';

export interface FormattedNumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string | number;
  onValueChange: (rawValue: string) => void;
  allowDecimal?: boolean;
  maxNumeric?: number;
}

function normalizeDecimalRaw(input: string): { raw: string; display: string } {
  if (!input) return { raw: '', display: '' };
  // Convert comma to dot if user typed Indonesian decimal comma, keep digits and one separator
  let cleaned = input.replace(/[^\d.,]/g, '');
  // If user typed multiple dots, assume existing thousands dots unless trailing/decimal intent
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx !== -1) {
    const intPart = stripNonDigits(cleaned.slice(0, commaIdx));
    const fracPart = cleaned.slice(commaIdx + 1).replace(/\D+/g, '').slice(0, 4);
    const safeInt = intPart || '0';
    return {
      raw: `${safeInt}.${fracPart}`,
      display: `${formatThousandsDots(safeInt)},${fracPart}`,
    };
  }
  const dotCount = (cleaned.match(/\./g) || []).length;
  if (dotCount === 1) {
    const [left, right] = cleaned.split('.');
    // If right side is 1-2 digits (like 0.5 or 11.5), treat as decimal
    if (right.length <= 2) {
      const safeInt = stripNonDigits(left) || '0';
      const fracPart = right.replace(/\D+/g, '');
      return {
        raw: `${safeInt}.${fracPart}`,
        display: `${formatThousandsDots(safeInt)},${fracPart}`,
      };
    }
  }
  const digits = stripNonDigits(cleaned);
  return {
    raw: digits,
    display: formatThousandsDots(digits),
  };
}

function formatStoredDecimalDisplay(val: string | number): string {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (s.includes('.')) {
    const [left, right] = s.split('.');
    const safeInt = stripNonDigits(left) || '0';
    const frac = right.replace(/\D+/g, '').slice(0, 4);
    return frac ? `${formatThousandsDots(safeInt)},${frac}` : `${formatThousandsDots(safeInt)},`;
  }
  return formatThousandsDots(s);
}

export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  value,
  onValueChange,
  allowDecimal = false,
  maxNumeric,
  onBlur,
  ...rest
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaretDigitsRef = useRef<number | null>(null);

  const displayValue = allowDecimal
    ? formatStoredDecimalDisplay(value)
    : formatThousandsDots(value);

  useLayoutEffect(() => {
    const targetDigits = pendingCaretDigitsRef.current;
    if (targetDigits === null) return;
    pendingCaretDigitsRef.current = null;
    const el = inputRef.current;
    if (!el || document.activeElement !== el) return;

    let count = 0;
    let caretPos = 0;
    const text = el.value;
    for (let i = 0; i < text.length; i++) {
      if (/\d|,/.test(text[i])) {
        count++;
      }
      caretPos = i + 1;
      if (count >= targetDigits) break;
    }
    if (targetDigits === 0) caretPos = 0;
    try {
      el.setSelectionRange(caretPos, caretPos);
    } catch {
      // ignore selection error on unsupported input states
    }
  }, [displayValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawInput = e.target.value;
    const selStart = e.target.selectionStart ?? rawInput.length;
    const digitsBeforeCaret = (rawInput.slice(0, selStart).match(/\d|,/g) || []).length;
    pendingCaretDigitsRef.current = digitsBeforeCaret;

    if (allowDecimal) {
      const { raw } = normalizeDecimalRaw(rawInput);
      onValueChange(raw);
      return;
    }

    let nextRaw = stripNonDigits(rawInput);
    if (nextRaw && typeof maxNumeric === 'number' && Number(nextRaw) > maxNumeric) {
      nextRaw = String(Math.floor(maxNumeric));
    }
    onValueChange(nextRaw);
  };

  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={displayValue}
      onChange={handleChange}
      onBlur={onBlur}
    />
  );
};
