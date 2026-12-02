import type { OpenFoodFactsProduct } from './productLookup';

const SENSITIVITY_KEY = 'mumscan_sensitivities_v1';

export const SENSITIVITY_SUGGESTIONS = [
  'peanut',
  'milk',
  'gluten',
  'egg',
  'soy',
  'nut',
  'alcohol',
  'menthol',
  'paraben',
  'fragrance',
];

export const SENSITIVITY_PRESETS: Array<{ label: string; items: string[] }> = [
  { label: 'Nut-Free', items: ['peanut', 'nut', 'hazelnut', 'almond', 'walnut', 'cashew'] },
  { label: 'Dairy-Free', items: ['milk', 'lactose', 'whey', 'casein', 'butter', 'cheese'] },
  { label: 'Gluten-Free', items: ['gluten', 'wheat', 'barley', 'rye'] },
  { label: 'Fragrance-Free', items: ['fragrance', 'parfum', 'linalool', 'limonene'] },
];

export function normalizeSensitivity(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
}

export function loadSensitivities(): string[] {
  try {
    const raw = window.localStorage.getItem(SENSITIVITY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string').slice(0, 40)
      : [];
  } catch {
    return [];
  }
}

export function saveSensitivities(list: string[]): void {
  try {
    const clean = Array.from(new Set(list.map(normalizeSensitivity).filter(Boolean))).slice(0, 40);
    window.localStorage.setItem(SENSITIVITY_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

/** Returns the saved triggers that appear in the product's ingredients, allergens, name or notes. */
export function findSensitivityMatches(
  product: Pick<
    OpenFoodFactsProduct,
    'ingredientsRaw' | 'allergens' | 'name' | 'isAlcoholic' | 'highlights'
  >,
  triggers: string[],
): string[] {
  const haystack = [
    product.ingredientsRaw ?? '',
    product.allergens.join(' '),
    product.name ?? '',
    product.isAlcoholic ? 'alcohol' : '',
  ]
    .join(' ')
    .toLowerCase();

  const hits: string[] = [];
  for (const raw of triggers) {
    const t = normalizeSensitivity(raw);
    if (!t) continue;
    const stem = t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t;
    if (haystack.includes(stem)) hits.push(t);
  }
  return Array.from(new Set(hits));
}
