export type ScanFormat =
  | 'QR_CODE'
  | 'DATA_MATRIX'
  | 'AZTEC'
  | 'PDF_417'
  | 'EAN_13'
  | 'EAN_8'
  | 'UPC_A'
  | 'UPC_E'
  | 'CODE_128'
  | 'CODE_39'
  | 'CODE_93'
  | 'ITF'
  | 'UNKNOWN';

export type PayloadKind =
  | 'url'
  | 'wifi'
  | 'contact'
  | 'email'
  | 'phone'
  | 'sms'
  | 'geo'
  | 'calendar'
  | 'product'
  | 'text';

export type SafetyLevel = 'safe' | 'caution' | 'danger';

export interface SafetyReport {
  level: SafetyLevel;
  host: string;
  protocol: string;
  warnings: string[];
  summary: string;
}

export interface WifiData {
  ssid: string;
  password: string;
  encryption: string;
  hidden: boolean;
}

export interface ContactData {
  name: string;
  phone?: string;
  email?: string;
  organization?: string;
  url?: string;
}

export interface EmailData {
  to: string;
  subject?: string;
  body?: string;
}

export interface SmsData {
  phone: string;
  message?: string;
}

export interface GeoData {
  latitude: string;
  longitude: string;
  query?: string;
  mapsUrl: string;
}

export interface CalendarData {
  title: string;
  start?: string;
  end?: string;
  location?: string;
}

export interface ProductData {
  code: string;
  lookupUrls: {
    openFoodFacts: string;
    googleShopping: string;
  };
}

export interface ParsedPayload {
  kind: PayloadKind;
  kindLabel: string;
  formatLabel: string;
  title: string;
  subtitle: string;
  rawValue: string;
  safety?: SafetyReport;
  wifi?: WifiData;
  contact?: ContactData;
  email?: EmailData;
  sms?: SmsData;
  geo?: GeoData;
  calendar?: CalendarData;
  product?: ProductData;
}

export type ScanSource = 'camera' | 'image' | 'clipboard' | 'manual' | 'sample';

export interface ScanRecord {
  id: string;
  rawValue: string;
  format: ScanFormat;
  parsed: ParsedPayload;
  scannedAt: string;
  favorite: boolean;
  batchId?: string;
  note?: string;
  source: ScanSource;
}

export type GeneratorKind = 'url' | 'wifi' | 'contact' | 'text' | 'email' | 'phone';
export type EccLevel = 'L' | 'M' | 'Q' | 'H';
export type AppTab = 'scan' | 'catalog' | 'create' | 'history' | 'platforms';
export type TextSizePreference = 'standard' | 'large';
export type AppLanguage = 'en' | 'es' | 'ja' | 'zh' | 'fr' | 'pt' | 'ar';
export type FontPreset =
  | 'editorial'
  | 'segoe'
  | 'calibri'
  | 'cambria'
  | 'georgia'
  | 'verdana'
  | 'trebuchet'
  | 'tahoma'
  | 'arial'
  | 'times'
  | 'consolas';

export interface MumDesktopBridge {
  isElectron: true;
  platform: string;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  readClipboardImage: () => Promise<string | null>;
  onClipboardScanShortcut: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    mumDesktop?: MumDesktopBridge;
  }
}
