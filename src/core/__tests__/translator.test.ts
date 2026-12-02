import { describe, expect, it } from 'vitest';
import { buildGoogleTranslateUrl, detectTextLanguage } from '../translator';

describe('auto-detect translator helpers', () => {
  it('detects all 7 core languages accurately', () => {
    expect(detectTextLanguage('こんにちは、お元気ですか')).toBe('ja');
    expect(detectTextLanguage('配料：水，白砂糖，牛奶')).toBe('zh');
    expect(detectTextLanguage('المكونات: ماء، سكر، حليب')).toBe('ar');
    expect(detectTextLanguage('Ingredientes: agua, azúcar y leche')).toBe('es');
    expect(detectTextLanguage('Ingrédients: eau, sucre et lait')).toBe('fr');
    expect(detectTextLanguage('Ingredientes: água, açúcar e sabão')).toBe('pt');
    expect(detectTextLanguage('Ingredients: purified water and sea salt')).toBe('en');
  });

  it('builds valid Google Translate fallback URLs', () => {
    const url = buildGoogleTranslateUrl('Agua y azúcar', 'zh');
    expect(url).toContain('tl=zh-CN');
    expect(url).toContain('Agua');
  });
});
