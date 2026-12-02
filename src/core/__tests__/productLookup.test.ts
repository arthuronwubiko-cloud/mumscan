import { describe, expect, it } from 'vitest';
import {
  formatTag,
  inferIngredientFunction,
  mergeExternalProductSources,
  parseIngredientsWithFunctions,
  parseOpenProductResponse,
} from '../productLookup';

describe('Open Product Facts classification & ingredient functions', () => {
  it('classifies food items and extracts each ingredient with its function', () => {
    const result = parseOpenProductResponse('3017620422003', {
      status: 1,
      product: {
        product_name: 'Nutella',
        brands: 'Ferrero',
        quantity: '400 g',
        image_front_small_url: 'https://images.openfoodfacts.org/sample.jpg',
        nutriscore_grade: 'e',
        nova_group: 4,
        ingredients_text: 'Sugar, Palm oil, Hazelnuts (13%), Soy lecithin, Vanillin',
        allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'],
        categories_tags: ['en:spreads', 'en:chocolate-spreads'],
        labels_tags: ['en:vegetarian'],
      },
    });

    expect(result.found).toBe(true);
    expect(result.classification).toBe('Food & Grocery Product');
    expect(result.isAlcoholic).toBe(false);
    expect(result.highlights).toContain('Vegetarian');
    expect(result.highlights).toContain('Ultra-Processed Item (NOVA 4)');
    expect(result.ingredientBreakdown).toHaveLength(5);
    expect(result.ingredientBreakdown[0]?.role).toBe('Sweetener & quick energy source');
    expect(result.ingredientBreakdown[2]?.percentage).toBe('13%');
    expect(result.ingredientBreakdown[3]?.role).toContain('Emulsifier');
  });

  it('classifies perfumes, soaps, and alcoholic beverages accurately', () => {
    const perfume = parseOpenProductResponse(
      '3145891255300',
      {
        status: 1,
        product: {
          product_name: 'Eau de Parfum',
          categories_tags: ['en:perfumes', 'en:fragrances'],
          ingredients_text: 'Alcohol Denat, Parfum, Aqua, Limonene',
        },
      },
      'Open Beauty Facts',
    );
    expect(perfume.classification).toBe('Perfume & Fragrance');
    expect(perfume.ingredientBreakdown[0]?.role).toContain('Alcohol');
    expect(perfume.ingredientBreakdown[1]?.role).toContain('Fragrance');

    const soap = parseOpenProductResponse(
      '8712561456789',
      {
        status: 1,
        product: {
          product_name: 'Gentle Cream Bar',
          categories_tags: ['en:soaps', 'en:cleansers'],
          ingredients_text: 'Sodium Laureth Sulfate, Glycerin, Shea Butter',
        },
      },
      'Open Beauty Facts',
    );
    expect(soap.classification).toBe('Soap & Cleanser');
    expect(soap.ingredientBreakdown[0]?.role).toContain('Cleansing surfactant');
    expect(soap.ingredientBreakdown[2]?.role).toContain('Skin conditioning');

    const drink = parseOpenProductResponse('5000281010101', {
      status: 1,
      product: {
        product_name: 'Single Malt Whiskey',
        categories_tags: ['en:alcoholic-beverages', 'en:whisky'],
        nutriments: { alcohol_100g: 40 },
        ingredients_text: 'Water, Malted barley, Yeast, Caramel',
      },
    });
    expect(drink.classification).toBe('Alcoholic Beverage');
    expect(drink.isAlcoholic).toBe(true);
    expect(drink.alcoholAbv).toBe('40%');
    expect(drink.highlights[0]).toContain('Contains Alcohol (40% vol)');
  });

  it('handles nested parentheses in ingredient strings and missing items safely', () => {
    const parsed = parseIngredientsWithFunctions(
      'Water, Enriched Flour (Wheat, Niacin), Citric Acid',
    );
    expect(parsed).toHaveLength(3);
    expect(inferIngredientFunction('Citric Acid')).toContain('Acidity regulator');
    expect(formatTag('en:tree-nuts')).toBe('tree nuts');
    expect(parseOpenProductResponse('00000000', { status: 0 }).found).toBe(false);
  });

  it('merges sparse Open Facts records with UPCitemdb rich title, description, photo, and price', () => {
    const merged = mergeExternalProductSources(
      '082184090466',
      {
        brands: "Jack Daniel's",
        product_name: 'Tennessee Whiskey',
        categories_tags: ['en:alcoholic-beverages', 'en:whisky'],
      },
      'Open Food Facts',
      {
        title: "Jack Daniel's Old No. 7 Tennessee Whiskey, 750 mL",
        description: 'Charcoal mellowed through 10 feet of sugar maple charcoal.',
        category: 'Food, Beverages & Tobacco > Beverages > Alcoholic Beverages > Liquor & Spirits',
        images: ['https://example.com/jd.jpg'],
        lowest_recorded_price: 21.99,
        highest_recorded_price: 34.99,
      },
    );

    expect(merged.found).toBe(true);
    expect(merged.sourceName).toBe('Multi-Source Catalog');
    expect(merged.classification).toBe('Alcoholic Beverage');
    expect(merged.isAlcoholic).toBe(true);
    expect(merged.name).toBe("Jack Daniel's Old No. 7 Tennessee Whiskey, 750 mL");
    expect(merged.description).toContain('Charcoal mellowed');
    expect(merged.priceRange).toBe('$21.99 – $34.99');
    expect(merged.imageUrl).toBe('https://example.com/jd.jpg');
  });
});
