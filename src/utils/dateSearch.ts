export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

// Index follows JS Date.getDay(): 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
export const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export const WEEKDAYS_MON_FIRST = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const MONTH_ALIASES: Record<string, number> = {
  jan: 0,
  januari: 0,
  january: 0,
  feb: 1,
  peb: 1,
  februari: 1,
  pebruari: 1,
  february: 1,
  mar: 2,
  maret: 2,
  march: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  agu: 7,
  ags: 7,
  agust: 7,
  agustus: 7,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oct: 9,
  oktober: 9,
  october: 9,
  nov: 10,
  nop: 10,
  november: 10,
  nopember: 10,
  des: 11,
  dec: 11,
  desember: 11,
  december: 11,
};

const WEEKDAY_ALIASES: Record<string, number> = {
  min: 0,
  mgg: 0,
  minggu: 0,
  ahad: 0,
  sun: 0,
  sunday: 0,
  sen: 1,
  senin: 1,
  mon: 1,
  monday: 1,
  sel: 2,
  selasa: 2,
  tue: 2,
  tuesday: 2,
  rab: 3,
  rabu: 3,
  wed: 3,
  wednesday: 3,
  kam: 4,
  kamis: 4,
  thu: 4,
  thursday: 4,
  jum: 5,
  jumat: 5,
  "jum'at": 5,
  fri: 5,
  friday: 5,
  sab: 6,
  sabtu: 6,
  sat: 6,
  saturday: 6,
};

