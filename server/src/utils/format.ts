const ID_MONTHS: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

const ID_MONTH_NAMES = [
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

const ID_MONTH_SHORT = [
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

export function formatRupiahDigits(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatRupiah(amount: number): string {
  return `Rp ${formatRupiahDigits(amount)}`;
}

export function parseRupiahToInt(raw: string | number | undefined | null, fallback = 0): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : fallback;
  }
  if (!raw) return fallback;
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (!digits) return fallback;
  const parsed = parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getTodayWIBISO(offsetDays = 0): string {
  const wibMs = Date.now() + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

export function parseIndonesianDateToISO(input?: string | null): string {
  if (input) {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 3) {
      const day = parseInt(parts[0], 10);
      const monthIdx = ID_MONTHS[parts[1].toLowerCase()];
      const year = parseInt(parts[2], 10);
      if (!isNaN(day) && !isNaN(year) && monthIdx !== undefined) {
        const d = new Date(Date.UTC(year, monthIdx, day));
        return d.toISOString().slice(0, 10);
      }
    }
  }
  return getTodayWIBISO(7);
}

export function formatISOToIndonesianDate(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return '-';
  let d: Date;
  if (dateInput instanceof Date) {
    d = dateInput;
  } else {
    const str = String(dateInput).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (match) {
      d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    } else {
      d = new Date(dateInput);
    }
  }
  if (isNaN(d.getTime())) return String(dateInput);
  const day = d.getUTCDate();
  const dayStr = day < 10 ? `0${day}` : `${day}`;
  const monthStr = ID_MONTH_NAMES[d.getUTCMonth()] || 'Januari';
  return `${dayStr} ${monthStr} ${d.getUTCFullYear()}`;
}

export function formatTimestampLabel(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '';

  // Konversi ke WIB (UTC+7) secara deterministik
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = wib.getUTCDate();
  const month = ID_MONTH_SHORT[wib.getUTCMonth()] || 'Jan';
  const year = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year} • ${hh}:${mm} WIB`;
}

