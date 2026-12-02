import {
  parseIngredientsWithFunctions,
  searchGlobalCatalog,
  type IngredientInsight,
  type OpenFoodFactsProduct,
} from './productLookup';
import { decodeImageSource } from './scannerEngine';
import { detectTextLanguage } from './translator';
import type { ScanFormat } from '../types/scan';

export interface VisualPrediction {
  label: string;
  confidence: number;
}

export interface WikiOverview {
  title: string;
  extract: string;
  thumbnailUrl?: string;
}

export interface InAppLensResult {
  previewUrl: string;
  barcode?: { rawValue: string; format: ScanFormat };
  predictions: VisualPrediction[];
  ocrText: string;
  suggestedQuery?: string;
  detectedLanguage: string;
  directIngredients: IngredientInsight[];
  catalogMatches: OpenFoodFactsProduct[];
  wikiOverview?: WikiOverview;
}

const NOISE_WORDS = new Set([
  'ingredients',
  'ingredient',
  'ingrédients',
  'ingredientes',
  'contains',
  'nutrition',
  'facts',
  'net',
  'wt',
  'ml',
  'oz',
  'fl',
  'made',
  'distributed',
  'best',
  'before',
  'serving',
  'size',
  'calories',
  'total',
  'fat',
  'sodium',
  'sugar',
  'protein',
  'the',
  'and',
  'for',
  'with',
  'from',
]);

let cachedMobileNet: {
  classify: (
    img: HTMLImageElement,
    topk?: number,
  ) => Promise<Array<{ className: string; probability: number }>>;
} | null = null;

/**
 * Extracts an ingredients block from photographed packaging OCR text.
 */
export function extractIngredientsSnippet(rawText: string): string | undefined {
  if (!rawText || !rawText.trim()) return undefined;
  const match = rawText.match(
    /(?:ingredients?|ingrédients?|ingredientes?|active\s+ingredients?|المكونات)\s*[:：]\s*([\s\S]+)/i,
  );
  if (!match?.[1]) return undefined;

  const afterColon = match[1]
    .split(/\n\s*\n|(?:contains|allergen|nutrition|distributed by|manufactured|keep cool|directions)/i)[0]
    ?.replace(/\s+/g, ' ')
    .trim();

  return afterColon && afterColon.length > 2 ? afterColon : undefined;
}

/**
 * Picks 2-4 clean product/brand terms from noisy OCR text for automatic catalog search.
 */
export function extractSearchTermsFromOcr(rawText: string): string {
  if (!rawText || !rawText.trim()) return '';
  const tokens = rawText
    .replace(/[^a-zA-Z0-9À-ÿ\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !NOISE_WORDS.has(t.toLowerCase()));

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    unique.push(token);
    if (unique.length >= 4) break;
  }

  return unique.join(' ');
}

function readBlobAsDataUrl(blob: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read photo preview.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read photo preview.'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load photo into visual lens.'));
    img.src = src;
  });
}

/**
 * Downscales large 12MP–48MP phone photos before running OCR / MobileNet so mobile Safari/Chrome stays responsive.
 */