export function toISODate(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function formatReadableDateWithDay(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Pilih tanggal';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const dayShort = WEEKDAY_NAMES_ID[dt.getDay()].slice(0, 3);
  return `${dayShort}, ${d} ${MONTH_SHORT_ID[m - 1]} ${y}`;
}

export interface ParsedDateSearch {
  exactIso?: string;
  targetYear?: number;
  targetMonth?: number; // 0..11
  targetDay?: number; // 1..31
  targetWeekday?: number; // 0..6 (Sun..Sat)
  matchingIsosInView: string[];
  hint?: string;
}

function resolveMonthToken(token: string): number | undefined {
  const clean = token.toLowerCase().trim();
  if (!clean) return undefined;
  if (clean in MONTH_ALIASES) return MONTH_ALIASES[clean];
  if (clean.length >= 3) {
    const found = MONTH_NAMES_ID.findIndex((m) => m.toLowerCase().startsWith(clean));
    if (found >= 0) return found;
  }
  return undefined;
}

function resolveWeekdayToken(token: string): number | undefined {
  const clean = token.toLowerCase().replace(/[.,]/g, '').trim();
  if (!clean) return undefined;
  if (clean in WEEKDAY_ALIASES) return WEEKDAY_ALIASES[clean];
  if (clean.length >= 3) {
    const found = WEEKDAY_NAMES_ID.findIndex((w) => w.toLowerCase().startsWith(clean));
    if (found >= 0) return found;
  }
  return undefined;
}

export function parseSmartDateQuery(
  rawQuery: string,
  cursorYear: number,
  cursorMonth: number
): ParsedDateSearch {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { matchingIsosInView: [] };
  }

  // 1. Format ISO: YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    if (y >= 1900 && y <= 2100 && m >= 0 && m <= 11 && d >= 1 && d <= getDaysInMonth(y, m)) {
      const exactIso = toISODate(y, m, d);
      return {
        exactIso,
        targetYear: y,
        targetMonth: m,
        targetDay: d,
        matchingIsosInView: [exactIso],
        hint: formatReadableDateWithDay(exactIso),
      };
    }
  }

  // 2. Format Indonesia/Eropa: DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]) - 1;
    const y = Number(dmyMatch[3]);
    if (y >= 1900 && y <= 2100 && m >= 0 && m <= 11 && d >= 1 && d <= getDaysInMonth(y, m)) {
      const exactIso = toISODate(y, m, d);
      return {
        exactIso,
        targetYear: y,
        targetMonth: m,
        targetDay: d,
        matchingIsosInView: [exactIso],
        hint: formatReadableDateWithDay(exactIso),
      };
    }
  }

  // 3. Format Bulan & Tahun angka: YYYY-MM atau MM/YYYY atau MM-YYYY
  const ymMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})$/);
  if (ymMatch) {
    const y = Number(ymMatch[1]);
    const m = Number(ymMatch[2]) - 1;
    if (y >= 1900 && y <= 2100 && m >= 0 && m <= 11) {
      return {
        targetYear: y,
        targetMonth: m,
        matchingIsosInView: [],
        hint: `${MONTH_NAMES_ID[m]} ${y}`,
      };
    }
  }
  const myMatch = trimmed.match(/^(\d{1,2})[-/](\d{4})$/);
  if (myMatch) {
    const m = Number(myMatch[1]) - 1;
    const y = Number(myMatch[2]);
    if (y >= 1900 && y <= 2100 && m >= 0 && m <= 11) {
      return {
        targetYear: y,
        targetMonth: m,
        matchingIsosInView: [],
        hint: `${MONTH_NAMES_ID[m]} ${y}`,
      };
    }
  }

  // 4. Tokenisasi bebas: mendukung hari, tanggal, nama bulan, dan tahun dalam urutan apa pun
  const tokens = trimmed
    .replace(/[,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let foundYear: number | undefined;
  let foundMonth: number | undefined;
  let foundDay: number | undefined;
  let foundWeekday: number | undefined;

  for (const tok of tokens) {
    if (/^\d{4}$/.test(tok)) {
      const yr = Number(tok);
      if (yr >= 1900 && yr <= 2100) {
        foundYear = yr;
        continue;
      }
    }

    if (/^\d{1,2}$/.test(tok)) {
      const num = Number(tok);
      if (num >= 1 && num <= 31 && foundDay === undefined) {
        foundDay = num;
        continue;
      }
    }

    const mIdx = resolveMonthToken(tok);
    if (mIdx !== undefined && foundMonth === undefined) {
      foundMonth = mIdx;
      continue;
    }

    const wIdx = resolveWeekdayToken(tok);
    if (wIdx !== undefined && foundWeekday === undefined) {
      foundWeekday = wIdx;
      continue;
    }
  }

  const effectiveYear = foundYear ?? cursorYear;
  const effectiveMonth = foundMonth ?? cursorMonth;
  const maxDay = getDaysInMonth(effectiveYear, effectiveMonth);

  // Jika user menyebut tanggal spesifik + bulan (atau tahun)
  if (foundDay !== undefined && foundDay <= maxDay) {
    if (foundMonth !== undefined || foundYear !== undefined) {
      const exactIso = toISODate(effectiveYear, effectiveMonth, foundDay);
      return {
        exactIso,
        targetYear: effectiveYear,
        targetMonth: effectiveMonth,
        targetDay: foundDay,
        targetWeekday: foundWeekday,
        matchingIsosInView: [exactIso],
        hint: formatReadableDateWithDay(exactIso),
      };
    }

    // Hanya angka tanggal (misal "17"): sorot tanggal tsb di bulan yang sedang dibuka
    const iso = toISODate(effectiveYear, effectiveMonth, foundDay);
    return {
      targetYear: foundYear,
      targetMonth: foundMonth,
      targetDay: foundDay,
      targetWeekday: foundWeekday,
      matchingIsosInView: [iso],
      hint: `Tanggal ${foundDay} (${formatReadableDateWithDay(iso)})`,
    };
  }

  // Jika user menyebut hari (misal "Jumat" atau "Senin Desember 2026")
  if (foundWeekday !== undefined) {
    const matches: string[] = [];
    for (let d = 1; d <= maxDay; d++) {
      const dt = new Date(effectiveYear, effectiveMonth, d);
      if (dt.getDay() === foundWeekday) {
        matches.push(toISODate(effectiveYear, effectiveMonth, d));
      }
    }
    return {
      targetYear: foundYear,
      targetMonth: foundMonth,
      targetWeekday: foundWeekday,
      matchingIsosInView: matches,
      hint: `Semua hari ${WEEKDAY_NAMES_ID[foundWeekday]} di ${MONTH_NAMES_ID[effectiveMonth]} ${effectiveYear}`,
    };
  }

  // Jika hanya bulan dan/atau tahun
  if (foundMonth !== undefined || foundYear !== undefined) {
    return {
      targetYear: foundYear,
      targetMonth: foundMonth,
      matchingIsosInView: [],
      hint: `${MONTH_NAMES_ID[effectiveMonth]} ${effectiveYear}`,
    };
  }

  return { matchingIsosInView: [] };
}
