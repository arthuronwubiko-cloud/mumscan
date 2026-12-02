import { describe, expect, it } from 'vitest';
import { formatLocalPrice, formatLocalPriceRange } from '../currency';
import {
  decodeGs1CountryPrefix,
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
        serving_size: '15 g',
        image_front_small_url: 'https://images.openfoodfacts.org/sample.jpg',
        nutriscore_grade: 'e',
        ecoscore_grade: 'd',
        nova_group: 4,
        ingredients_text: 'Sugar, Palm oil, Hazelnuts (13%), Soy lecithin, Vanillin',
        allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'],
        categories_tags: ['en:spreads', 'en:chocolate-spreads'],
        labels_tags: ['en:vegetarian'],
        stores: 'Tesco, Sainsbury, Walmart',
        nutriments: {
          'energy-kcal_100g': 539,
          fat_100g: 30.9,
          'saturated-fat_100g': 10.6,
          sugars_100g: 56.3,
          proteins_100g: 6.3,
          salt_100g: 0.107,
        },
      },
    });

    expect(result.found).toBe(true);
    expect(result.classification).toBe('Food & Grocery Product');
    expect(result.gs1Origin).toBe('France & Monaco');
    expect(result.isAlcoholic).toBe(false);
    expect(result.nutriscoreGrade).toBe('E');
    expect(result.nutritionFacts?.energyKcal).toBe(539);
    expect(result.nutritionFacts?.sugars).toBe(56.3);
    expect(result.nutritionFacts?.ecoscoreGrade).toBe('D');
    expect(result.retailStores).toEqual(['Tesco', 'Sainsbury', 'Walmart']);
    expect(result.highlights).toContain('Vegetarian');
    expect(result.highlights).toContain('Ultra-Processed Item (NOVA 4)');
    expect(result.ingredientBreakdown).toHaveLength(5);
    expect(result.ingredientBreakdown[0]?.role).toBe('Sweetener & quick energy source');
    expect(result.ingredientBreakdown[2]?.percentage).toBe('13%');
    expect(result.ingredientBreakdown[3]?.role).toContain('Emulsifier');
  });

  it('classifies perfumes, soaps, alcoholic beverages, and medicated dusting powders accurately', () => {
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
          ingredients_text: 'Sodium Laureth Sulfate, Glycerin, Shea Butter, Cetearyl Alcohol',
        },
      },
      'Open Beauty Facts',
    );
    expect(soap.classification).toBe('Personal Care & Cleanser');
    expect(soap.ingredientBreakdown[0]?.role).toContain('Cleansing surfactant');
    expect(soap.ingredientBreakdown[2]?.role).toContain('Skin conditioning');
    expect(soap.ingredientBreakdown[3]?.role).toContain('Fatty skin-softening cream stabilizer');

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

    const dustingPowder = mergeExternalProductSources('3970983435670', null, null, null, {
      brandName: 'Medicated Mentholated Dusting Powder',
      genericName: 'Menthol, Talc',
      manufacturer: 'Cussons',
      route: 'TOPICAL',
      purpose: 'Soothing cooling skin powder for prickly heat relief',
      activeIngredients: 'Menthol 0.5%, Zinc Oxide 2%, Boric Acid',
      inactiveIngredients: 'Talc, Zea Mays Starch',
      indications: 'Helps relieve minor skin irritation and itching.',
      warnings: 'For external use only. Keep away from eyes.',
    });
    expect(dustingPowder.found).toBe(true);
    expect(dustingPowder.classification).toBe('Medicated & Pharmacy Care');
    expect(dustingPowder.isAlcoholic).toBe(false);
    expect(dustingPowder.usageSummary).toContain('skin irritation');
    expect(dustingPowder.safetyWarnings).toContain('external use');
    expect(inferIngredientFunction('Menthol')).toContain('Cooling soothing agent');
    expect(inferIngredientFunction('Talc')).toContain('Moisture-absorbing');
    expect(inferIngredientFunction('Zinc Oxide')).toContain('Skin protectant');
    expect(inferIngredientFunction('Boric Acid')).toContain('antiseptic');
  });

  it('decodes worldwide GS1 country prefixes accurately', () => {
    expect(decodeGs1CountryPrefix('6151100023456')).toBe('Nigeria');
    expect(decodeGs1CountryPrefix('5000159461122')).toBe('United Kingdom');
    expect(decodeGs1CountryPrefix('3017620422003')).toBe('France & Monaco');
    expect(decodeGs1CountryPrefix('082184090466')).toBe('United States & Canada');
    expect(decodeGs1CountryPrefix('9780140328721')).toBe('Book (ISBN)');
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

  it('merges sparse Open Facts records with UPCitemdb offers without multipack title pollution', () => {
    const merged = mergeExternalProductSources(
      '082184090466',
      {
        brands: "Jack Daniel's",
        product_name: 'Tennessee Whiskey',
        nutriscore_grade: 'not-applicable',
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
        offers: [
          { merchant: 'Total Wine', price: 24.99, currency: 'USD', availability: 'In Stock' },
          { merchant: 'Target', price: 26.49, currency: 'USD' },
        ],
      },
    );

    expect(merged.found).toBe(true);
    expect(merged.sourceName).toBe('Multi-Source Catalog');
    expect(merged.classification).toBe('Alcoholic Beverage');
    expect(merged.nutriscoreGrade).toBeUndefined();
    expect(merged.isAlcoholic).toBe(true);
    expect(merged.name).toBe("Jack Daniel's Old No. 7 Tennessee Whiskey, 750 mL");
    expect(merged.description).toContain('Charcoal mellowed');
    expect(merged.priceRange).toBe(formatLocalPriceRange(21.99, 34.99, 'USD'));
    expect(merged.storeOffers).toHaveLength(2);
    expect(merged.storeOffers[0]?.merchant).toBe('Total Wine');
    expect(merged.storeOffers[0]?.price).toBe(formatLocalPrice(24.99, 'USD'));
    expect(merged.imageUrl).toBe('https://example.com/jd.jpg');

    const coke = mergeExternalProductSources(
      '5449000000996',
      {
        brands: 'Coca-Cola',
        product_name: 'Coca-Cola',
        categories_tags: ['en:beverages', 'en:sodas'],
      },
      'Open Food Facts',
      {
        title: '2 Packs Of 24 X 330ml Coke Cans',
        lowest_recorded_price: 19.99,
      },
    );
    expect(coke.name).toBe('Coca-Cola');
  });
});
