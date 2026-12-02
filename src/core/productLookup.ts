import { formatLocalPrice, formatLocalPriceRange } from './currency';
import { idbGetProduct, idbSetProduct } from './idbCache';

export interface IngredientInsight {
  name: string;
  percentage?: string;
  role: string;
}

export interface NutritionFacts {
  servingSize?: string;
  energyKcal?: number;
  fat?: number;
  saturatedFat?: number;
  carbs?: number;
  sugars?: number;
  fiber?: number;
  protein?: number;
  salt?: number;
  sodium?: number;
  ecoscoreGrade?: string;
}

export interface StoreOffer {
  merchant: string;
  price?: string;
  currency?: string;
  condition?: string;
  availability?: string;
  title?: string;
}

export type ProductSourceName =
  | 'Open Food Facts'
  | 'Open Beauty Facts'
  | 'Open Products Facts'
  | 'Open Pet Food Facts'
  | 'UPC Global Catalog'
  | 'OpenFDA OTC Registry'
  | 'Open Library'
  | 'Wikidata'
  | 'Wikipedia'
  | 'Web Search'
  | 'My Saved Product'
  | 'Multi-Source Catalog';

export interface OpenFoodFactsProduct {
  code: string;
  found: boolean;
  fromCache?: boolean;
  sourceName?: ProductSourceName;
  classification: string;
  gs1Origin?: string;
  isAlcoholic: boolean;
  alcoholAbv?: string;
  name?: string;
  brand?: string;
  quantity?: string;
  description?: string;
  usageSummary?: string;
  safetyWarnings?: string;
  priceRange?: string;
  imageUrl?: string;
  nutriscoreGrade?: string;
  novaGroup?: number;
  additivesCount?: number;
  nutritionFacts?: NutritionFacts;
  storeOffers: StoreOffer[];
  retailStores: string[];
  highlights: string[];
  ingredientsRaw?: string;
  ingredientBreakdown: IngredientInsight[];
  fragranceNotes?: string[];
  allergens: string[];
}

export interface RawProductFields {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  serving_size?: string;
  image_front_small_url?: string;
  image_front_url?: string;
  nutriscore_grade?: string;
  ecoscore_grade?: string;
  nova_group?: number;
  ingredients_text?: string;
  allergens_tags?: string[];
  additives_tags?: string[];
  categories_tags?: string[];
  labels_tags?: string[];
  stores?: string;
  nutriments?: Record<string, unknown> & {
    alcohol?: number;
    alcohol_100g?: number;
  };
}

export interface RawUpcOffer {
  merchant?: string;
  title?: string;
  price?: number | string;
  currency?: string;
  condition?: string;
  availability?: string;
  domain?: string;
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
  offers?: RawUpcOffer[];
}

export interface RawFdaDrug {
  upc?: string;
  brandName?: string;
  genericName?: string;
  manufacturer?: string;
  productType?: string;
  route?: string;
  purpose?: string;
  activeIngredients?: string;
  inactiveIngredients?: string;
  indications?: string;
  warnings?: string;
}

export interface RawBookItem {
  title?: string;
  authors?: string[];
  publishers?: string[];
  publishDate?: string;
  numberOfPages?: number;
  subjects?: string[];
  coverUrl?: string;
}

export interface RawWikidataItem {
  label?: string;
  description?: string;
  qid?: string;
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
  openFactsSource:
    | 'Open Food Facts'
    | 'Open Beauty Facts'
    | 'Open Products Facts'
    | 'Open Pet Food Facts'
    | null;
  openFactsProduct: RawProductFields | null;
  upcItem: RawUpcItem | null;
  fdaDrug?: RawFdaDrug | null;
  bookItem?: RawBookItem | null;
  wikidataItem?: RawWikidataItem | null;
}

interface ServerlessSearchApiPayload {
  query: string;
  openFactsItems?: Array<{
    sourceName:
      | 'Open Food Facts'
      | 'Open Beauty Facts'
      | 'Open Products Facts'
      | 'Open Pet Food Facts';
    product: RawProductFields;
  }>;
  upcItems?: RawUpcItem[];
  fdaItems?: RawFdaDrug[];
  wikiSummary?: { title: string; extract: string; thumbnailUrl?: string } | null;
  wikidataItems?: Array<{ id: string; label: string; description: string; url: string }>;
  webSummary?: { title: string; description: string; url: string; imageUrl?: string } | null;
}

export function inferNonFoodClassification(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(roll-?on|deodorant|antiperspirant|deo)\b/.test(lower)) {
    return 'Deodorant & Roll-On';
  }
  if (/\b(parfum|perfume|eau de|cologne|fragrance|scent|mist|toilette)\b/.test(lower)) {
    return 'Perfume & Fragrance';
  }
  if (/\b(cream|lotion|serum|soap|shampoo|conditioner|cleanser|moisturizer|cosmetic|balm|lipstick|mascara|sunscreen|spf|skincare|body wash)\b/.test(lower)) {
    return 'Cosmetics & Skincare';
  }
  if (/\b(detergent|bleach|cleaner|disinfectant|laundry|dishwash|fabric softener|air freshener|spray|polish|stain remover|toilet|floor)\b/.test(lower)) {
    return 'Household & Cleaning';
  }
  if (/\b(charger|cable|battery|headphone|speaker|lamp|bulb|kettle|blender|adapter|usb|hdmi|router|keyboard|mouse)\b/.test(lower)) {
    return 'Electronics & Appliances';
  }
  if (/\b(tablet|capsule|syrup|ointment|pain|relief|vitamin|supplement|medicine|drug|antiseptic)\b/.test(lower)) {
    return 'Medicine & Health';
  }
  return 'Online Product Match';
}

const PRODUCT_CACHE_KEY = 'mumscan_product_cache_v2';
const MEMORY_CACHE = new Map<string, OpenFoodFactsProduct>();

