import { describe, expect, it } from 'vitest';
import { parseScanPayload } from '../parser';
import {
  exportHistoryToCsv,
  exportHistoryToJson,
  exportHistoryToTxt,
  sanitizeCsvCell,
} from '../storage';
import type { ScanRecord } from '../../types/scan';

describe('storage exports', () => {
  it('neutralizes CSV spreadsheet formula injection and escapes quotes', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1234')).toBe('"\'+1234"');
    expect(sanitizeCsvCell('-SUM(A1)')).toBe('"\'-SUM(A1)"');
    expect(sanitizeCsvCell('@evil')).toBe('"\'@evil"');
  });

  it('exports CSV, JSON, and TXT consistently', () => {
    const record: ScanRecord = {
      id: '1',
      rawValue: 'https://example.com',
      format: 'QR_CODE',
      parsed: parseScanPayload('https://example.com', 'QR_CODE'),
      scannedAt: '2026-12-02T08:00:00.000Z',
      favorite: true,
      source: 'sample',
    };

    const csv = exportHistoryToCsv([record]);
    expect(csv).toContain('"Website Link"');
    expect(csv).toContain('"https://example.com"');

    const json = JSON.parse(exportHistoryToJson([record])) as ScanRecord[];
    expect(json).toHaveLength(1);
    expect(json[0]?.id).toBe('1');

    const txt = exportHistoryToTxt([record]);
    expect(txt).toContain('example.com');
    expect(txt).toContain('Favorite');
  });
});
