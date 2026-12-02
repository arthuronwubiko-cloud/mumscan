import type { ScanFormat } from '../types/scan';

export interface BarcodeValidationResult {
  valid: boolean;
  clean: string;
  format: ScanFormat;
  reason?: string;
}

/**
 * Computes the standard GS1 modulo-10 check digit for EAN-8, UPC-A, EAN-13, or ITF-14.
 */
export function computeGs1CheckDigit(digitsWithoutCheck: string): number {
  let sum = 0;
  // Weight alternates 3, 1 from right to left (excluding check digit).
  for (let i = digitsWithoutCheck.length - 1, pos = 0; i >= 0; i--, pos++) {
    const d = Number(digitsWithoutCheck[i]);
    sum += pos % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Validates a manually typed barcode (EAN-8, UPC-A, EAN-13, ITF-14, or general alphanumeric Code 128).
 */
export function validateBarcodeInput(raw: string): BarcodeValidationResult {
  const clean = raw.replace(/[\s-]+/g, '').trim();
  if (!clean) {
    return { valid: false, clean: '', format: 'UNKNOWN', reason: 'Enter a barcode number first.' };
  }

  if (/^\d+$/.test(clean)) {
    const formatByLen: Record<number, ScanFormat> = {
      8: 'EAN_8',
      12: 'UPC_A',
      13: 'EAN_13',
      14: 'ITF',
    };
    const format = formatByLen[clean.length];
    if (format) {
      const expected = computeGs1CheckDigit(clean.slice(0, -1));
      const actual = Number(clean[clean.length - 1]);
      if (expected !== actual) {
        return {
          valid: false,
          clean,
          format,
          reason: `Invalid ${format.replace('_', '-')} check digit (expected ${expected}, got ${actual}).`,
        };
      }
      return { valid: true, clean, format };
    }
    if (clean.length >= 6 && clean.length <= 32) {
      return { valid: true, clean, format: 'CODE_128' };
    }
    return {
      valid: false,
      clean,
      format: 'UNKNOWN',
      reason: 'Barcode should be 8, 12, 13, or 14 digits (or 6+ characters).',
    };
  }

  if (clean.length >= 4 && clean.length <= 64) {
    return { valid: true, clean, format: 'CODE_128' };
  }

  return {
    valid: false,
    clean,
    format: 'UNKNOWN',
    reason: 'Enter at least 4 characters.',
  };
}