const PRODUCT_FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'serving_size',
  'image_front_small_url',
  'image_front_url',
  'nutriscore_grade',
  'ecoscore_grade',
  'nova_group',
  'ingredients_text',
  'allergens_tags',
  'additives_tags',
  'categories_tags',
  'labels_tags',
  'stores',
  'nutriments',
].join(',');

const INGREDIENT_FUNCTION_RULES: Array<{ pattern: RegExp; role: string }> = [
  { pattern: /\b(water|aqua|purified water|carbonated water|sparkling water)\b/i, role: 'Base liquid & hydration carrier' },
  { pattern: /\b(sugar|cane sugar|sucrose|fructose|glucose|dextrose|honey|maple|agave|corn syrup|maltose)\b/i, role: 'Sweetener & quick energy source' },
  { pattern: /\b(stevia|sucralose|aspartame|acesulfame|erythritol|xylitol|sorbitol|monk fruit)\b/i, role: 'Low-calorie sugar substitute (sweetener)' },
  { pattern: /\b(salt|sea salt|sodium chloride)\b/i, role: 'Flavor enhancer & natural preservative' },
  { pattern: /\b(menthol|camphor|eucalyptus|thymol|peppermint)\b/i, role: 'Cooling soothing agent (relieves itching & minor irritation)' },
  { pattern: /\b(talc|talcum|cornstarch|zea mays|kaolin|bentonite|magnesium carbonate|hydrated silica|silica)\b/i, role: 'Moisture-absorbing smooth powder base' },
  { pattern: /\b(zinc oxide|calamine|allantoin|bisabolol)\b/i, role: 'Skin protectant & calming barrier' },
  { pattern: /\b(boric acid|chlorhexidine|triclosan|benzalkonium|salicylic acid|chloroxylenol|sulfur)\b/i, role: 'Mild antiseptic / antibacterial skin agent' },
  { pattern: /\b(petrolatum|petroleum jelly|mineral oil|paraffin|lanolin|beeswax)\b/i, role: 'Protective moisture-sealing balm base' },
  { pattern: /\b(paracetamol|acetaminophen|ibuprofen|aspirin|diphenhydramine|hydrocortisone)\b/i, role: 'Active pharmaceutical relief ingredient' },
  { pattern: /\b(titanium dioxide|iron oxide|mica)\b/i, role: 'Mineral pigment & opacifier' },
  { pattern: /\b(sodium fluoride|stannous fluoride)\b/i, role: 'Enamel-strengthening cavity protectant' },
  { pattern: /\b(sodium hypochlorite|bleach|hydrogen peroxide|ammonia|isopropanol|isopropyl alcohol)\b/i, role: 'Disinfectant & stain-removing cleaning agent' },
  { pattern: /\b(sodium carbonate|washing soda|sodium percarbonate|borax|zeolite)\b/i, role: 'Household water softener & stain booster' },
  { pattern: /\b(protease|amylase|lipase|cellulase|enzymes)\b/i, role: 'Cleaning enzyme (breaks down stains & grease)' },
  { pattern: /\b(cetyl alcohol|cetearyl alcohol|stearyl alcohol|behenyl alcohol|stearic acid|palmitic acid)\b/i, role: 'Fatty skin-softening cream stabilizer & emollient' },
  { pattern: /\b(shea butter|butyrospermum parkii|aloe|panthenol|niacinamide|hyaluronic|sodium hyaluronate|ceramide|dimethicone|squalane|urea|allantoin)\b/i, role: 'Skin conditioning, barrier repair & deep hydration' },
  { pattern: /\b(retinol|retinyl|bakuchiol|peptide|collagen|adenosine|ubiquinone|coenzyme q10|alpha arbutin|kojic acid|azelaic acid)\b/i, role: 'Targeted skincare active (tone, texture & renewal)' },
  { pattern: /\b(glycolic acid|mandelic acid|gluconolactone|salicylic acid|lactic acid)\b/i, role: 'Gentle exfoliant (unclogs pores & smooths skin)' },
  { pattern: /\b(avobenzone|octinoxate|octocrylene|homosalate|ethylhexyl methoxycinnamate|zinc oxide|titanium dioxide)\b/i, role: 'UV filter / sun protection' },
  { pattern: /\b(jojoba|argan|rosehip|sweet almond|caprylic\/capric triglyceride|isopropyl myristate)\b/i, role: 'Lightweight nourishing oil / emollient' },
  { pattern: /\b(butylene glycol|propylene glycol|propanediol|betaine|sorbitol)\b/i, role: 'Humectant (draws moisture into skin)' },
  { pattern: /\b(aluminum chlorohydrate|aluminum zirconium|aluminium chlorohydrate|triethyl citrate|zinc ricinoleate)\b/i, role: 'Sweat & odor control active (roll-on / deodorant)' },
  { pattern: /\b(steareth-\d+|ppg-\d+|ceteareth-\d+|glyceryl stearate|peg-\d+|disodium edta|tetrasodium edta)\b/i, role: 'Cream / roll-on texture emulsifier & stabilizer' },
  { pattern: /\b(milk|skim milk|whole milk|cream|butter|whey|casein|lactose)\b/i, role: 'Dairy base, creaminess & protein' },
  { pattern: /\b(flour|wheat|oats|rice|barley|malt|malted barley|cornmeal|rye)\b/i, role: 'Grain base, structure & carbohydrates' },
  { pattern: /\b(hops|hop extract)\b/i, role: 'Natural bitterness, floral aroma & freshness' },
  { pattern: /\b(yeast)\b/i, role: 'Fermentation agent (rising or alcohol brewing)' },
  { pattern: /\b(alcohol denat|alcohol|ethanol|spirit|whiskey|whisky|vodka|rum|gin|wine|brandy|tequila)\b/i, role: 'Alcohol solvent / fermented or distilled spirit' },
  { pattern: /\b(parfum|fragrance|limonene|linalool|citronellol|geraniol|coumarin|eugenol|hexyl cinnamal|hydroxycitronellal|alpha-isomethyl ionone|benzyl salicylate|benzyl benzoate|citral|farnesol|essential oil)\b/i, role: 'Fragrance & aromatic scent note' },
  { pattern: /\b(sodium laureth sulfate|sodium lauryl sulfate|cocamidopropyl betaine|sodium cocoate|sodium palmate|sodium lauroyl isethionate|glycerin|glycerol)\b/i, role: 'Cleansing surfactant or skin moisturizer' },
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

export function decodeGs1CountryPrefix(barcode: string): string | undefined {
  const digits = barcode.trim();
  if (!/^\d{8,14}$/.test(digits)) return undefined;
  const ean13 = digits.length === 12 ? `0${digits}` : digits.length === 14 ? digits.slice(1) : digits;
  const prefix = Number.parseInt(ean13.slice(0, 3), 10);
  if (!Number.isFinite(prefix)) return undefined;

  if (prefix >= 0 && prefix <= 139) return 'United States & Canada';
  if (prefix >= 300 && prefix <= 379) return 'France & Monaco';
  if (prefix === 380) return 'Bulgaria';
  if (prefix >= 400 && prefix <= 440) return 'Germany';
  if ((prefix >= 450 && prefix <= 459) || (prefix >= 490 && prefix <= 499)) return 'Japan';
  if (prefix >= 460 && prefix <= 469) return 'Russia';
  if (prefix === 471) return 'Taiwan';
  if (prefix === 489) return 'Hong Kong';
  if (prefix >= 500 && prefix <= 509) return 'United Kingdom';
  if (prefix === 520 || prefix === 521) return 'Greece';
  if (prefix === 539) return 'Ireland';
  if (prefix >= 540 && prefix <= 549) return 'Belgium & Luxembourg';
  if (prefix === 560) return 'Portugal';
  if (prefix >= 570 && prefix <= 579) return 'Denmark';
  if (prefix === 590) return 'Poland';
  if (prefix === 600 || prefix === 601) return 'South Africa';
  if (prefix === 603) return 'Ghana';
  if (prefix === 608) return 'Bahrain';
  if (prefix === 611) return 'Morocco';
  if (prefix === 613) return 'Algeria';
  if (prefix === 615) return 'Nigeria';
  if (prefix === 616) return 'Kenya';
  if (prefix === 619) return 'Tunisia';
  if (prefix === 622) return 'Egypt';
  if (prefix === 628) return 'Saudi Arabia';
  if (prefix === 629) return 'United Arab Emirates';
  if (prefix >= 640 && prefix <= 649) return 'Finland';
  if (prefix >= 690 && prefix <= 699) return 'China';
  if (prefix >= 700 && prefix <= 709) return 'Norway';
  if (prefix === 729) return 'Israel';
  if (prefix >= 730 && prefix <= 739) return 'Sweden';
  if (prefix === 750) return 'Mexico';
  if (prefix >= 760 && prefix <= 769) return 'Switzerland';
  if (prefix === 779) return 'Argentina';
  if (prefix === 789 || prefix === 790) return 'Brazil';
  if (prefix >= 800 && prefix <= 839) return 'Italy';
  if (prefix >= 840 && prefix <= 849) return 'Spain';
  if (prefix === 868 || prefix === 869) return 'Turkey';
  if (prefix >= 870 && prefix <= 879) return 'Netherlands';
  if (prefix === 880) return 'South Korea';
  if (prefix === 885) return 'Thailand';
  if (prefix === 888) return 'Singapore';
  if (prefix === 890) return 'India';
  if (prefix === 893) return 'Vietnam';
  if (prefix === 899) return 'Indonesia';
  if (prefix >= 900 && prefix <= 919) return 'Austria';
  if (prefix >= 930 && prefix <= 939) return 'Australia';
  if (prefix >= 940 && prefix <= 949) return 'New Zealand';
  if (prefix === 955) return 'Malaysia';
  if (prefix === 978 || prefix === 979) return 'Book (ISBN)';
  return undefined;
}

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
  if (!product.found) return;

  const normalized: OpenFoodFactsProduct = { ...product, fromCache: true };
  void idbSetProduct(code, normalized);

  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const current = readPersistentCache();
    current[code] = normalized;
    const entries = Object.entries(current).slice(-120);
    window.localStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore localStorage 5MB cap; IndexedDB keeps up to 50,000 products
  }
}

