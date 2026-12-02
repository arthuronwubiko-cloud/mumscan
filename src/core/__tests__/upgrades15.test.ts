import { describe, expect, it } from 'vitest';
import { computeGs1CheckDigit, validateBarcodeInput } from '../barcode';
import { buildBatchShoppingList, buildProductReminderIcs } from '../exports';
import { detectLocalCurrency, formatLocalPrice, formatLocalPriceRange } from '../currency';
import { buildWifiCardHtml, renderQrSvg } from '../generator';
import { SENSITIVITY_PRESETS } from '../preferences';
import {
  buildCosmeticProfileCells,
  extractFragranceNotes,
  inferNonFoodClassification,
  parseIngredientsWithFunctions,
} from '../productLookup';
import { pickSpeechVoice } from '../speech';
import { hashPrivacyPin, importScanHistoryFromJson, pruneHistoryByRetention } from '../storage';
import type { ScanRecord } from '../../types/scan';

const makeRecord = (id: string, rawValue: string, scannedAt: string, favorite = false): ScanRecord => ({
  id,
  rawValue,
  format: 'EAN_13',
  scannedAt,
  favorite,
  source: 'camera',
  parsed: {
    kind: 'product',
    kindLabel: 'Product',
    formatLabel: 'EAN-13',
    title: `Item ${id}`,
    subtitle: rawValue,
    rawValue,
  },
});

describe('barcode check-digit validator', () => {
  it('validates EAN-13 and UPC-A check digits', () => {
    expect(computeGs1CheckDigit('301762042200')).toBe(3);
    expect(validateBarcodeInput('3017620422003')).toMatchObject({ valid: true, format: 'EAN_13' });
    expect(validateBarcodeInput('082184090466')).toMatchObject({ valid: true, format: 'UPC_A' });

    const bad = validateBarcodeInput('3017620422004');
    expect(bad.valid).toBe(false);
    expect(bad.reason).toContain('expected 3');
  });
});

describe('exports: shopping list & expiry reminder', () => {
  it('groups duplicate items in shopping list markdown', () => {
    const list = buildBatchShoppingList([
      makeRecord('1', '3017620422003', '2026-12-01T10:00:00Z'),
      makeRecord('2', '3017620422003', '2026-12-01T10:01:00Z'),
      makeRecord('3', '082184090466', '2026-12-01T10:02:00Z'),
    ]);
    expect(list).toContain('- [ ] Item 1 (×2)');
    expect(list).toContain('- [ ] Item 3');
  });

  it('builds a product reminder ICS file', () => {
    const ics = buildProductReminderIcs('Oat Milk', 7, 'Check fridge');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Check / Return: Oat Milk');
    expect(ics).toContain('LOCATION:Check fridge');
  });
});

