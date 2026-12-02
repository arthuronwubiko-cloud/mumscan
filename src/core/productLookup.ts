export interface IngredientInsight {
  name: string;
  percentage?: string;
  role: string;
}

export type ProductSourceName =
  | 'Open Food Facts'
  | 'Open Beauty Facts'
  | 'Open Products Facts'
  | 'UPC Global Catalog'
  | 'Multi-Source Catalog';

export interface OpenFoodFactsProduct {
  code: string;
  found: boolean;
  fromCache?: boolean;
  sourceName?: ProductSourceName;
  classification: string;
  isAlcoholic: boolean;
  alcoholAbv?: string;
  name?: string;
  brand?: string;
  quantity?: string;
  description?: string;
  priceRange?: string;
  imageUrl?: string;
  nutriscoreGrade?: string;
  novaGroup?: number;
  highlights: string[];
  ingredientsRaw?: string;
  ingredientBreakdown: IngredientInsight[];
  allergens: string[];
}

export interface RawProductFields {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  nutriscore_grade?: string;
  nova_group?: number;
  ingredients_text?: string;
  allergens_tags?: string[];
  categories_tags?: string[];
  labels_tags?: string[];
  nutriments?: {
    alcohol?: number;
    alcohol_100g?: number;
  };
}

export interface RawUpcItem {
  ean?: string;
  upc?: string;
  title?: string;
  description?: string;
  brand?: string;
  category?: string;
  size?: string;
  images?: string[];
  lowest_recorded_price?: number;
  highest_recorded_price?: number;
}

interface RawOpenProductResponse {
  status?: number;
  product?: RawProductFields;
}

interface RawOpenSearchResponse {
  products?: RawProductFields[];
}

interface ServerlessProductApiPayload {
  code: string;
  openFactsSource: 'Open Food Facts' | 'Open Beauty Facts' | 'Open Products Facts' | null;
  openFactsProduct: RawProductFields | null;
  upcItem: RawUpcItem | null;
}

const PRODUCT_CACHE_KEY = 'mumscan_product_cache_v2';
const MEMORY_CACHE = new Map<string, OpenFoodFactsProduct>();

const PRODUCT_FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'image_front_small_url',
  'nutriscore_grade',
  'nova_group',
  'ingredients_text',
  'allergens_tags',
  'categories_tags',
  'labels_tags',
  'nutriments',
].join(',');