export function cacheResolvedProduct(product: OpenFoodFactsProduct): void {
  if (!product.found || !product.code) return;
  writePersistentCache(product.code, product);
}

export interface CosmeticProfileCell {
  label: string;
  value: string;
  level?: 'low' | 'medium' | 'high';
  tag?: string;
}

/**
 * Builds food-style summary grid cells for perfumes, creams, cosmetics, skincare, and roll-ons.
 */
export function buildCosmeticProfileCells(product: OpenFoodFactsProduct): CosmeticProfileCell[] {
  const hay = `${product.classification} ${product.name ?? ''} ${product.description ?? ''} ${product.ingredientsRaw ?? ''}`.toLowerCase();
  const isPersonalCare =
    /perfume|fragrance|cosmetic|skincare|beauty|deodorant|roll-?on|cream|lotion|serum|soap|shampoo|household|cleaning|detergent|bleach|disinfectant/i.test(
      hay,
    );
  if (!isPersonalCare) return [];

  const cells: CosmeticProfileCell[] = [];
  const isPerfume = /perfume|fragrance|eau de|cologne|toilette/i.test(hay);
  const isRollOn = /roll-?on|deodorant|antiperspirant/i.test(hay);
  const isHousehold = /household|cleaning|detergent|bleach|disinfectant|laundry/i.test(hay);

  if (product.fragranceNotes && product.fragranceNotes.length > 0) {
    cells.push({
      label: isPerfume ? 'Fragrance Notes' : 'Scent Notes',
      value: product.fragranceNotes.slice(0, 4).join(', '),
      level: 'low',
      tag: `${product.fragranceNotes.length} notes`,
    });
  } else if (isPerfume) {
    cells.push({
      label: 'Fragrance Type',
      value: /eau de parfum/i.test(hay)
        ? 'Eau de Parfum'
        : /eau de toilette/i.test(hay)
          ? 'Eau de Toilette'
          : 'Fragrance',
      level: 'low',
      tag: 'Perfume',
    });
  }

  const actives = product.ingredientBreakdown
    .filter((i) => !/base liquid|preservative|stabilizer|emulsifier/i.test(i.role))
    .slice(0, 3)
    .map((i) => i.name);
  if (actives.length > 0) {
    cells.push({
      label: isRollOn ? 'Deodorant Actives' : isHousehold ? 'Cleaning Actives' : 'Key Actives',
      value: actives.join(', '),
      level: 'low',
      tag: 'Active',
    });
  }

  if (isHousehold) {
    const hasHarsh = /\b(bleach|sodium hypochlorite|ammonia|chlorine)\b/i.test(hay);
    cells.push({
      label: 'Bleach / Ammonia',
      value: hasHarsh ? 'Contains Strong Agent' : 'None Listed',
      level: hasHarsh ? 'high' : 'low',
      tag: hasHarsh ? 'Ventilate' : 'Standard',
    });
  } else {
    const hasAlcohol = product.isAlcoholic || /\b(alcohol denat|alcohol|ethanol)\b/i.test(hay);
    cells.push({
      label: 'Alcohol',
      value: hasAlcohol ? 'Contains Alcohol' : 'Alcohol-Free / None Listed',
      level: hasAlcohol ? 'medium' : 'low',
      tag: hasAlcohol ? 'Caution' : 'Gentle',
    });
  }

  if (isRollOn) {
    const hasAluminum = /\b(aluminum|aluminium)\b/i.test(hay);
    cells.push({
      label: 'Aluminum',
      value: hasAluminum ? 'Contains Aluminum Salts' : 'Aluminum-Free / None Listed',
      level: hasAluminum ? 'medium' : 'low',
      tag: hasAluminum ? 'Antiperspirant' : 'Natural',
    });
  } else {
    const hasFragrance = /\b(parfum|fragrance|limonene|linalool|citronellol|geraniol)\b/i.test(hay);
    cells.push({
      label: 'Scent / Fragrance',
      value: hasFragrance ? 'Scented Formula' : 'Unscented / None Listed',
      level: hasFragrance ? 'medium' : 'low',
      tag: hasFragrance ? 'Fragranced' : 'Mild',
    });
  }

  if (product.ingredientBreakdown.length > 0) {
    cells.push({
      label: 'Ingredients Mapped',
      value: `${product.ingredientBreakdown.length} items`,
      level: 'low',
      tag: 'Functions Ready',
    });
  }

  return cells;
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

const FRAGRANCE_NOTE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bbergamot\b/i, label: 'Bergamot' },
  { pattern: /\b(lemon|citral)\b/i, label: 'Lemon / Citrus' },
  { pattern: /\b(orange blossom|neroli)\b/i, label: 'Orange Blossom / Neroli' },
  { pattern: /\b(mandarin|tangerine|grapefruit|yuzu)\b/i, label: 'Citrus' },
  { pattern: /\blimonene\b/i, label: 'Citrus (Limonene)' },
  { pattern: /\blinalool\b/i, label: 'Floral / Lavender (Linalool)' },
  { pattern: /\b(rose|citronellol)\b/i, label: 'Rose' },
  { pattern: /\bjasmine\b/i, label: 'Jasmine' },
  { pattern: /\blavender\b/i, label: 'Lavender' },
  { pattern: /\b(iris|orris|violet|alpha-isomethyl ionone)\b/i, label: 'Iris / Violet' },
  { pattern: /\b(ylang|tuberose|peony|magnolia|freesia|gardenia)\b/i, label: 'White Floral' },
  { pattern: /\b(geranium|geraniol)\b/i, label: 'Geranium' },
  { pattern: /\bsandalwood\b/i, label: 'Sandalwood' },
  { pattern: /\b(cedar|cedarwood)\b/i, label: 'Cedarwood' },
  { pattern: /\bvetiver\b/i, label: 'Vetiver' },
  { pattern: /\bpatchouli\b/i, label: 'Patchouli' },
  { pattern: /\b(oud|agarwood)\b/i, label: 'Oud' },
  { pattern: /\boakmoss\b/i, label: 'Oakmoss' },
  { pattern: /\b(vanilla|vanillin)\b/i, label: 'Vanilla' },
  { pattern: /\b(amber|ambergris|labdanum)\b/i, label: 'Amber' },
  { pattern: /\bmusk\b/i, label: 'Musk' },
  { pattern: /\b(tonka|coumarin)\b/i, label: 'Tonka Bean' },
  { pattern: /\b(frankincense|myrrh|incense|benzoin)\b/i, label: 'Incense / Resin' },
  { pattern: /\b(leather|suede|tobacco)\b/i, label: 'Leather / Tobacco' },
  { pattern: /\b(cardamom|saffron|pink pepper|pepper|ginger|nutmeg)\b/i, label: 'Warm Spice' },
  { pattern: /\b(cinnamon|cinnamal|clove|eugenol)\b/i, label: 'Cinnamon / Clove' },
  { pattern: /\b(peach|pear|apple|plum|fig|blackcurrant|raspberry|cherry|coconut)\b/i, label: 'Fruity' },
];

