export interface Money {
  amount: number;
  currency: string;
}

/** Set these two to how this site writes numbers and dates. Getting them wrong gives wrong values, not errors. */
const DECIMAL_MARK: '.' | ',' = '.'; // '.' for 1,234.50   ',' for 1.234,50
const DATE_ORDER: 'dmy' | 'mdy' = 'dmy'; // 'dmy' for 28/01/2027   'mdy' for 01/28/2027

export const clean = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** "1,234.50" -> 1234.5. Anything that does not fit the site's format gives null, never a guess. */
export function parseNumber(text: string, mark: '.' | ',' = DECIMAL_MARK): number | null {
  const [group, decimal] = mark === '.' ? [',', '\\.'] : ['\\.', ','];
  const plain = clean(text).replace(/[ '’]/g, '');
  if (!new RegExp(`^-?(\\d+|\\d{1,3}(${group}\\d{3})+)(${decimal}\\d+)?$`).test(plain)) return null;
  return Number(plain.replaceAll(mark === '.' ? ',' : '.', '').replace(',', '.'));
}

/** "3,368.10 USD" or "USD 3,368.10" -> { amount: 3368.1, currency: "USD" } */
export function parseMoney(text: string, mark: '.' | ',' = DECIMAL_MARK): Money | null {
  const match = clean(text).match(/^(?:([A-Z]{3}) ?(-?[\d.,'’ ]+)|(-?[\d.,'’ ]+?) ?([A-Z]{3}))$/);
  const amount = match && parseNumber(match[2] ?? match[3], mark);
  return match && amount !== null ? { amount, currency: match[1] ?? match[4] } : null;
}

/** "28/01/2027 1:00 AM" -> "2027-01-28". Also takes 28-01-2027 and 28.01.2027. */
export function parseDate(text: string, order: 'dmy' | 'mdy' = DATE_ORDER): string | null {
  const match = clean(text).match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/);
  if (!match) return null;
  const [day, month] = order === 'dmy' ? [match[1], match[2]] : [match[2], match[1]];
  const date = `${match[3]}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const real = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(date) ? date : null;
}

/** "22/12/2026 8:10 PM" or "22/12/2026 20:10" -> "2026-12-22T20:10" (the site's local time, no zone given) */
export function parseDateTime(text: string, order: 'dmy' | 'mdy' = DATE_ORDER): string | null {
  const date = parseDate(text, order);
  const time = clean(text).match(/ (\d{1,2}):(\d{2})(?::\d{2})?(?: ?([AP])M)?$/i);
  if (!date || !time) return null;
  const hour = time[3] ? (Number(time[1]) % 12) + (time[3].toUpperCase() === 'P' ? 12 : 0) : Number(time[1]);
  return `${date}T${String(hour).padStart(2, '0')}:${time[2]}`;
}