const INGREDIENT_FUNCTION_RULES: Array<{ pattern: RegExp; role: string }> = [
  { pattern: /\b(water|aqua|purified water|carbonated water|sparkling water)\b/i, role: 'Base liquid & hydration carrier' },
  { pattern: /\b(sugar|cane sugar|sucrose|fructose|glucose|dextrose|honey|maple|agave|corn syrup|maltose)\b/i, role: 'Sweetener & quick energy source' },
  { pattern: /\b(stevia|sucralose|aspartame|acesulfame|erythritol|xylitol|sorbitol|monk fruit)\b/i, role: 'Low-calorie sugar substitute (sweetener)' },
  { pattern: /\b(salt|sea salt|sodium chloride)\b/i, role: 'Flavor enhancer & natural preservative' },
  { pattern: /\b(shea butter|aloe|panthenol|niacinamide|hyaluronic|ceramide|dimethicone)\b/i, role: 'Skin conditioning, soothing & hydration' },
  { pattern: /\b(milk|skim milk|whole milk|cream|butter|whey|casein|lactose)\b/i, role: 'Dairy base, creaminess & protein' },
  { pattern: /\b(flour|wheat|oats|rice|barley|malt|malted barley|cornmeal|rye)\b/i, role: 'Grain base, structure & carbohydrates' },
  { pattern: /\b(hops|hop extract)\b/i, role: 'Natural bitterness, floral aroma & freshness' },
  { pattern: /\b(yeast)\b/i, role: 'Fermentation agent (rising or alcohol brewing)' },
  { pattern: /\b(alcohol denat|alcohol|ethanol|spirit|whiskey|whisky|vodka|rum|gin|wine|brandy|tequila)\b/i, role: 'Alcohol solvent / fermented or distilled spirit' },
  { pattern: /\b(parfum|fragrance|limonene|linalool|citronellol|geraniol|coumarin|eugenol|essential oil)\b/i, role: 'Fragrance & aromatic scent note' },
  { pattern: /\b(sodium laureth sulfate|sodium lauryl sulfate|cocamidopropyl betaine|sodium cocoate|sodium palmate|glycerin|glycerol)\b/i, role: 'Cleansing surfactant or skin moisturizer' },
  { pattern: /\b(cocoa|chocolate|cacao)\b/i, role: 'Rich cocoa flavor & natural antioxidants' },
  { pattern: /\b(hazelnut|almond|peanut|walnut|cashew|pecan|nut)\b/i, role: 'Nut flavor, healthy fats & plant protein' },
  { pattern: /\b(palm oil|sunflower oil|olive oil|canola|rapeseed|soybean oil|coconut oil|vegetable oil|fat)\b/i, role: 'Cooking fat, smooth texture & richness' },
  { pattern: /\b(lecithin|mono-? and diglycerides|polysorbate|e322|e471)\b/i, role: 'Emulsifier (keeps oils and water blended smoothly)' },
  { pattern: /\b(citric acid|malic acid|lactic acid|tartaric acid|phosphoric acid|vinegar|acetic acid|e330)\b/i, role: 'Acidity regulator (tangy taste & keeps pH balanced)' },
  { pattern: /\b(ascorbic acid|vitamin c|tocopherol|vitamin e|rosemary extract|bht|e300|e306)\b/i, role: 'Antioxidant (protects freshness & stability)' },
  { pattern: /\b(sodium benzoate|potassium sorbate|sorbic acid|phenoxyethanol|paraben|sulfite|sulphite|nitrite|e202|e211|e220)\b/i, role: 'Preservative (prevents bacteria, mold & spoilage)' },
  { pattern: /\b(xanthan gum|guar gum|pectin|gelatin|carrageenan|agar|starch|modified starch|cellulose|carbomer|e415|e412)\b/i, role: 'Thickener & texture stabilizer' },
  { pattern: /\b(sodium bicarbonate|baking soda|baking powder|calcium phosphate)\b/i, role: 'Leavening agent (helps baked goods rise)' },
  { pattern: /\b(caffeine|taurine|guarana)\b/i, role: 'Stimulant (increases alertness)' },
  { pattern: /\b(niacin|riboflavin|thiamin|folic acid|vitamin [a-d0-9]+|iron|calcium|zinc)\b/i, role: 'Added vitamin or mineral fortification' },
  { pattern: /\b(caramel|annatto|beta-?carotene|turmeric|paprika|beetroot|ci \d+|red 40|yellow 5|blue 1|color|colour)\b/i, role: 'Coloring agent (gives visual color)' },
  { pattern: /\b(vanillin|vanilla|natural flavor|natural flavour|artificial flavor|aroma|spice|cinnamon|mint)\b/i, role: 'Flavoring & aroma profile' },
  { pattern: /\b(carbon dioxide|co2)\b/i, role: 'Carbonation (creates fizzy bubbles)' },
];

function readPersistentCache(): Record<string, OpenFoodFactsProduct> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PRODUCT_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, OpenFoodFactsProduct>) : {};
  } catch {
    return {};
  }
}

function writePersistentCache(code: string, product: OpenFoodFactsProduct): void {
  MEMORY_CACHE.set(code, product);
  if (!product.found || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = readPersistentCache();
    current[code] = { ...product, fromCache: true };
    const entries = Object.entries(current).slice(-300);
    window.localStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota errors
  }
}

export function getCachedProduct(code: string): OpenFoodFactsProduct | null {
  const mem = MEMORY_CACHE.get(code);
  if (mem) return { ...mem, fromCache: true };
  const stored = readPersistentCache()[code];
  if (stored) {
    MEMORY_CACHE.set(code, stored);
    return { ...stored, fromCache: true };
  }
  return null;
}

export function formatTag(tag: string): string {
  return tag
    .replace(/^[a-z]{2}:/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

export function inferIngredientFunction(rawName: string): string {
  for (const rule of INGREDIENT_FUNCTION_RULES) {
    if (rule.pattern.test(rawName)) {
      return rule.role;
    }
  }
  return 'Core recipe or formula component (check label if sensitive)';
}

function splitTopLevelIngredients(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of text) {
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1);

    if ((char === ',' || char === ';' || char === '•') && depth === 0) {
      const cleaned = current.trim();
      if (cleaned) parts.push(cleaned);
      current = '';
    } else {
      current += char;
    }
  }

  const tail = current.trim();
  if (tail) parts.push(tail);
  return parts;
}

