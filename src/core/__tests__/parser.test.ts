import { describe, expect, it } from 'vitest';
import { getFriendlyFormatLabel, parseScanPayload } from '../parser';

describe('parseScanPayload', () => {
  it('parses HTTPS URLs with safety metadata', () => {
    const parsed = parseScanPayload('https://www.apple.com/iphone/', 'QR_CODE');
    expect(parsed.kind).toBe('url');
    expect(parsed.title).toBe('www.apple.com');
    expect(parsed.safety?.level).toBe('safe');
  });

  it('parses WIFI strings and unescapes special characters', () => {
    const parsed = parseScanPayload('WIFI:T:WPA;S:Mom\\;Home;P:Tea\\:2026\\\\!;H:true;;');
    expect(parsed.kind).toBe('wifi');
    expect(parsed.wifi).toEqual({
      ssid: 'Mom;Home',
      password: 'Tea:2026\\!',
      encryption: 'WPA',
      hidden: true,
    });
  });

  it('parses vCard 3.0 and MECARD contacts', () => {
    const vcard = parseScanPayload(
      'BEGIN:VCARD\nVERSION:3.0\nFN:Clara Johnson\nORG:Studio\nTEL:+15551234\nEMAIL:clara@example.com\nEND:VCARD',
    );
    expect(vcard.kind).toBe('contact');
    expect(vcard.contact?.name).toBe('Clara Johnson');
    expect(vcard.contact?.phone).toBe('+15551234');

    const mecard = parseScanPayload('MECARD:N:Johnson,Clara;TEL:5550101;EMAIL:c@example.com;;');
    expect(mecard.kind).toBe('contact');
    expect(mecard.contact?.name).toBe('Clara Johnson');
  });

  it('parses mailto, MATMSG, tel, smsto, geo, and calendar payloads', () => {
    const mail = parseScanPayload('mailto:help@example.com?subject=Hello&body=Test');
    expect(mail.kind).toBe('email');
    expect(mail.email?.to).toBe('help@example.com');
    expect(mail.email?.subject).toBe('Hello');

    const matmsg = parseScanPayload('MATMSG:TO:mom@example.com;SUB:Dinner;BODY:At 7;;');
    expect(matmsg.kind).toBe('email');
    expect(matmsg.email?.to).toBe('mom@example.com');

    const tel = parseScanPayload('tel:+15550199');
    expect(tel.kind).toBe('phone');
    expect(tel.title).toBe('+15550199');

    const sms = parseScanPayload('smsto:+15550199:On my way');
    expect(sms.kind).toBe('sms');
    expect(sms.sms).toEqual({ phone: '+15550199', message: 'On my way' });

    const geo = parseScanPayload('geo:37.3346,-122.0090?q=Apple+Park');
    expect(geo.kind).toBe('geo');
    expect(geo.geo?.mapsUrl).toContain('37.3346,-122.0090');

    const cal = parseScanPayload('BEGIN:VEVENT\nSUMMARY:Book Club\nLOCATION:Cafe\nEND:VEVENT');
    expect(cal.kind).toBe('calendar');
    expect(cal.calendar?.title).toBe('Book Club');
  });

  it('parses retail EAN-13 barcodes, numeric UNKNOWN barcodes, and plain text fallback', () => {
    const product = parseScanPayload('0123456789012', 'EAN_13');
    expect(product.kind).toBe('product');
    expect(product.product?.lookupUrls.openFoodFacts).toContain('0123456789012');
    expect(getFriendlyFormatLabel('EAN_13')).toBe('Product Barcode (EAN-13)');

    const unknownNumeric = parseScanPayload('082184090466', 'UNKNOWN');
    expect(unknownNumeric.kind).toBe('product');
    expect(unknownNumeric.product?.code).toBe('082184090466');

    const text = parseScanPayload('Locker #42');
    expect(text.kind).toBe('text');
    expect(text.title).toBe('Locker #42');
  });
});
