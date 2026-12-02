export interface LocalCurrencyInfo {
  code: string;
  symbol: string;
  usdRate: number;
}

const CURRENCY_BY_CODE: Record<string, LocalCurrencyInfo> = {
  NGN: { code: 'NGN', symbol: '₦', usdRate: 1600 },
  GBP: { code: 'GBP', symbol: '£', usdRate: 0.79 },
  EUR: { code: 'EUR', symbol: '€', usdRate: 0.92 },
  CAD: { code: 'CAD', symbol: 'CA$', usdRate: 1.38 },
  AUD: { code: 'AUD', symbol: 'A$', usdRate: 1.52 },
  JPY: { code: 'JPY', symbol: '¥', usdRate: 152 },
  GHS: { code: 'GHS', symbol: 'GH₵', usdRate: 15.5 },
  KES: { code: 'KES', symbol: 'KSh', usdRate: 129 },
  ZAR: { code: 'ZAR', symbol: 'R', usdRate: 18 },
  INR: { code: 'INR', symbol: '₹', usdRate: 84 },
  USD: { code: 'USD', symbol: '$', usdRate: 1 },
};

/**
 * Infers the user's local currency from browser timezone and locale.
 */
export function detectLocalCurrency(timeZone?: string, locale?: string): LocalCurrencyInfo {
  const tz =
    timeZone ??
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '') ??
    '';
  const loc =
    (locale ?? (typeof navigator !== 'undefined' ? navigator.language : '') ?? '').toLowerCase();

  if (tz === 'Africa/Lagos' || loc.endsWith('-ng')) return CURRENCY_BY_CODE.NGN!;
  if (tz === 'Africa/Accra' || loc.endsWith('-gh')) return CURRENCY_BY_CODE.GHS!;
  if (tz === 'Africa/Nairobi' || loc.endsWith('-ke')) return CURRENCY_BY_CODE.KES!;
  if (tz === 'Africa/Johannesburg' || loc.endsWith('-za')) return CURRENCY_BY_CODE.ZAR!;
  if (tz === 'Europe/London' || loc === 'en-gb') return CURRENCY_BY_CODE.GBP!;
  if (tz.startsWith('Europe/')) return CURRENCY_BY_CODE.EUR!;
  if (tz === 'America/Toronto' || tz === 'America/Vancouver' || loc === 'en-ca') {
    return CURRENCY_BY_CODE.CAD!;
  }
  if (tz.startsWith('Australia/') || loc === 'en-au') return CURRENCY_BY_CODE.AUD!;
  if (tz === 'Asia/Tokyo' || loc.startsWith('ja')) return CURRENCY_BY_CODE.JPY!;
  if (tz === 'Asia/Kolkata' || loc.endsWith('-in')) return CURRENCY_BY_CODE.INR!;

  return CURRENCY_BY_CODE.USD!;
}

/** Converts an amount from a source currency (default USD) into the target local currency. */
export function convertCurrencyAmount(
  amount: number,
  sourceCurrency = 'USD',
  target: LocalCurrencyInfo = detectLocalCurrency(),
): number {
  const srcCode = sourceCurrency.trim().toUpperCase() || 'USD';
  if (srcCode === target.code) return amount;
  const srcRate = CURRENCY_BY_CODE[srcCode]?.usdRate ?? 1;
  const usd = amount / srcRate;
  return usd * target.usdRate;
}

/** Formats a single price in the target local currency. */
export function formatLocalPrice(
  amount: number,
  sourceCurrency = 'USD',
  target: LocalCurrencyInfo = detectLocalCurrency(),
): string {
  const converted = convertCurrencyAmount(amount, sourceCurrency, target);
  if (target.code === 'NGN' || target.code === 'JPY' || target.code === 'KES') {
    const rounded = Math.round(converted / 50) * 50 || Math.round(converted);
    return `${target.symbol}${rounded.toLocaleString('en-US')}`;
  }
  return `${target.symbol}${converted.toFixed(2)}`;
}

/** Formats a price range in the target local currency. */
export function formatLocalPriceRange(
  low?: number,
  high?: number,
  sourceCurrency = 'USD',
  target: LocalCurrencyInfo = detectLocalCurrency(),
): string | undefined {
  const validLow = typeof low === 'number' && low > 0 ? low : undefined;
  const validHigh = typeof high === 'number' && high > 0 ? high : undefined;
  if (validLow && validHigh && validHigh > validLow) {
    return `${formatLocalPrice(validLow, sourceCurrency, target)} – ${formatLocalPrice(validHigh, sourceCurrency, target)}`;
  }
  if (validLow) return `~${formatLocalPrice(validLow, sourceCurrency, target)}`;
  if (validHigh) return `~${formatLocalPrice(validHigh, sourceCurrency, target)}`;
  return undefined;
}
