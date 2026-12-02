import { idbGetTranslation, idbSetTranslation } from './idbCache';
import type { AppLanguage } from '../types/scan';

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  detectedLang: string;
  targetLang: string;
  fromCache: boolean;
}

export const CORE_TRANSLATION_LANGUAGES = [
  { code: 'en', label: 'English (Built-in)' },
  { code: 'es', label: 'Spanish / Español (Built-in)' },
  { code: 'ja', label: 'Japanese / 日本語 (Built-in)' },
  { code: 'zh', label: 'Chinese / 中文 (Built-in)' },
  { code: 'fr', label: 'French / Français (Built-in)' },
  { code: 'pt', label: 'Portuguese / Português (Built-in)' },
  { code: 'ar', label: 'Arabic / العربية (Built-in)' },
] as const;

export const EXTRA_ONLINE_LANGUAGES = [
  { code: 'de', label: 'German (Download via Internet)' },
  { code: 'it', label: 'Italian (Download via Internet)' },
  { code: 'ko', label: 'Korean (Download via Internet)' },
  { code: 'hi', label: 'Hindi (Download via Internet)' },
  { code: 'yo', label: 'Yoruba (Download via Internet)' },
  { code: 'ig', label: 'Igbo (Download via Internet)' },
  { code: 'ha', label: 'Hausa (Download via Internet)' },
] as const;

const TRANSLATION_CACHE_KEY = 'mumscan_translations_v1';

// Built-in offline glossary for common label words across the 7 core languages
const OFFLINE_PHRASE_BOOK: Record<string, Partial<Record<AppLanguage, string>>> = {
  water: { en: 'Water', es: 'Agua', ja: '水', zh: '水', fr: 'Eau', pt: 'Água', ar: 'ماء' },
  sugar: { en: 'Sugar', es: 'Azúcar', ja: '砂糖', zh: '糖', fr: 'Sucre', pt: 'Açúcar', ar: 'سكر' },
  salt: { en: 'Salt', es: 'Sal', ja: '塩', zh: '盐', fr: 'Sel', pt: 'Sal', ar: 'ملح' },
  milk: { en: 'Milk', es: 'Leche', ja: '牛乳', zh: '牛奶', fr: 'Lait', pt: 'Leite', ar: 'حليب' },
  ingredients: {
    en: 'Ingredients',
    es: 'Ingredientes',
    ja: '原材料名',
    zh: '配料',
    fr: 'Ingrédients',
    pt: 'Ingredientes',
    ar: 'المكونات',
  },
  alcohol: { en: 'Alcohol', es: 'Alcohol', ja: 'アルコール', zh: '酒精', fr: 'Alcool', pt: 'Álcool', ar: 'كحول' },
  perfume: { en: 'Perfume / Fragrance', es: 'Perfume', ja: '香料', zh: '香精', fr: 'Parfum', pt: 'Perfume', ar: 'عطر' },
  soap: { en: 'Soap', es: 'Jabón', ja: '石鹸', zh: '肥皂', fr: 'Savon', pt: 'Sabão', ar: 'صابون' },
};

/**
 * Automatically detects the likely language of scanned text without requiring user selection.
 */
export function detectTextLanguage(text: string): AppLanguage | 'unknown' {
  const sample = text.trim();
  if (!sample) return 'unknown';

  if (/[\u3040-\u30ff]/.test(sample)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'zh';
  if (/[\u0600-\u06ff]/.test(sample)) return 'ar';

  const lower = ` ${sample.toLowerCase()} `;
  if (/[ãõ]|\b(açúcar|água|sabão|álcool|você|não|obrigado|sabonete)\b/.test(lower) && !/[ñ¡¿]/.test(lower)) {
    return 'pt';
  }
  if (/[àâèêëîïôùûü]|\b(ingrédients|eau|sucre|lait|avec|pour|savon|parfum|merci)\b/.test(lower)) {
    return 'fr';
  }
  if (/[ñ¡¿]|\b(el|la|los|las|azúcar|leche|agua|para|con|jabón|gracias)\b/.test(lower)) {
    return 'es';
  }
  if (/[a-z]/i.test(sample)) {
    return 'en';
  }
  return 'unknown';
}

export function getLanguageDisplayName(code: string): string {
  const all = [...CORE_LANGUAGES_LABELS, ...EXTRA_ONLINE_LANGUAGES];
  return all.find((l) => l.code === code)?.label.split(' (')[0] || code.toUpperCase();
}

const CORE_LANGUAGES_LABELS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'ja', label: 'Japanese' },
  { code: 'zh', label: 'Chinese' },
  { code: 'fr', label: 'French' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ar', label: 'Arabic' },
];

function loadTranslationCache(): Record<string, string> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(TRANSLATION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveTranslationCache(cache: Record<string, string>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const entries = Object.entries(cache).slice(-200);
    window.localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildGoogleTranslateUrl(text: string, targetLang: string): string {
  const tl = targetLang === 'zh' ? 'zh-CN' : targetLang;
  return `https://translate.google.com/?sl=auto&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(text)}&op=translate`;
}

/**
 * Automatically detects source language and translates using local glossary + cache first,
 * falling back to free online translation (and caching it) for full sentences or downloaded extra languages.
 */
export async function autoTranslateText(
  text: string,
  targetLang: string,
  signal?: AbortSignal,
): Promise<TranslationResult> {
  const clean = text.trim().slice(0, 480);
  if (!clean) {
    return {
      originalText: '',
      translatedText: '',
      detectedLang: 'unknown',
      targetLang,
      fromCache: true,
    };
  }

  const detected = detectTextLanguage(clean);
  const offlineEntry = OFFLINE_PHRASE_BOOK[clean.toLowerCase()];
  if (offlineEntry && targetLang in offlineEntry) {
    return {
      originalText: clean,
      translatedText: offlineEntry[targetLang as AppLanguage]!,
      detectedLang: detected,
      targetLang,
      fromCache: true,
    };
  }

  const cacheKey = `${detected}|${targetLang}|${clean}`;
  const idbHit = await idbGetTranslation(cacheKey);
  if (idbHit) {
    return {
      originalText: clean,
      translatedText: idbHit,
      detectedLang: detected,
      targetLang,
      fromCache: true,
    };
  }

  const cache = loadTranslationCache();
  if (cache[cacheKey]) {
    void idbSetTranslation(cacheKey, cache[cacheKey]);
    return {
      originalText: clean,
      translatedText: cache[cacheKey],
      detectedLang: detected,
      targetLang,
      fromCache: true,
    };
  }

  const apiSource = detected === 'unknown' ? 'autodetect' : detected === 'zh' ? 'zh-CN' : detected;
  const apiTarget = targetLang === 'zh' ? 'zh-CN' : targetLang;
  const pair = `${apiSource}|${apiTarget}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(pair)}`;

  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Translation service returned ${res.status}`);
  }

  const json = (await res.json()) as { responseData?: { translatedText?: string } };
  const translated = json.responseData?.translatedText?.trim();
  if (!translated) {
    throw new Error('Could not translate that text right now.');
  }

  cache[cacheKey] = translated;
  saveTranslationCache(cache);
  void idbSetTranslation(cacheKey, translated);

  return {
    originalText: clean,
    translatedText: translated,
    detectedLang: detected,
    targetLang,
    fromCache: false,
  };
}
