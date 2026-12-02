export type NutrientKind = 'fat' | 'saturatedFat' | 'sugars' | 'salt';
export type NutrientLevel = 'low' | 'medium' | 'high';

/** UK FSA front-of-pack thresholds per 100 g (low <= first, high > second). */
const THRESHOLDS: Record<NutrientKind, { low: number; high: number }> = {
  fat: { low: 3, high: 17.5 },
  saturatedFat: { low: 1.5, high: 5 },
  sugars: { low: 5, high: 22.5 },
  salt: { low: 0.3, high: 1.5 },
};

export function nutrientLevel(kind: NutrientKind, per100g: number): NutrientLevel {
  const t = THRESHOLDS[kind];
  if (per100g <= t.low) return 'low';
  if (per100g > t.high) return 'high';
  return 'medium';
}

export const LEVEL_LABEL: Record<NutrientLevel, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};
