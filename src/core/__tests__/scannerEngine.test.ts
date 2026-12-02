import { describe, expect, it } from 'vitest';
import { isValidGtinCheckDigit } from '../scannerEngine';

describe('isValidGtinCheckDigit', () => {
  it('accepts valid EAN-13, UPC-A, and EAN-8 barcodes', () => {
    expect(isValidGtinCheckDigit('3017620422003')).toBe(true); // Nutella EAN-13
    expect(isValidGtinCheckDigit('5449000000996')).toBe(true); // Coca-Cola EAN-13
    expect(isValidGtinCheckDigit('082184090466')).toBe(true); // Jack Daniel's UPC-A
    expect(isValidGtinCheckDigit('96385074')).toBe(true); // Valid EAN-8
  });

  it('rejects misread barcodes with invalid check digits', () => {
    expect(isValidGtinCheckDigit('3017620422004')).toBe(false);
    expect(isValidGtinCheckDigit('5449000000997')).toBe(false);
    expect(isValidGtinCheckDigit('082184090465')).toBe(false);
    expect(isValidGtinCheckDigit('96385075')).toBe(false);
  });

  it('rejects non-numeric strings and passes non-GTIN numeric serials', () => {
    expect(isValidGtinCheckDigit('ABC123')).toBe(false);
    expect(isValidGtinCheckDigit('1234567890')).toBe(true);
  });
});
