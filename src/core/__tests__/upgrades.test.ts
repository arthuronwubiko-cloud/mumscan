import { describe, expect, it } from 'vitest';
import { nutrientLevel } from '../nutrition';
import { findSensitivityMatches, normalizeSensitivity } from '../preferences';
import { buildIcs, buildVCard, icsForDownload, safeFileName, vcardForDownload } from '../exports';
import { isShortenerHost } from '../safety';
import { ocrLanguagesFor } from '../inAppLens';

describe('nutrition traffic lights', () => {
  it('uses FSA per-100g thresholds', () => {
    expect(nutrientLevel('sugars', 4)).toBe('low');
    expect(nutrientLevel('sugars', 10)).toBe('medium');
    expect(nutrientLevel('sugars', 56.3)).toBe('high');
    expect(nutrientLevel('salt', 0.107)).toBe('low');
    expect(nutrientLevel('saturatedFat', 10.6)).toBe('high');
    expect(nutrientLevel('fat', 17.5)).toBe('medium');
  });
});

describe('personal sensitivities', () => {
  it('matches triggers in ingredients, allergens and alcohol flag', () => {
    const product = {
      name: 'Nutella',
      ingredientsRaw: 'Sugar, Palm oil, Hazelnuts, Skim milk',
      allergens: ['milk', 'nuts'],
      isAlcoholic: false,
      highlights: [],
    };
    expect(findSensitivityMatches(product, ['Milk', 'gluten', 'hazelnuts'])).toEqual(['milk', 'hazelnuts']);
    expect(
      findSensitivityMatches({ ...product, isAlcoholic: true }, ['alcohol']),
    ).toEqual(['alcohol']);
    expect(normalizeSensitivity('  Peanut   Butter ')).toBe('peanut butter');
  });
});

describe('contact and calendar exports', () => {
  it('builds vCard and ICS files', () => {
    const vcf = buildVCard({ name: 'Clara Johnson', phone: '+15551234', email: 'c@example.com' });
    expect(vcf).toContain('BEGIN:VCARD');
    expect(vcf).toContain('TEL:+15551234');
    expect(vcardForDownload('BEGIN:VCARD\nFN:X\nEND:VCARD', { name: 'X' })).toContain('FN:X');

    const ics = buildIcs({ title: 'Book Club', start: '20261203T180000', location: 'Cafe' });
    expect(ics).toContain('SUMMARY:Book Club');
    expect(ics).toContain('DTSTART:20261203T180000');
    expect(icsForDownload('BEGIN:VCALENDAR\nEND:VCALENDAR', { title: 'Z' })).toContain('VCALENDAR');
    expect(safeFileName('Book Club!', 'ics')).toBe('Book-Club.ics');
  });
});

describe('link shortener detection and OCR languages', () => {
  it('flags known shortener hosts', () => {
    expect(isShortenerHost('bit.ly')).toBe(true);
    expect(isShortenerHost('www.tinyurl.com')).toBe(true);
    expect(isShortenerHost('apple.com')).toBe(false);
  });

  it('pairs English with the app language for OCR', () => {
    expect(ocrLanguagesFor('en')).toBe('eng');
    expect(ocrLanguagesFor('fr')).toBe('eng+fra');
    expect(ocrLanguagesFor('zh')).toBe('eng+chi_sim');
  });
});
