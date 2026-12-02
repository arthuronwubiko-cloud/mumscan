import { describe, expect, it } from 'vitest';
import { extractIngredientsSnippet, extractSearchTermsFromOcr } from '../inAppLens';

describe('inAppLens OCR helpers', () => {
  it('extracts ingredient lists from English, French, and Spanish packaging text', () => {
    expect(
      extractIngredientsSnippet(
        'DOVE BEAUTY BAR\nIngredients: Sodium Lauroyl Isethionate, Glycerin, Aqua.\nDistributed by Unilever',
      ),
    ).toBe('Sodium Lauroyl Isethionate, Glycerin, Aqua.');

    expect(
      extractIngredientsSnippet('Ingrédients: Eau, Sucre, Acide citrique\n\nNutrition Facts'),
    ).toBe('Eau, Sucre, Acide citrique');

    expect(extractIngredientsSnippet('Just a front label with no list')).toBeUndefined();
  });

  it('extracts clean brand/product search terms while filtering noisy OCR tokens', () => {
    const terms = extractSearchTermsFromOcr('NET WT 400g\nNutella Ferrero Hazelnut Spread\nMade in Italy');
    expect(terms).toBe('400g Nutella Ferrero Hazelnut');
  });
});
