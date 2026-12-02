import { idbGetKv, idbSetKv } from './idbCache';
import type { AppLanguage, FontPreset, ScanRecord, TextSizePreference } from '../types/scan';

const HISTORY_STORAGE_KEY = 'mum_code_scanner_history_v1';
const TEXT_SIZE_STORAGE_KEY = 'mum_code_scanner_text_size_v1';
const FONT_PRESET_STORAGE_KEY = 'mum_code_scanner_font_preset_v1';
const APP_LANGUAGE_STORAGE_KEY = 'mumscan_language_v1';
const ONBOARDING_DONE_KEY = 'mumscan_onboarding_done_v1';
const MAX_HISTORY_RECORDS = 5000;
const LOCAL_MIRROR_LIMIT = 150;

const VALID_APP_LANGUAGES = new Set<AppLanguage>(['en', 'es', 'ja', 'zh', 'fr', 'pt', 'ar']);

const VALID_FONT_PRESETS = new Set<FontPreset>([
  'editorial',
  'segoe',
  'calibri',
  'cambria',
  'georgia',
  'verdana',
  'trebuchet',
  'tahoma',
  'arial',
  'times',
  'consolas',
]);

export function loadScanHistory(): ScanRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScanRecord[]) : [];
  } catch {
    return [];
  }
}

export async function loadScanHistoryAsync(): Promise<ScanRecord[]> {
  const fromIdb = await idbGetKv<ScanRecord[]>('history');
  if (Array.isArray(fromIdb) && fromIdb.length > 0) {
    return fromIdb.slice(0, MAX_HISTORY_RECORDS);
  }
  return loadScanHistory();
}

export function saveScanHistory(records: ScanRecord[]): void {
  const capped = records.slice(0, MAX_HISTORY_RECORDS);
  void idbSetKv('history', capped);

  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(capped.slice(0, LOCAL_MIRROR_LIMIT)));
  } catch {
    // Ignore localStorage 5MB quota limits; full history stays in IndexedDB
  }
}

export function loadTextSizePreference(): TextSizePreference {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'standard';
  }
  try {
    return window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY) === 'large'
      ? 'large'
      : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveTextSizePreference(pref: TextSizePreference): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(TEXT_SIZE_STORAGE_KEY, pref);
  } catch {
    // Ignore storage errors
  }
}

export function loadFontPreset(): FontPreset {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'editorial';
  }
  try {
    const saved = window.localStorage.getItem(FONT_PRESET_STORAGE_KEY) as FontPreset | null;
    return saved && VALID_FONT_PRESETS.has(saved) ? saved : 'editorial';
  } catch {
    return 'editorial';
  }
}

export function saveFontPreset(preset: FontPreset): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(FONT_PRESET_STORAGE_KEY, preset);
  } catch {
    // Ignore storage errors
  }
}

export function loadAppLanguage(): AppLanguage {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'en';
  }
  try {
    const saved = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY) as AppLanguage | null;
    return saved && VALID_APP_LANGUAGES.has(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

export function saveAppLanguage(lang: AppLanguage): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

export function isOnboardingDone(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return true;
  }
  try {
    return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingDone(): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Neutralizes Excel / Apple Numbers CSV formula injection and applies RFC-4180 quoting.
 */
export function sanitizeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportHistoryToCsv(records: ScanRecord[]): string {
  const headers = [
    'Date',
    'Category',
    'Title',
    'Safety',
    'Code Type',
    'Favorite',
    'Source',
    'Note',
    'Content',
  ];
  const rows = records.map((rec) =>
    [
      rec.scannedAt,
      rec.parsed.kindLabel,
      rec.parsed.title,
      rec.parsed.safety?.level ?? 'n/a',
      rec.parsed.formatLabel,
      rec.favorite ? 'Yes' : 'No',
      rec.source,
      rec.note ?? '',
      rec.rawValue,
    ]
      .map(sanitizeCsvCell)
      .join(','),
  );
  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function exportHistoryToJson(records: ScanRecord[]): string {
  return JSON.stringify(records, null, 2);
}

export function exportHistoryToTxt(records: ScanRecord[]): string {
  if (records.length === 0) {
    return 'No saved scans yet.\n';
  }
  return records
    .map((rec, index) => {
      const lines = [
        `${index + 1}. [${rec.parsed.kindLabel}] ${rec.parsed.title}`,
        `   Scanned: ${new Date(rec.scannedAt).toLocaleString()}`,
        `   Type: ${rec.parsed.formatLabel}${rec.favorite ? ' · ★ Favorite' : ''}`,
      ];
      if (rec.parsed.safety) {
        lines.push(`   Safety: ${rec.parsed.safety.level.toUpperCase()} — ${rec.parsed.safety.summary}`);
      }
      lines.push(`   Content: ${rec.rawValue}`);
      return lines.join('\n');
    })
    .join('\n\n');
}
