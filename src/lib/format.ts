import type { Currency } from '../types/finance';

const copIntFormatter = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const copDecFormatter = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function roundMoney(value: number, _currency?: Currency): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatCopNumber(absValue: number): string {
  const rounded = roundMoney(absValue, 'COP');
  const hasCents = Math.abs(rounded - Math.trunc(rounded)) >= 0.005;
  return hasCents ? copDecFormatter.format(rounded) : copIntFormatter.format(Math.round(rounded));
}

export function formatMoney(
  amount: number,
  currency: Currency,
  options?: { showSign?: boolean; compact?: boolean },
): string {
  const safe = Number.isFinite(amount) ? roundMoney(amount, currency) : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const sign = isNegative ? '-' : options?.showSign && safe > 0 ? '+' : '';

  if (options?.compact) {
    const prefix = currency === 'USD' ? 'US$' : '$';
    if (abs >= 1_000_000) {
      const val = (abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, '');
      return `${sign}${prefix}${val}M`;
    }
    if (abs >= 1_000) {
      const val = (abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1).replace(/\.0$/, '');
      return `${sign}${prefix}${val}k`;
    }
  }

  if (currency === 'USD') {
    return `${sign}US$ ${usdFormatter.format(abs)}`;
  }
  return `${sign}$ ${formatCopNumber(abs)}`;
}

export function formatRate(rate: number): string {
  const safe = Number.isFinite(rate) ? Math.abs(rate) : 0;
  return `$ ${formatCopNumber(safe)}`;
}

/**
 * Parses a COP-formatted string where '.' is thousand separator and ',' is decimal separator
 * (e.g. "124.500,16" -> 124500.16, "1.500.000" -> 1500000).
 */
export function parseCopInput(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  const commaIdx = cleaned.indexOf(',');
  if (commaIdx !== -1) {
    const intPart = cleaned.slice(0, commaIdx).replace(/\D/g, '') || '0';
    const decPart = cleaned.slice(commaIdx + 1).replace(/\D/g, '').slice(0, 2);
    const parsed = Number(decPart ? `${intPart}.${decPart}` : intPart);
    return Number.isFinite(parsed) ? roundMoney(parsed, 'COP') : 0;
  }

  const digitsOnly = cleaned.replace(/\D/g, '');
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? roundMoney(parsed, 'COP') : 0;
}

/**
 * Parses a USD numeric string where '.' or ',' is decimal separator (e.g. "1250.50" -> 1250.5).
 */
export function parseUsdInput(raw: string): number {
  const normalized = raw.replace(/,/g, '.').replace(/[^\d.]/g, '').trim();
  if (!normalized) return 0;
  const firstDot = normalized.indexOf('.');
  if (firstDot === -1) {
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? roundMoney(parsed, 'USD') : 0;
  }
  const intPart = normalized.slice(0, firstDot).replace(/\D/g, '') || '0';
  const decPart = normalized.slice(firstDot + 1).replace(/\D/g, '').slice(0, 2);
  const parsed = Number(decPart ? `${intPart}.${decPart}` : intPart);
  return Number.isFinite(parsed) ? roundMoney(parsed, 'USD') : 0;
}

/**
 * Backwards-compatible parser by currency mode.
 */
export function parseAmountInput(raw: string, isUsd: boolean): number {
  return isUsd ? parseUsdInput(raw) : parseCopInput(raw);
}

export function formatInputInitial(amount: number, currency: Currency): string {
  if (!Number.isFinite(amount) || amount === 0) return '';
  const rounded = roundMoney(Math.abs(amount), currency);
  if (currency === 'COP') {
    const hasCents = Math.abs(rounded - Math.trunc(rounded)) >= 0.005;
    const raw = hasCents ? rounded.toFixed(2).replace('.', ',') : String(Math.round(rounded));
    return formatTypingCop(raw);
  }
  return formatTypingUsd(Number(rounded.toFixed(2)).toString());
}

/**
 * Strips all letters/symbols and formats COP live with '.' thousands and ',' up to 2 decimals
 * (e.g. "124500,16" -> "124.500,16"). Also converts a newly typed trailing '.' to ',' so
 * English iOS decimal keyboards work smoothly without breaking Backspace on thousand dots.
 */
export function formatTypingCop(raw: string, maxIntDigits = 12): string {
  let cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return '';

  // Support keyboards where the decimal key types '.' at the end of the input
  if (!cleaned.includes(',') && cleaned.endsWith('.')) {
    cleaned = `${cleaned.slice(0, -1)},`;
  }

  const commaIdx = cleaned.indexOf(',');
  if (commaIdx === -1) {
    const digits = cleaned
      .replace(/\D/g, '')
      .replace(/^0+(?=\d)/, '')
      .slice(0, maxIntDigits);
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  const intRaw = cleaned.slice(0, commaIdx).replace(/\D/g, '');
  const intDigits = (intRaw || '0')
    .replace(/^0+(?=\d)/, '')
    .slice(0, maxIntDigits);
  const decDigits = cleaned
    .slice(commaIdx + 1)
    .replace(/\D/g, '')
    .slice(0, 2);
  const formattedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedInt},${decDigits}`;
}

/**
 * Strips all letters/symbols and keeps clean USD numeric input with at most 2 decimals (e.g. 1250.50).
 */
export function formatTypingUsd(raw: string, maxIntDigits = 9): string {
  const normalized = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  if (!normalized) return '';

  const firstDot = normalized.indexOf('.');
  if (firstDot === -1) {
    return normalized.replace(/^0+(?=\d)/, '').slice(0, maxIntDigits);
  }

  const intPartRaw = normalized.slice(0, firstDot).replace(/\D/g, '');
  const intDigits = (intPartRaw || '0')
    .replace(/^0+(?=\d)/, '')
    .slice(0, maxIntDigits);
  const decDigits = normalized.slice(firstDot + 1).replace(/\D/g, '').slice(0, 2);
  return `${intDigits}.${decDigits}`;
}
