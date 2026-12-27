import type { Currency } from '../types/finance';

const copFormatter = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function roundMoney(value: number, currency: Currency): number {
  if (!Number.isFinite(value)) return 0;
  return currency === 'COP' ? Math.round(value) : Math.round(value * 100) / 100;
}

export function formatMoney(
  amount: number,
  currency: Currency,
  options?: { showSign?: boolean; compact?: boolean },
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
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
  return `${sign}$ ${copFormatter.format(Math.round(abs))}`;
}

export function formatRate(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return `$ ${copFormatter.format(Math.round(safe))}`;
}

/**
 * Parses numeric input cleanly for COP (integers, dots/commas as thousand separators)
 * and USD / rates (allows decimals with '.' or ',').
 */
export function parseAmountInput(raw: string, allowDecimals: boolean): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  if (!allowDecimals) {
    const digitsOnly = cleaned.replace(/[.,]/g, '');
    const parsed = Number(digitsOnly);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  const sepIndex = Math.max(lastDot, lastComma);

  if (sepIndex === -1) {
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const decimalsPart = cleaned.slice(sepIndex + 1);
  // Treat separator as decimal if 1-4 digits follow and it's not a pure thousand group with >1 sep
  const countDots = (cleaned.match(/\./g) || []).length;
  const countCommas = (cleaned.match(/,/g) || []).length;
  const isSingleSep = countDots + countCommas === 1;

  if (decimalsPart.length <= 2 || (decimalsPart.length <= 4 && (!isSingleSep || decimalsPart.length !== 3))) {
    const intPart = cleaned.slice(0, sepIndex).replace(/[.,]/g, '');
    const parsed = Number(`${intPart || '0'}.${decimalsPart}`);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  const digitsOnly = cleaned.replace(/[.,]/g, '');
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatInputInitial(amount: number, currency: Currency): string {
  if (!Number.isFinite(amount) || amount === 0) return '';
  if (currency === 'COP') {
    return formatTypingCop(String(Math.round(amount)));
  }
  return formatTypingUsd(Number(amount.toFixed(2)).toString());
}

/**
 * Strips all non-numeric characters and formats integer COP live with dot separators (e.g. 1.500.000).
 * Clamps to 12 digits max (999.999.999.999) to prevent numeric precision overflow.
 */
export function formatTypingCop(raw: string, maxDigits = 12): string {
  const digits = raw
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, maxDigits);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Strips all letters/symbols and keeps clean USD numeric input with at most 2 decimals (e.g. 1250.50).
 * Clamps integer part to 9 digits max to prevent overflow.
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