describe('storage: JSON import, retention prune & PIN hash', () => {
  it('merges valid JSON backups without duplicating existing scans', () => {
    const existing = [makeRecord('a', '111', '2026-12-01T10:00:00Z')];
    const backup = JSON.stringify([
      makeRecord('a', '111', '2026-12-01T10:00:00Z'),
      makeRecord('b', '222', '2026-12-02T10:00:00Z'),
    ]);
    const res = importScanHistoryFromJson(backup, existing);
    expect(res.added).toBe(1);
    expect(res.merged).toHaveLength(2);
  });

  it('prunes old non-favorite scans while preserving favorites', () => {
    const now = Date.parse('2026-12-02T12:00:00Z');
    const oldNonFav = makeRecord('1', '111', '2026-09-01T12:00:00Z', false);
    const oldFav = makeRecord('2', '222', '2026-09-01T12:00:00Z', true);
    const recent = makeRecord('3', '333', '2026-11-25T12:00:00Z', false);
    const pruned = pruneHistoryByRetention([oldNonFav, oldFav, recent], '30', now);
    expect(pruned.map((r) => r.id)).toEqual(['2', '3']);
  });

  it('hashes privacy PINs deterministically', async () => {
    const h1 = await hashPrivacyPin('1234');
    const h2 = await hashPrivacyPin('1234');
    const h3 = await hashPrivacyPin('9999');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});

describe('generator: monogram badge & Wi-Fi card', () => {
  it('embeds a center monogram in QR SVG and builds printable Wi-Fi card HTML', async () => {
    const svg = await renderQrSvg('https://example.com', {
      ecc: 'M',
      darkColor: '#23201D',
      lightColor: '#FFFFFF',
      monogram: 'm',
    });
    expect(svg).toContain('<text');
    expect(svg).toContain('>M</text>');

    const html = buildWifiCardHtml('GuestNet', 'Tea2026', 'WPA', svg);
    expect(html).toContain('GuestNet');
    expect(html).toContain('Tea2026');
  });
});

describe('preferences: allergy & diet preset bundles', () => {
  it('provides non-empty preset bundles for common sensitivities', () => {
    expect(SENSITIVITY_PRESETS.length).toBeGreaterThanOrEqual(4);
    const nutFree = SENSITIVITY_PRESETS.find((p) => p.label === 'Nut-Free');
    expect(nutFree?.items).toContain('peanut');
    const glutenFree = SENSITIVITY_PRESETS.find((p) => p.label === 'Gluten-Free');
    expect(glutenFree?.items).toContain('gluten');
  });
});

describe('speech: explicit voice selection', () => {
  it('picks a matching English voice instead of falling back to another language', () => {
    const voices = [
      { lang: 'zh-CN', name: 'Tingting', localService: true },
      { lang: 'en-GB', name: 'Daniel', localService: true },
      { lang: 'en-US', name: 'Samantha', localService: true },
    ] as unknown as SpeechSynthesisVoice[];
    expect(pickSpeechVoice(voices, 'en-GB')?.name).toBe('Daniel');
    expect(pickSpeechVoice(voices, 'en-US')?.name).toBe('Samantha');
    expect(pickSpeechVoice(voices, 'en-AU')?.lang).toBe('en-GB');
    expect(pickSpeechVoice(voices, 'fr-FR')).toBeUndefined();
  });
});

describe('product classification: perfumes, cosmetics, and general items', () => {
  it('classifies perfumes and cosmetics accurately', () => {
    expect(inferNonFoodClassification('Martello Eau de Parfum 100ml')).toBe('Perfume & Fragrance');
    expect(inferNonFoodClassification('Hydrating Body Cream with Shea Butter')).toBe('Cosmetics & Skincare');
    expect(inferNonFoodClassification('Ibuprofen 200mg Tablet')).toBe('Medicine & Health');
  });

  it('extracts perfume fragrance notes and maps cosmetic/cream essential functions', () => {
    const notes = extractFragranceNotes(
      'Eau de Parfum with Bergamot, Rose, Sandalwood, Vanilla, Limonene, and Linalool',
    );
    expect(notes).toContain('Bergamot');
    expect(notes).toContain('Rose');
    expect(notes).toContain('Sandalwood');
    expect(notes).toContain('Vanilla');

    const cream = parseIngredientsWithFunctions(
      'Aqua, Glycerin, Niacinamide, Shea Butter, Retinol, Avobenzone, Zinc Oxide',
    );
    expect(cream.find((i) => i.name === 'Niacinamide')?.role).toContain('hydration');
    expect(cream.find((i) => i.name === 'Retinol')?.role).toContain('skincare active');
    expect(cream.find((i) => i.name === 'Avobenzone')?.role).toContain('UV filter');
    expect(cream.find((i) => i.name === 'Zinc Oxide')?.role).toContain('protectant');
  });

  it('builds food-style profile grid cells for roll-ons, creams, and perfumes', () => {
    expect(inferNonFoodClassification('Nivea Black & White Roll-On Deodorant')).toBe(
      'Deodorant & Roll-On',
    );
    const rollOnCells = buildCosmeticProfileCells({
      code: '4005808729692',
      found: true,
      classification: 'Deodorant & Roll-On',
      isAlcoholic: false,
      name: 'Nivea Roll-On',
      ingredientsRaw: 'Aqua, Aluminum Chlorohydrate, Steareth-2, Parfum',
      ingredientBreakdown: parseIngredientsWithFunctions(
        'Aqua, Aluminum Chlorohydrate, Steareth-2, Parfum',
      ),
      storeOffers: [],
      retailStores: [],
      highlights: [],
      allergens: [],
    });
    expect(rollOnCells.some((c) => c.label === 'Aluminum' && c.level === 'medium')).toBe(true);
    expect(rollOnCells.some((c) => c.label === 'Alcohol' && c.level === 'low')).toBe(true);
    expect(inferNonFoodClassification('Tide Laundry Detergent')).toBe('Household & Cleaning');
  });
});

describe('currency: location-based Naira & local pricing', () => {
  it('detects Nigerian Naira for Africa/Lagos and converts USD prices', () => {
    const ngn = detectLocalCurrency('Africa/Lagos', 'en-NG');
    expect(ngn.code).toBe('NGN');
    expect(ngn.symbol).toBe('₦');
    expect(formatLocalPrice(10, 'USD', ngn)).toBe('₦16,000');
    expect(formatLocalPriceRange(10, 20, 'USD', ngn)).toBe('₦16,000 – ₦32,000');

    const gbp = detectLocalCurrency('Europe/London', 'en-GB');
    expect(gbp.code).toBe('GBP');
    expect(formatLocalPrice(10, 'USD', gbp)).toBe('£7.90');
  });
});