export function parseIngredientsWithFunctions(ingredientsText?: string): IngredientInsight[] {
  if (!ingredientsText || !ingredientsText.trim()) return [];
  const cleanText = ingredientsText
    .replace(/^ingredients?\s*:\s*/i, '')
    .replace(/\.+$/, '')
    .trim();

  return splitTopLevelIngredients(cleanText)
    .slice(0, 30)
    .map((entry) => {
      const pctMatch = entry.match(/(\d+(?:[.,]\d+)?\s*%)/);
      const cleanName = entry
        .replace(/\(\s*\d+(?:[.,]\d+)?\s*%\s*\)/g, '')
        .replace(/^_+|_+$/g, '')
        .trim();

      return {
        name: cleanName || entry,
        percentage: pctMatch?.[1],
        role: inferIngredientFunction(cleanName || entry),
      };
    });
}

function classifyProduct(
  categories: string[],
  sourceName: ProductSourceName,
  alcoholAbvNum?: number,
  extraContext = '',
): { classification: string; isAlcoholic: boolean } {
  const joined = `${categories.join(' ')} ${extraContext}`.toLowerCase();

  if (/\b(perfumes?|fragrances?|eau de parfum|eau de toilette|colognes?)\b/.test(joined)) {
    return { classification: 'Perfume & Fragrance', isAlcoholic: false };
  }
  if (/\b(soaps?|body wash|shower gels?|cleansers?|hand wash|shampoos?)\b/.test(joined)) {
    return { classification: 'Soap & Cleanser', isAlcoholic: false };
  }
  if (sourceName === 'Open Beauty Facts') {
    return { classification: 'Beauty & Personal Care', isAlcoholic: false };
  }

  const isAlcoholic =
    (typeof alcoholAbvNum === 'number' && alcoholAbvNum > 0) ||
    /\b(alcoholic|beer|wine|whisky|whiskey|bourbon|vodka|rum|gin|liqueur|spirits|cider|champagne|liquor)\b/.test(
      joined,
    );

  if (isAlcoholic) {
    return { classification: 'Alcoholic Beverage', isAlcoholic: true };
  }
  if (/\b(beverage|drink|juice|tea|coffee|soda|water|milk)\b/.test(joined)) {
    return { classification: 'Beverage / Drink', isAlcoholic: false };
  }
  if (sourceName === 'Open Products Facts') {
    return { classification: 'Household & General Product', isAlcoholic: false };
  }
  if (sourceName === 'UPC Global Catalog') {
    return { classification: 'Retail Product', isAlcoholic: false };
  }
  return { classification: 'Food & Grocery Product', isAlcoholic: false };
}

