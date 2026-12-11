/**
 * Remove Vietnamese diacritics/accents and normalize text for case-insensitive search.
 */
export function normalizeVietnamese(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Case-insensitive & accent-insensitive Vietnamese search check.
 */
export function matchesVietnameseSearch(text: string, query: string): boolean {
  const normalizedQuery = normalizeVietnamese(query);
  if (!normalizedQuery) return true;
  return normalizeVietnamese(text).includes(normalizedQuery);
}

/**
 * Format an integer amount in VND, e.g. 30000 -> "30.000đ", -240000 -> "-240.000đ", 0 -> "0đ".
 */
export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe === 0) return '0đ';
  const sign = safe < 0 ? '-' : '';
  const absStr = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}đ`;
}

/**
 * Format an integer amount in VND with explicit '+' sign for positive numbers.
 */
export function formatSignedVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (safe > 0) return `+${formatVnd(safe)}`;
  return formatVnd(safe);
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/**
 * Return today's local date as YYYY-MM-DD.
 */
export function getTodayIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

/**
 * Return current local month as YYYY-MM.
 */
export function getCurrentMonth(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  return `${y}-${m}`;
}

/**
 * Extract YYYY-MM from a YYYY-MM-DD string (falls back to current month).
 */
export function getMonthFromDate(isoDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate.slice(0, 7);
  }
  if (/^\d{4}-\d{2}$/.test(isoDate)) {
    return isoDate;
  }
  return getCurrentMonth();
}

/**
 * Validate YYYY-MM-DD date string.
 */
export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Validate YYYY-MM month string.
 */
export function isValidMonth(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

/**
 * Format YYYY-MM-DD as DD/MM/YYYY for UI display.
 */
export function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Format YYYY-MM as "Tháng MM/YYYY" for UI display.
 */
export function formatDisplayMonth(month: string): string {
  if (!isValidMonth(month)) return month;
  const [y, m] = month.split('-');
  return `Tháng ${m}/${y}`;
}

/**
 * Format ISO timestamp string as "DD/MM/YYYY HH:mm".
 */
export function formatDisplayDateTime(isoDateTime: string): string {
  if (!isoDateTime) return '';
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) return isoDateTime;
  const d = pad2(parsed.getDate());
  const m = pad2(parsed.getMonth() + 1);
  const y = parsed.getFullYear();
  const hh = pad2(parsed.getHours());
  const mm = pad2(parsed.getMinutes());
  return `${d}/${m}/${y} ${hh}:${mm}`;
}