/** Extracts recognizable fragrance / aromatic notes from perfume descriptions and ingredient lists. */
export function extractFragranceNotes(text?: string): string[] {
  if (!text || !text.trim()) return [];
  const notes: string[] = [];
  for (const entry of FRAGRANCE_NOTE_PATTERNS) {
    if (entry.pattern.test(text) && !notes.includes(entry.label)) {
      notes.push(entry.label);
    }
  }
  return notes.slice(0, 14);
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
    .slice(0, 35)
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

function readNum(obj: Record<string, unknown> | undefined, ...keys: string[]): number | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.round(val * 100) / 100;
    }
  }
  return undefined;
}

function cleanGrade(raw?: string): string | undefined {
  const upper = raw?.trim().toUpperCase();
  return upper && /^[A-E]$/.test(upper) ? upper : undefined;
}

function extractNutritionFacts(p: RawProductFields): NutritionFacts | undefined {
  const n = p.nutriments;
  const ecoscoreGrade = cleanGrade(p.ecoscore_grade);
  const servingSize = p.serving_size?.trim() || undefined;

  const facts: NutritionFacts = {
    servingSize,
    energyKcal: readNum(n, 'energy-kcal_100g', 'energy-kcal'),
    fat: readNum(n, 'fat_100g', 'fat'),
    saturatedFat: readNum(n, 'saturated-fat_100g', 'saturated-fat'),
    carbs: readNum(n, 'carbohydrates_100g', 'carbohydrates'),
    sugars: readNum(n, 'sugars_100g', 'sugars'),
    fiber: readNum(n, 'fiber_100g', 'fiber'),
    protein: readNum(n, 'proteins_100g', 'proteins'),
    salt: readNum(n, 'salt_100g', 'salt'),
    sodium: readNum(n, 'sodium_100g', 'sodium'),
    ecoscoreGrade,
  };

  const hasAny = Object.values(facts).some((v) => v !== undefined);
  return hasAny ? facts : undefined;
}