function parseRawProductFields(
  barcode: string,
  p: RawProductFields,
  sourceName: ProductSourceName,
): OpenFoodFactsProduct {
  const allergens = (p.allergens_tags ?? []).map(formatTag).filter(Boolean);
  const categories = (p.categories_tags ?? []).map(formatTag).filter(Boolean);
  const labels = (p.labels_tags ?? []).map(formatTag).filter(Boolean);
  const alcoholVal = p.nutriments?.alcohol_100g ?? p.nutriments?.alcohol;
  const { classification, isAlcoholic } = classifyProduct(
    categories,
    sourceName,
    alcoholVal,
    `${p.product_name ?? ''} ${p.brands ?? ''}`,
  );

  const highlights: string[] = [];
  if (isAlcoholic && typeof alcoholVal === 'number' && alcoholVal > 0) {
    highlights.push(`Contains Alcohol (${alcoholVal}% vol)`);
  } else if (isAlcoholic) {
    highlights.push('Contains Alcohol (verify ABV on bottle label)');
  }
  for (const label of labels.slice(0, 4)) {
    highlights.push(label.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  if (p.nova_group === 1) {
    highlights.push('Unprocessed / Minimally Processed (NOVA 1)');
  } else if (p.nova_group === 4) {
    highlights.push('Ultra-Processed Item (NOVA 4)');
  }
  if (categories.length > 0 && highlights.length < 4) {
    highlights.push(`Category: ${categories.at(-1)}`);
  }

  return {
    code: barcode,
    found: true,
    fromCache: false,
    sourceName,
    classification,
    isAlcoholic,
    alcoholAbv: typeof alcoholVal === 'number' && alcoholVal > 0 ? `${alcoholVal}%` : undefined,
    name: p.product_name?.trim() || undefined,
    brand: p.brands?.trim() || undefined,
    quantity: p.quantity?.trim() || undefined,
    imageUrl: p.image_front_small_url?.trim() || undefined,
    nutriscoreGrade: p.nutriscore_grade?.trim().toUpperCase() || undefined,
    novaGroup: p.nova_group,
    highlights,
    ingredientsRaw: p.ingredients_text?.trim() || undefined,
    ingredientBreakdown: parseIngredientsWithFunctions(p.ingredients_text),
    allergens,
  };
}

function formatPriceRange(low?: number, high?: number): string | undefined {
  const validLow = typeof low === 'number' && low > 0 ? low : undefined;
  const validHigh = typeof high === 'number' && high > 0 ? high : undefined;
  if (validLow && validHigh && validHigh > validLow) {
    return `$${validLow.toFixed(2)} – $${validHigh.toFixed(2)}`;
  }
  if (validLow) return `~$${validLow.toFixed(2)}`;
  if (validHigh) return `~$${validHigh.toFixed(2)}`;
  return undefined;
}

/**
 * Merges Open Facts data with UPCitemdb global retail metadata so sparse bottles
 * (such as liquors, fragrances, or retail goods) show complete titles, descriptions, photos, and price guides.
 */
export function mergeExternalProductSources(
  barcode: string,
  openFactsProduct: RawProductFields | null,
  openFactsSource: 'Open Food Facts' | 'Open Beauty Facts' | 'Open Products Facts' | null,
  upcItem: RawUpcItem | null,
): OpenFoodFactsProduct {
  if (!openFactsProduct && !upcItem) {
    return {
      code: barcode,
      found: false,
      classification: 'Unlisted Product',
      isAlcoholic: false,
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }

  const base = openFactsProduct
    ? parseRawProductFields(barcode, openFactsProduct, openFactsSource ?? 'Open Food Facts')
    : null;

  const upcCategories = upcItem?.category ? [upcItem.category] : [];
  const upcClassification = classifyProduct(
    upcCategories,
    base?.sourceName ?? 'UPC Global Catalog',
    undefined,
    `${upcItem?.title ?? ''} ${upcItem?.description ?? ''}`,
  );

  const isAlcoholic = Boolean(base?.isAlcoholic || upcClassification.isAlcoholic);
  const classification = base?.classification && base.classification !== 'Food & Grocery Product'
    ? base.classification
    : upcClassification.classification;

  const upcTitle = upcItem?.title?.trim();
  const baseName = base?.name;
  const mergedName =
    upcTitle && (!baseName || upcTitle.length > baseName.length) ? upcTitle : baseName || upcTitle;

  const highlights = [...(base?.highlights ?? [])];
  if (isAlcoholic && !highlights.some((h) => /alcohol/i.test(h))) {
    highlights.unshift('Contains Alcohol (verify ABV on bottle label)');
  }
  if (upcItem?.category) {
    const cleanCat = upcItem.category.trim();
    if (cleanCat && !highlights.some((h) => h.toLowerCase().includes(cleanCat.toLowerCase()))) {
      highlights.push(`Retail Category: ${cleanCat}`);
    }
  }

  const priceRange = formatPriceRange(upcItem?.lowest_recorded_price, upcItem?.highest_recorded_price);
  const sourceName: ProductSourceName =
    base && upcItem ? 'Multi-Source Catalog' : base?.sourceName ?? 'UPC Global Catalog';

  return {
    code: barcode,
    found: true,
    fromCache: false,
    sourceName,
    classification,
    isAlcoholic,
    alcoholAbv: base?.alcoholAbv,
    name: mergedName,
    brand: base?.brand || upcItem?.brand?.trim() || undefined,
    quantity: base?.quantity || upcItem?.size?.trim() || undefined,
    description: upcItem?.description?.trim() || undefined,
    priceRange,
    imageUrl: base?.imageUrl || upcItem?.images?.[0]?.trim() || undefined,
    nutriscoreGrade: base?.nutriscoreGrade,
    novaGroup: base?.novaGroup,
    highlights: Array.from(new Set(highlights)).slice(0, 6),
    ingredientsRaw: base?.ingredientsRaw,
    ingredientBreakdown: base?.ingredientBreakdown ?? [],
    allergens: base?.allergens ?? [],
  };
}

export function parseOpenProductResponse(
  barcode: string,
  payload: RawOpenProductResponse,
  sourceName: ProductSourceName = 'Open Food Facts',
): OpenFoodFactsProduct {
  if (payload.status !== 1 || !payload.product) {
    return {
      code: barcode,
      found: false,
      classification: 'Unlisted Product',
      isAlcoholic: false,
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }
  return parseRawProductFields(barcode, payload.product, sourceName);
}

const WORLD_ENDPOINTS: Array<{
  origin: string;
  sourceName: 'Open Food Facts' | 'Open Beauty Facts' | 'Open Products Facts';
}> = [
  { origin: 'https://world.openfoodfacts.org', sourceName: 'Open Food Facts' },
  { origin: 'https://world.openbeautyfacts.org', sourceName: 'Open Beauty Facts' },
  { origin: 'https://world.openproductsfacts.org', sourceName: 'Open Products Facts' },
];

/**
 * Cache-first worldwide barcode lookup: reads local cache v2 first, queries /api/product
 * (Open Facts + UPCitemdb merged) with browser-direct fallback for local dev.
 */
export async function lookupProductByBarcode(
  barcode: string,
  signal?: AbortSignal,
): Promise<OpenFoodFactsProduct> {
  const cleanCode = barcode.trim();
  if (!/^\d{8,14}$/.test(cleanCode)) {
    return {
      code: cleanCode,
      found: false,
      classification: 'Unlisted Product',
      isAlcoholic: false,
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }

  const cached = getCachedProduct(cleanCode);
  if (cached) {
    return cached;
  }

  // 1. Prefer server-side multi-source aggregator (/api/product on Vercel)
  if (typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol)) {
    try {
      const apiRes = await fetch(`/api/product?code=${encodeURIComponent(cleanCode)}`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      const contentType = apiRes.headers.get('content-type') || '';
      if (apiRes.ok && contentType.includes('application/json')) {
        const payload = (await apiRes.json()) as ServerlessProductApiPayload;
        const merged = mergeExternalProductSources(
          cleanCode,
          payload.openFactsProduct,
          payload.openFactsSource,
          payload.upcItem,
        );
        if (merged.found) {
          writePersistentCache(cleanCode, merged);
          return merged;
        }
      }
    } catch {
      // Fall through cleanly to direct client Open Facts endpoints (e.g. Vite local dev)
    }
  }

  // 2. Direct Open Facts fallback (with 12/13-digit leading-zero variant support)
  const variants = cleanCode.length === 12 ? [`0${cleanCode}`, cleanCode] : [cleanCode];
  let sawNetworkSuccess = false;

  for (const endpoint of WORLD_ENDPOINTS) {
    for (const candidate of variants) {
      const url = `${endpoint.origin}/api/v2/product/${encodeURIComponent(candidate)}.json?fields=${PRODUCT_FIELDS}`;
      const response = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
      });

      if (response.status === 404) {
        sawNetworkSuccess = true;
        continue;
      }
      if (!response.ok) continue;

      sawNetworkSuccess = true;
      const data = (await response.json()) as RawOpenProductResponse;
      const parsed = parseOpenProductResponse(cleanCode, data, endpoint.sourceName);
      if (parsed.found) {
        writePersistentCache(cleanCode, parsed);
        return parsed;
      }
    }
  }

  if (!sawNetworkSuccess) {
    throw new Error('Could not reach worldwide product databases.');
  }

  return {
    code: cleanCode,
    found: false,
    classification: 'Unlisted Product',
    isAlcoholic: false,
    highlights: [],
    ingredientBreakdown: [],
    allergens: [],
  };
}

/**
 * Searches worldwide Open Food, Open Beauty (perfumes/soaps/cosmetics), and Open Products catalogs
 * with zero region locking.
 */
export async function searchGlobalCatalog(
  query: string,
  signal?: AbortSignal,
): Promise<OpenFoodFactsProduct[]> {
  const clean = query.trim();
  if (!clean) return [];

  if (/^\d{8,14}$/.test(clean)) {
    const exact = await lookupProductByBarcode(clean, signal);
    return exact.found ? [exact] : [];
  }

  const requests = WORLD_ENDPOINTS.map(async (endpoint) => {
    try {
      const url = `${endpoint.origin}/cgi/search.pl?search_terms=${encodeURIComponent(clean)}&search_simple=1&action=process&json=1&page_size=6&fields=${PRODUCT_FIELDS}`;
      const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      const data = (await res.json()) as RawOpenSearchResponse;
      return (data.products ?? [])
        .filter((item) => Boolean(item.product_name || item.brands))
        .map((item) => {
          const code = item.code || `item-${Math.random().toString(36).slice(2, 8)}`;
          const parsed = parseRawProductFields(code, item, endpoint.sourceName);
          if (/^\d{8,14}$/.test(code)) {
            writePersistentCache(code, parsed);
          }
          return parsed;
        });
    } catch {
      return [];
    }
  });

  const batches = await Promise.all(requests);
  const seen = new Set<string>();
  const merged: OpenFoodFactsProduct[] = [];

  for (const list of batches) {
    for (const item of list) {
      const dedupeKey = `${item.code}-${item.name ?? ''}`.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      merged.push(item);
    }
  }

  return merged.slice(0, 18);
}
