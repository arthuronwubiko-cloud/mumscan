import { describe, expect, it } from 'vitest';
import { analyzeUrlSafety } from '../safety';

describe('analyzeUrlSafety', () => {
  it('marks standard HTTPS URLs as safe', () => {
    const report = analyzeUrlSafety('https://www.bbc.com/news');
    expect(report.level).toBe('safe');
    expect(report.warnings).toHaveLength(0);
    expect(report.host).toBe('www.bbc.com');
  });

  it('flags HTTP, shorteners, and punycode with caution', () => {
    expect(analyzeUrlSafety('http://example.com').level).toBe('caution');
    expect(analyzeUrlSafety('https://bit.ly/3abcXYZ').level).toBe('caution');
    expect(analyzeUrlSafety('https://xn--pple-43d.com/login').level).toBe('caution');
  });

  it('flags raw IP addresses, @ credential tricks, and javascript: links as danger', () => {
    expect(analyzeUrlSafety('http://198.51.100.24/verify').level).toBe('danger');
    expect(analyzeUrlSafety('https://paypal.com@evil.example/account').level).toBe('danger');
    expect(analyzeUrlSafety('javascript:alert(1)').level).toBe('danger');
  });
});
