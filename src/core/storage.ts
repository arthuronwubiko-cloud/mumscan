import { idbGetKv, idbSetKv } from './idbCache';
import type { AppLanguage, FontPreset, ScanRecord, TextSizePreference } from '../types/scan';

const HISTORY_STORAGE_KEY = 'mum_code_scanner_history_v1';
const TEXT_SIZE_STORAGE_KEY = 'mum_code_scanner_text_size_v1';
const FONT_PRESET_STORAGE_KEY = 'mum_code_scanner_font_preset_v1';
const APP_LANGUAGE_STORAGE_KEY = 'mumscan_language_v1';
const ONBOARDING_DONE_KEY = 'mumscan_onboarding_done_v1';
const RETENTION_KEY = 'mumscan_history_retention_v1';
const PRIVACY_PIN_KEY = 'mumscan_privacy_pin_hash_v1';
const QUIET_MODE_KEY = 'mumscan_quiet_mode_v1';
const MAX_HISTORY_RECORDS = 5000;
const LOCAL_MIRROR_LIMIT = 150;

export type HistoryRetentionDays = 'forever' | '30' | '90';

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

export function loadHistoryRetention(): HistoryRetentionDays {
  try {
    const raw = window.localStorage.getItem(RETENTION_KEY);
    return raw === '30' || raw === '90' ? raw : 'forever';
  } catch {
    return 'forever';
  }
}

export function saveHistoryRetention(days: HistoryRetentionDays): void {
  try {
    window.localStorage.setItem(RETENTION_KEY, days);
  } catch {
    // ignore
  }
}

/** Keeps favorites and records within the retention window (in days). */
export function pruneHistoryByRetention(
  records: ScanRecord[],
  retention: HistoryRetentionDays,
  nowMs = Date.now(),
): ScanRecord[] {
  if (retention === 'forever') return records;
  const maxAgeMs = Number(retention) * 86_400_000;
  return records.filter((rec) => {
    if (rec.favorite) return true;
    const ts = Date.parse(rec.scannedAt);
    return Number.isNaN(ts) || nowMs - ts <= maxAgeMs;
  });
}

function isValidScanRecord(item: unknown): item is ScanRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Partial<ScanRecord>;
  return (
    typeof r.id === 'string' &&
    typeof r.rawValue === 'string' &&
    typeof r.scannedAt === 'string' &&
    Boolean(r.parsed && typeof r.parsed === 'object' && typeof r.parsed.title === 'string')
  );
}

/** Parses an exported JSON backup and merges non-duplicate ScanRecords into existing history. */
export function importScanHistoryFromJson(
  rawJson: string,
  existing: ScanRecord[],
): { added: number; merged: ScanRecord[] } {
  const parsed = JSON.parse(rawJson) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Backup file must contain a JSON array of scans.');
  }
  const seenIds = new Set(existing.map((r) => r.id));
  const seenKeys = new Set(existing.map((r) => `${r.rawValue}::${r.scannedAt}`));
  const incoming: ScanRecord[] = [];
  for (const item of parsed) {
    if (!isValidScanRecord(item)) continue;
    const key = `${item.rawValue}::${item.scannedAt}`;
    if (seenIds.has(item.id) || seenKeys.has(key)) continue;
    seenIds.add(item.id);
    seenKeys.add(key);
    incoming.push(item);
  }
  const merged = [...incoming, ...existing]
    .sort((a, b) => Date.parse(b.scannedAt) - Date.parse(a.scannedAt))
    .slice(0, MAX_HISTORY_RECORDS);
  return { added: incoming.length, merged };
}

export async function hashPrivacyPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`mumscan:${clean}`));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

export function loadPrivacyPinHash(): string | null {
  try {
    return window.localStorage.getItem(PRIVACY_PIN_KEY);
  } catch {
    return null;
  }
}

export function savePrivacyPinHash(hash: string | null): void {
  try {
    if (hash) {
      window.localStorage.setItem(PRIVACY_PIN_KEY, hash);
    } else {
      window.localStorage.removeItem(PRIVACY_PIN_KEY);
    }
  } catch {
    // ignore
  }
}

export function isQuietMode(): boolean {
  try {
    return window.localStorage.getItem(QUIET_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setQuietMode(quiet: boolean): void {
  try {
    window.localStorage.setItem(QUIET_MODE_KEY, quiet ? '1' : '0');
  } catch {
    // ignore
  }
}
