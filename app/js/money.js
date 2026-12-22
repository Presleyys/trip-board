// Amounts are whole numbers of the smallest unit (cents, pence, yen), which
// avoids rounding errors when adding up.
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'JPY', 'CHF', 'SEK', 'NOK', 'DKK', 'ISK', 'PLN', 'CZK', 'HUF', 'TRY', 'MXN', 'BRL', 'INR', 'THB', 'SGD', 'HKD', 'KRW', 'CNY', 'TWD', 'VND', 'IDR', 'PHP', 'MYR', 'AED', 'KWD', 'ZAR', 'MAD', 'EGP'];

export function isCurrency(code) {
  return typeof code === 'string' && /^[A-Z]{3}$/.test(code) && Intl.supportedValuesOf('currency').includes(code);
}
export const digits = code =>
  new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;

export const showMoney = (minor, code) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(minor / 10 ** digits(code));

export const toInput = (minor, code) => (minor / 10 ** digits(code)).toFixed(digits(code));

// Understands 1234.50, 1,234.50, 1.234,50 and 12,50. Returns null if unclear.
export function parseMoney(text, code) {
  let s = String(text ?? '').replace(/[\s'’]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    s = dot > comma ? s.replaceAll(',', '') : s.replaceAll('.', '').replace(',', '.');
  } else if (comma >= 0) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replaceAll(',', '') : s.replace(',', '.');
  }
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const places = digits(code), frac = m[2] ?? '';
  if (frac.length > places) return null;
  const minor = Number(m[1] + frac.padEnd(places, '0'));
  return minor <= 1e13 ? minor : null;
}

export const rescale = (minor, from, to) => Math.round(minor * 10 ** (digits(to) - digits(from)));