export async function downscaleImageForLens(
  file: File | Blob,
  maxDimension = 1280,
): Promise<string> {
  const dataUrl = await readBlobAsDataUrl(file);
  if (typeof document === 'undefined') return dataUrl;

  try {
    const img = await loadImage(dataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height || Math.max(width, height) <= maxDimension) {
      return dataUrl;
    }

    const scale = maxDimension / Math.max(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } catch {
    return dataUrl;
  }
}

async function classifyImageWithMobileNet(img: HTMLImageElement): Promise<VisualPrediction[]> {
  try {
    if (!cachedMobileNet) {
      await import('@tensorflow/tfjs');
      const mobilenet = await import('@tensorflow-models/mobilenet');
      cachedMobileNet = await mobilenet.load({ version: 2, alpha: 0.5 });
    }
    const raw = await cachedMobileNet.classify(img, 3);
    return raw.map((item) => ({
      label: item.className,
      confidence: Math.round(item.probability * 100),
    }));
  } catch {
    return [];
  }
}

const TESSERACT_LANG: Record<string, string> = {
  es: 'spa',
  ja: 'jpn',
  zh: 'chi_sim',
  fr: 'fra',
  pt: 'por',
  ar: 'ara',
};

/** English is always included (most labels carry it); the app language is added when different. */
export function ocrLanguagesFor(appLanguage: string): string {
  const extra = TESSERACT_LANG[appLanguage];
  return extra ? `eng+${extra}` : 'eng';
}

async function readTextWithTesseract(source: string, languages = 'eng'): Promise<string> {
  try {
    const tesseract = await import('tesseract.js');
    const result = await tesseract.recognize(source, languages);
    return result.data?.text?.trim() ?? '';
  } catch {
    return '';
  }
}

export async function fetchWikipediaOverview(
  topic: string,
  signal?: AbortSignal,
): Promise<WikiOverview | undefined> {
  const cleanTopic = topic.split(',')[0]?.trim();
  if (!cleanTopic || cleanTopic.length < 2) return undefined;

  const trySummary = async (title: string): Promise<WikiOverview | undefined> => {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      type?: string;
      title?: string;
      extract?: string;
      thumbnail?: { source?: string };
    };
    if (data.type === 'disambiguation' || !data.extract) return undefined;
    return {
      title: data.title || title,
      extract: data.extract,
      thumbnailUrl: data.thumbnail?.source,
    };
  };

  try {
    const direct = await trySummary(cleanTopic);
    if (direct) return direct;

    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(cleanTopic)}&limit=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl, { signal, headers: { Accept: 'application/json' } });
    if (!searchRes.ok) return undefined;
    const searchJson = (await searchRes.json()) as [string, string[], string[], string[]];
    const bestTitle = searchJson?.[1]?.[0];
    if (!bestTitle) return undefined;
    return await trySummary(bestTitle);
  } catch {
    return undefined;
  }
}

/**
 * In-app Visual Lens pipeline: decodes barcodes, runs downscaled on-device MobileNet & OCR,
 * extracts photographed ingredients + functions, searches global catalogs, and loads an overview.
 */
export async function analyzePhotoInApp(
  file: File | Blob,
  onProgress?: (step: string) => void,
  appLanguage = 'en',
): Promise<InAppLensResult> {
  onProgress?.('Checking for barcodes or QR codes...');
  let barcode: { rawValue: string; format: ScanFormat } | undefined;
  try {
    const decoded = await decodeImageSource(file);
    barcode = { rawValue: decoded.rawValue, format: decoded.format };
  } catch {
    barcode = undefined;
  }

  onProgress?.('Optimizing photo for fast label reading...');
  const previewUrl = await downscaleImageForLens(file, 1280);

  onProgress?.('Identifying item & reading printed text...');
  const img = await loadImage(previewUrl);
  const [predictions, ocrText] = await Promise.all([
    classifyImageWithMobileNet(img),
    readTextWithTesseract(previewUrl, ocrLanguagesFor(appLanguage)),
  ]);

  try {
    window.sessionStorage.setItem('mumscan_last_label_text', ocrText);
  } catch {
    // ignore storage errors
  }

  onProgress?.('Matching ingredients & worldwide catalogs...');
  const ingredientsSnippet = extractIngredientsSnippet(ocrText);
  const directIngredients = parseIngredientsWithFunctions(ingredientsSnippet);
  const ocrQuery = extractSearchTermsFromOcr(ocrText);
  const topVisualTerm = predictions[0]?.label.split(',')[0]?.trim() || '';
  const searchQuery = ocrQuery || topVisualTerm;

  const findCatalogMatches = async (): Promise<OpenFoodFactsProduct[]> => {
    if (barcode) {
      return searchGlobalCatalog(barcode.rawValue).catch(() => []);
    }
    if (!searchQuery) return [];
    const firstTry = await searchGlobalCatalog(searchQuery).catch(() => []);
    if (firstTry.length > 0) return firstTry;

    const words = ocrQuery.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const leadTry = await searchGlobalCatalog(words.slice(0, 2).join(' ')).catch(() => []);
      if (leadTry.length > 0) return leadTry;
    }
    if (words.length >= 3) {
      const tailTry = await searchGlobalCatalog(words.slice(-2).join(' ')).catch(() => []);
      if (tailTry.length > 0) return tailTry;
    }
    if (words.length >= 1 && words[0]!.length >= 4) {
      return searchGlobalCatalog(words[0]!).catch(() => []);
    }
    return [];
  };

  const [catalogMatches, wikiOverview] = await Promise.all([
    findCatalogMatches(),
    fetchWikipediaOverview(ocrQuery || topVisualTerm),
  ]);

  return {
    previewUrl,
    barcode,
    predictions,
    ocrText,
    suggestedQuery: searchQuery || undefined,
    detectedLanguage: detectTextLanguage(ocrText),
    directIngredients,
    catalogMatches,
    wikiOverview,
  };
}