function extractStoreOffers(offers?: RawUpcOffer[]): StoreOffer[] {
  if (!Array.isArray(offers) || offers.length === 0) return [];
  const seen = new Set<string>();
  const cleaned: StoreOffer[] = [];

  for (const offer of offers) {
    const merchant = offer.merchant?.trim();
    if (!merchant) continue;

    let priceStr: string | undefined;
    if (typeof offer.price === 'number' && offer.price > 0) {
      priceStr = formatLocalPrice(offer.price, offer.currency || 'USD');
    } else if (typeof offer.price === 'string' && offer.price.trim()) {
      const numeric = Number(offer.price.replace(/[^0-9.]/g, ''));
      priceStr =
        Number.isFinite(numeric) && numeric > 0
          ? formatLocalPrice(numeric, offer.currency || 'USD')
          : offer.price.trim();
    }

    const dedupe = `${merchant.toLowerCase()}-${priceStr ?? ''}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);

    cleaned.push({
      merchant,
      price: priceStr,
      currency: offer.currency?.trim() || undefined,
      condition: offer.condition?.trim() || undefined,
      availability: offer.availability?.trim() || undefined,
      title: offer.title?.trim() || undefined,
    });
    if (cleaned.length >= 8) break;
  }

  return cleaned;
}

function isMultipackResellerTitle(title: string): boolean {
  return /\b(packs?\s+of|\d+\s*x\s*\d+|case\s+of|lot\s+of|bundle\s+of|bulk\s+pack|carton\s+of)\b/i.test(
    title,
  );
}

function classifyProduct(
  categories: string[],
  sourceName: ProductSourceName,
  alcoholAbvNum?: number,
  extraContext = '',
): { classification: string; isAlcoholic: boolean } {
  const joined = `${categories.join(' ')} ${extraContext}`.toLowerCase();

  if (
    sourceName === 'OpenFDA OTC Registry' ||
    /\b(dusting powder|talcum|prickly heat|medicated|ointment|balm|antiseptic|pain relief|lozenge|tablet|capsule|syrup|topical|otc drug)\b/.test(
      joined,
    )
  ) {
    return { classification: 'Medicated & Pharmacy Care', isAlcoholic: false };
  }
  if (sourceName === 'Open Library') {
    return { classification: 'Book & Media', isAlcoholic: false };
  }
  if (sourceName === 'Open Pet Food Facts') {
    return { classification: 'Pet Care & Food', isAlcoholic: false };
  }
  if (/\b(perfumes?|fragrances?|eau de parfum|eau de toilette|colognes?)\b/.test(joined)) {
    return { classification: 'Perfume & Fragrance', isAlcoholic: false };
  }
  if (
    /\b(soaps?|body wash|shower gels?|cleansers?|hand wash|shampoos?|lotions?|creams?|moisturizers?|deodorants?|toothpaste|mouthwash|sanitizer)\b/.test(
      joined,
    )
  ) {
    return { classification: 'Personal Care & Cleanser', isAlcoholic: false };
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

  const retailStores = (p.stores ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);

  const ingredientsRaw = p.ingredients_text?.trim() || undefined;
  const fragranceNotes = extractFragranceNotes(
    [p.product_name, p.brands, ingredientsRaw, categories.join(' ')].filter(Boolean).join(' '),
  );

  return {
    code: barcode,
    found: true,
    fromCache: false,
    sourceName,
    classification,
    gs1Origin: decodeGs1CountryPrefix(barcode),
    isAlcoholic,
    alcoholAbv: typeof alcoholVal === 'number' && alcoholVal > 0 ? `${alcoholVal}%` : undefined,
    name: p.product_name?.trim() || undefined,
    brand: p.brands?.trim() || undefined,
    quantity: p.quantity?.trim() || undefined,
    imageUrl: p.image_front_small_url?.trim() || p.image_front_url?.trim() || undefined,
    nutriscoreGrade: cleanGrade(p.nutriscore_grade),
    novaGroup: p.nova_group,
    additivesCount: Array.isArray(p.additives_tags) ? p.additives_tags.length : undefined,
    nutritionFacts: extractNutritionFacts(p),
    storeOffers: [],
    retailStores,
    highlights,
    ingredientsRaw,
    ingredientBreakdown: parseIngredientsWithFunctions(ingredientsRaw),
    fragranceNotes: fragranceNotes.length > 0 ? fragranceNotes : undefined,
    allergens,
  };
}

function formatPriceRange(low?: number, high?: number): string | undefined {
  return formatLocalPriceRange(low, high, 'USD');
}

/**
 * Merges Open Facts, UPCitemdb, OpenFDA, and Open Library metadata into one clean product view.
 */
export function mergeExternalProductSources(
  barcode: string,
  openFactsProduct: RawProductFields | null,
  openFactsSource:
    | 'Open Food Facts'
    | 'Open Beauty Facts'
    | 'Open Products Facts'
    | 'Open Pet Food Facts'
    | null,
  upcItem: RawUpcItem | null,
  fdaDrug?: RawFdaDrug | null,
  bookItem?: RawBookItem | null,
  wikidataItem?: RawWikidataItem | null,
): OpenFoodFactsProduct {
  const gs1Origin = decodeGs1CountryPrefix(barcode);

  if (!openFactsProduct && !upcItem && !fdaDrug && !bookItem && !wikidataItem?.label) {
    return {
      code: barcode,
      found: false,
      classification: 'Unlisted Product',
      gs1Origin,
      isAlcoholic: false,
      storeOffers: [],
      retailStores: [],
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }

  const base = openFactsProduct
    ? parseRawProductFields(barcode, openFactsProduct, openFactsSource ?? 'Open Food Facts')
    : null;

  const upcCategories = upcItem?.category ? [upcItem.category] : [];
  const primaryClassificationSource: ProductSourceName = fdaDrug
    ? 'OpenFDA OTC Registry'
    : bookItem
      ? 'Open Library'
      : base?.sourceName ?? 'UPC Global Catalog';

  const secondaryClassification = classifyProduct(
    upcCategories,
    primaryClassificationSource,
    undefined,
    `${upcItem?.title ?? ''} ${upcItem?.description ?? ''} ${fdaDrug?.genericName ?? ''} ${fdaDrug?.purpose ?? ''}`,
  );

  const isAlcoholic = Boolean(base?.isAlcoholic || secondaryClassification.isAlcoholic);
  const classification =
    fdaDrug || bookItem
      ? secondaryClassification.classification
      : base?.classification && base.classification !== 'Food & Grocery Product'
        ? base.classification
        : secondaryClassification.classification;

  const upcTitle = upcItem?.title?.trim();
  const baseName = base?.name;
  const fdaName = fdaDrug?.brandName || fdaDrug?.genericName;
  const bookName = bookItem?.title;

  let mergedName = baseName || bookName || fdaName || upcTitle || wikidataItem?.label;
  if (
    baseName &&
    upcTitle &&
    upcTitle.length > baseName.length &&
    !isMultipackResellerTitle(upcTitle)
  ) {
    mergedName = upcTitle;
  }

  const fdaIngredientsRaw = [fdaDrug?.activeIngredients, fdaDrug?.inactiveIngredients]
    .filter(Boolean)
    .join(', ');
  const ingredientsRaw = base?.ingredientsRaw || fdaIngredientsRaw || undefined;
  const ingredientBreakdown =
    base?.ingredientBreakdown && base.ingredientBreakdown.length > 0
      ? base.ingredientBreakdown
      : parseIngredientsWithFunctions(fdaIngredientsRaw);

  const highlights = [...(base?.highlights ?? [])];
  if (isAlcoholic && !highlights.some((h) => /alcohol/i.test(h))) {
    highlights.unshift('Contains Alcohol (verify ABV on bottle label)');
  }
  if (fdaDrug?.route) {
    highlights.push(`Route: ${fdaDrug.route}`);
  }
  if (fdaDrug?.purpose) {
    highlights.push(fdaDrug.purpose.slice(0, 90));
  }
  if (bookItem?.numberOfPages) {
    highlights.push(`${bookItem.numberOfPages} pages`);
  }
  if (bookItem?.publishDate) {
    highlights.push(`Published ${bookItem.publishDate}`);
  }
  if (upcItem?.category) {
    const cleanCat = upcItem.category.trim();
    if (cleanCat && !highlights.some((h) => h.toLowerCase().includes(cleanCat.toLowerCase()))) {
      highlights.push(`Category: ${cleanCat}`);
    }
  }

  const storeOffers = extractStoreOffers(upcItem?.offers);
  const priceRange = formatPriceRange(upcItem?.lowest_recorded_price, upcItem?.highest_recorded_price);

  const activeSources = [
    base?.sourceName,
    upcItem ? 'UPC Global Catalog' : null,
    fdaDrug ? 'OpenFDA OTC Registry' : null,
    bookItem ? 'Open Library' : null,
    wikidataItem?.label ? 'Wikidata' : null,
  ].filter((s): s is ProductSourceName => Boolean(s));

  const sourceName: ProductSourceName =
    activeSources.length > 1 ? 'Multi-Source Catalog' : activeSources[0] ?? 'UPC Global Catalog';

  const description =
    upcItem?.description?.trim() ||
    bookItem?.subjects?.slice(0, 4).join(' · ') ||
    fdaDrug?.purpose?.trim() ||
    wikidataItem?.description?.trim() ||
    undefined;

  const usageSummary = fdaDrug?.indications?.trim() || undefined;
  const safetyWarnings = fdaDrug?.warnings?.trim() || undefined;
  const fragranceNotes =
    base?.fragranceNotes && base.fragranceNotes.length > 0
      ? base.fragranceNotes
      : extractFragranceNotes([mergedName, description, ingredientsRaw].filter(Boolean).join(' '));

  return {
    code: barcode,
    found: true,
    fromCache: false,
    sourceName,
    classification,
    gs1Origin,
    isAlcoholic,
    alcoholAbv: base?.alcoholAbv,
    name: mergedName,
    brand:
      base?.brand ||
      upcItem?.brand?.trim() ||
      fdaDrug?.manufacturer?.trim() ||
      bookItem?.authors?.join(', ') ||
      undefined,
    quantity: base?.quantity || upcItem?.size?.trim() || undefined,
    description,
    usageSummary,
    safetyWarnings,
    priceRange,
    imageUrl: base?.imageUrl || bookItem?.coverUrl || upcItem?.images?.[0]?.trim() || undefined,
    nutriscoreGrade: base?.nutriscoreGrade,
    novaGroup: base?.novaGroup,
    additivesCount: base?.additivesCount,
    nutritionFacts: base?.nutritionFacts,
    storeOffers,
    retailStores: base?.retailStores ?? [],
    highlights: Array.from(new Set(highlights)).slice(0, 6),
    ingredientsRaw,
    ingredientBreakdown,
    fragranceNotes: fragranceNotes.length > 0 ? fragranceNotes : undefined,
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
      gs1Origin: decodeGs1CountryPrefix(barcode),
      isAlcoholic: false,
      storeOffers: [],
      retailStores: [],
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }
  return parseRawProductFields(barcode, payload.product, sourceName);
}

const WORLD_ENDPOINTS: Array<{
  origin: string;
  sourceName:
    | 'Open Food Facts'
    | 'Open Beauty Facts'
    | 'Open Products Facts'
    | 'Open Pet Food Facts';
}> = [
  { origin: 'https://world.openfoodfacts.org', sourceName: 'Open Food Facts' },
  { origin: 'https://world.openbeautyfacts.org', sourceName: 'Open Beauty Facts' },
  { origin: 'https://world.openproductsfacts.org', sourceName: 'Open Products Facts' },
  { origin: 'https://world.openpetfoodfacts.org', sourceName: 'Open Pet Food Facts' },
];

/**
 * Cache-first worldwide barcode lookup: Memory -> IndexedDB -> localStorage -> /api/product -> Direct Open Facts.
 */
export async function lookupProductByBarcode(
  barcode: string,
  signal?: AbortSignal,
  options?: { forceRefresh?: boolean },
): Promise<OpenFoodFactsProduct> {
  const cleanCode = barcode.trim();
  const gs1Origin = decodeGs1CountryPrefix(cleanCode);
  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    const cachedSync = getCachedProduct(cleanCode);
    if (cachedSync) {
      return cachedSync;
    }
  }

  if (!/^\d{8,14}$/.test(cleanCode)) {
    return {
      code: cleanCode,
      found: false,
      classification: 'Unlisted Product',
      gs1Origin,
      isAlcoholic: false,
      storeOffers: [],
      retailStores: [],
      highlights: [],
      ingredientBreakdown: [],
      allergens: [],
    };
  }

  if (!forceRefresh) {
    const cachedSync = getCachedProduct(cleanCode);
    if (cachedSync) {
      return cachedSync;
    }

    const cachedIdb = await idbGetProduct<OpenFoodFactsProduct>(cleanCode);
    if (cachedIdb && cachedIdb.found) {
      const hydrated: OpenFoodFactsProduct = {
        ...cachedIdb,
        fromCache: true,
        storeOffers: cachedIdb.storeOffers ?? [],
        retailStores: cachedIdb.retailStores ?? [],
        gs1Origin: cachedIdb.gs1Origin ?? gs1Origin,
      };
      MEMORY_CACHE.set(cleanCode, hydrated);
      return hydrated;
    }
  }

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
          payload.fdaDrug,
          payload.bookItem,
          payload.wikidataItem,
        );
        if (merged.found) {
          writePersistentCache(cleanCode, merged);
          return merged;
        }
      }
    } catch {
      // Fall through cleanly to direct client Open Facts endpoints (e.g., Vite local dev)
    }
  }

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
    gs1Origin,
    isAlcoholic: false,
    storeOffers: [],
    retailStores: [],
    highlights: [],
    ingredientBreakdown: [],
    allergens: [],
  };
}

/**
 * Searches Open Food/Beauty/Products/Pet Facts, UPCitemdb, and OpenFDA across global registries.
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

  const merged: OpenFoodFactsProduct[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: OpenFoodFactsProduct) => {
    const key = `${item.code}-${item.name ?? ''}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (/^\d{8,14}$/.test(item.code)) {
      writePersistentCache(item.code, item);
    }
    merged.push(item);
  };

  if (typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol)) {
    try {
      const apiRes = await fetch(`/api/search?q=${encodeURIComponent(clean)}`, {
        signal,
        headers: { Accept: 'application/json' },
      });
      const contentType = apiRes.headers.get('content-type') || '';
      if (apiRes.ok && contentType.includes('application/json')) {
        const payload = (await apiRes.json()) as ServerlessSearchApiPayload;

        for (const item of payload.upcItems ?? []) {
          const code = item.ean || item.upc || `upc-${Math.random().toString(36).slice(2, 8)}`;
          pushUnique(mergeExternalProductSources(code, null, null, item));
        }

        for (const entry of payload.openFactsItems ?? []) {
          const code = entry.product.code || `of-${Math.random().toString(36).slice(2, 8)}`;
          pushUnique(parseRawProductFields(code, entry.product, entry.sourceName));
        }

        for (const drug of payload.fdaItems ?? []) {
          const code = drug.upc || `fda-${Math.random().toString(36).slice(2, 8)}`;
          pushUnique(mergeExternalProductSources(code, null, null, null, drug));
        }

        if (payload.webSummary?.description) {
          const notes = extractFragranceNotes(`${clean} ${payload.webSummary.description}`);
          pushUnique({
            code: `web-${clean.slice(0, 24)}`,
            found: true,
            sourceName: 'Web Search',
            classification: inferNonFoodClassification(`${clean} ${payload.webSummary.description}`),
            isAlcoholic: false,
            name: payload.webSummary.title || clean,
            description: payload.webSummary.description,
            imageUrl: payload.webSummary.imageUrl,
            storeOffers: [],
            retailStores: [],
            highlights: ['Found via online web search'],
            ingredientBreakdown: [],
            fragranceNotes: notes.length > 0 ? notes : undefined,
            allergens: [],
          });
        }

        if (payload.wikiSummary?.extract) {
          const notes = extractFragranceNotes(`${clean} ${payload.wikiSummary.extract}`);
          pushUnique({
            code: `wiki-${clean.slice(0, 24)}`,
            found: true,
            sourceName: 'Wikipedia',
            classification: inferNonFoodClassification(`${clean} ${payload.wikiSummary.extract}`),
            isAlcoholic: false,
            name: payload.wikiSummary.title || clean,
            description: payload.wikiSummary.extract,
            imageUrl: payload.wikiSummary.thumbnailUrl,
            storeOffers: [],
            retailStores: [],
            highlights: ['Found via Wikipedia'],
            ingredientBreakdown: [],
            fragranceNotes: notes.length > 0 ? notes : undefined,
            allergens: [],
          });
        }

        for (const wd of payload.wikidataItems ?? []) {
          pushUnique({
            code: wd.id || `wd-${Math.random().toString(36).slice(2, 8)}`,
            found: true,
            sourceName: 'Wikidata',
            classification: inferNonFoodClassification(`${wd.label} ${wd.description}`),
            isAlcoholic: false,
            name: wd.label,
            description: wd.description,
            storeOffers: [],
            retailStores: [],
            highlights: ['Found via Wikidata'],
            ingredientBreakdown: [],
            allergens: [],
          });
        }

        if (merged.length > 0) {
          return merged.slice(0, 24);
        }
      }
    } catch {
      // Fall through cleanly to direct client searches
    }
  }

  const openFactsRequests = WORLD_ENDPOINTS.map(async (endpoint) => {
    try {
      const url = `${endpoint.origin}/cgi/search.pl?search_terms=${encodeURIComponent(clean)}&search_simple=1&action=process&json=1&page_size=6&fields=${PRODUCT_FIELDS}`;
      const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      const data = (await res.json()) as RawOpenSearchResponse;
      return (data.products ?? [])
        .filter((item) => Boolean(item.product_name || item.brands))
        .map((item) => {
          const code = item.code || `item-${Math.random().toString(36).slice(2, 8)}`;
          return parseRawProductFields(code, item, endpoint.sourceName);
        });
    } catch {
      return [];
    }
  });

  const fdaQuery = clean
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 4)
    .join('+AND+');

  const fdaDirectPromise = fdaQuery
    ? fetch(`https://api.fda.gov/drug/label.json?search=${fdaQuery}&limit=4`, {
        signal,
        headers: { Accept: 'application/json' },
      })
        .then(async (res) => {
          if (!res.ok) return [];
          const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
          return (json.results ?? []).map((label) => {
            const openfda = (label.openfda as Record<string, unknown> | undefined) ?? {};
            const str = (v: unknown) =>
              typeof v === 'string' ? v.trim() : Array.isArray(v) && typeof v[0] === 'string' ? v[0].trim() : undefined;
            const drug: RawFdaDrug = {
              upc: str(openfda.upc),
              brandName: str(openfda.brand_name),
              genericName: str(openfda.generic_name),
              manufacturer: str(openfda.manufacturer_name),
              route: str(openfda.route),
              purpose: str(label.purpose),
              activeIngredients: str(label.active_ingredient),
              inactiveIngredients: str(label.inactive_ingredient),
              indications: str(label.indications_and_usage),
              warnings: str(label.warnings),
            };
            const code = drug.upc || `fda-${Math.random().toString(36).slice(2, 8)}`;
            return mergeExternalProductSources(code, null, null, null, drug);
          });
        })
        .catch(() => [] as OpenFoodFactsProduct[])
    : Promise.resolve([] as OpenFoodFactsProduct[]);

  const wikidataDirectPromise = fetch(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(clean)}&language=en&limit=4&format=json&origin=*`,
    { signal, headers: { Accept: 'application/json' } },
  )
    .then(async (res) => {
      if (!res.ok) return [] as OpenFoodFactsProduct[];
      const data = (await res.json()) as {
        search?: Array<{ id?: string; label?: string; description?: string }>;
      };
      return (data.search ?? [])
        .filter((item) => Boolean(item.label && item.description))
        .map((item) => ({
          code: item.id || `wd-${Math.random().toString(36).slice(2, 8)}`,
          found: true,
          sourceName: 'Wikidata' as const,
          classification: inferNonFoodClassification(`${item.label} ${item.description}`),
          isAlcoholic: false,
          name: item.label,
          description: item.description,
          storeOffers: [],
          retailStores: [],
          highlights: ['Found via Wikidata'],
          ingredientBreakdown: [],
          allergens: [],
        }));
    })
    .catch(() => [] as OpenFoodFactsProduct[]);

  const [batches, fdaDirect, wikidataDirect] = await Promise.all([
    Promise.all(openFactsRequests),
    fdaDirectPromise,
    wikidataDirectPromise,
  ]);
  for (const list of [...batches, fdaDirect, wikidataDirect]) {
    for (const item of list) {
      pushUnique(item);
    }
  }

  return merged.slice(0, 24);
}

/**
 * Lets the user teach MumScan about a local/store-brand barcode that public registries don't list.
 * Saved to memory + IndexedDB so the next scan of that barcode shows it instantly, offline.
 */
export function saveCustomProduct(
  barcode: string,
  details: { name: string; brand?: string; ingredients?: string; notes?: string },
): OpenFoodFactsProduct {
  const ingredientsRaw = details.ingredients?.trim() || undefined;
  const product: OpenFoodFactsProduct = {
    code: barcode,
    found: true,
    fromCache: true,
    sourceName: 'My Saved Product',
    classification: 'Saved by You',
    gs1Origin: decodeGs1CountryPrefix(barcode),
    isAlcoholic: /\b(alcohol|ethanol|whisk(e)?y|vodka|wine|beer|rum|gin)\b/i.test(
      `${details.name} ${ingredientsRaw ?? ''}`,
    ),
    name: details.name.trim().slice(0, 120),
    brand: details.brand?.trim().slice(0, 80) || undefined,
    description: details.notes?.trim().slice(0, 300) || undefined,
    storeOffers: [],
    retailStores: [],
    highlights: ['Saved on this device by you'],
    ingredientsRaw,
    ingredientBreakdown: parseIngredientsWithFunctions(ingredientsRaw),
    allergens: [],
  };
  writePersistentCache(barcode, product);
  return product;
}
