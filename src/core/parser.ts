import { analyzeUrlSafety } from './safety';
import type {
  CalendarData,
  ContactData,
  EmailData,
  GeoData,
  ParsedPayload,
  ScanFormat,
  SmsData,
  WifiData,
} from '../types/scan';

const PRODUCT_BARCODE_FORMATS = new Set<ScanFormat>(['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E']);
const LINEAR_BARCODE_FORMATS = new Set<ScanFormat>([
  'EAN_13',
  'EAN_8',
  'UPC_A',
  'UPC_E',
  'CODE_128',
  'CODE_39',
  'CODE_93',
  'ITF',
]);

export function getFriendlyFormatLabel(format: ScanFormat): string {
  switch (format) {
    case 'QR_CODE':
      return 'QR Code';
    case 'DATA_MATRIX':
      return 'Data Matrix';
    case 'AZTEC':
      return 'Aztec Ticket Code';
    case 'PDF_417':
      return 'Boarding / ID Code (PDF417)';
    case 'EAN_13':
      return 'Product Barcode (EAN-13)';
    case 'EAN_8':
      return 'Compact Product Barcode (EAN-8)';
    case 'UPC_A':
      return 'Retail Barcode (UPC-A)';
    case 'UPC_E':
      return 'Compact Retail Barcode (UPC-E)';
    case 'CODE_128':
      return 'Shipping / Label Barcode (Code 128)';
    case 'CODE_39':
      return 'Label Barcode (Code 39)';
    case 'CODE_93':
      return 'Label Barcode (Code 93)';
    case 'ITF':
      return 'Carton Barcode (ITF)';
    default:
      return 'Scanned Code';
  }
}

function unescapeQrToken(value: string): string {
  return value.replace(/\\([\\;:,])/g, '$1');
}

function parseWifiPayload(raw: string): WifiData {
  const body = raw.slice(5);
  const fields: Record<string, string> = {};
  const parts = body.split(/(?<!\\);/);

  for (const part of parts) {
    const colonIdx = part.indexOf(':');
    if (colonIdx === -1) continue;
    const key = part.slice(0, colonIdx).toUpperCase();
    const val = unescapeQrToken(part.slice(colonIdx + 1));
    fields[key] = val;
  }

  return {
    ssid: fields.S || 'Unnamed Wi-Fi Network',
    password: fields.P || '',
    encryption: (fields.T || (fields.P ? 'WPA' : 'nopass')).toUpperCase(),
    hidden: fields.H?.toLowerCase() === 'true',
  };
}

function parseVCardPayload(raw: string): ContactData {
  const lines = raw.split(/\r?\n/);
  let name = '';
  let phone: string | undefined;
  let email: string | undefined;
  let organization: string | undefined;
  let url: string | undefined;

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).toUpperCase();
    const val = line.slice(colonIdx + 1).trim();
    if (!val) continue;

    if (key === 'FN' && !name) name = val;
    else if (key.startsWith('N') && key.split(';')[0] === 'N' && !name) {
      name = val.split(';').filter(Boolean).reverse().join(' ');
    } else if (key.startsWith('TEL') && !phone) phone = val;
    else if (key.startsWith('EMAIL') && !email) email = val;
    else if (key.startsWith('ORG') && !organization) organization = val.split(';')[0];
    else if (key.startsWith('URL') && !url) url = val;
  }

  return {
    name: name || 'Contact Card',
    phone,
    email,
    organization,
    url,
  };
}

function parseMeCardPayload(raw: string): ContactData {
  const body = raw.slice(7);
  const parts = body.split(/(?<!\\);/);
  const map: Record<string, string> = {};
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    map[part.slice(0, idx).toUpperCase()] = unescapeQrToken(part.slice(idx + 1));
  }
  return {
    name: map.N ? map.N.split(',').reverse().join(' ').trim() : 'Contact Card',
    phone: map.TEL,
    email: map.EMAIL,
    organization: map.ORG,
    url: map.URL,
  };
}

function parseEmailPayload(raw: string): EmailData {
  if (/^MATMSG:/i.test(raw)) {
    const body = raw.slice(7);
    const toMatch = body.match(/TO:([^;]*)/i);
    const subMatch = body.match(/SUB:([^;]*)/i);
    const bodyMatch = body.match(/BODY:([^;]*)/i);
    return {
      to: unescapeQrToken(toMatch?.[1] ?? '').trim(),
      subject: subMatch ? unescapeQrToken(subMatch[1]).trim() : undefined,
      body: bodyMatch ? unescapeQrToken(bodyMatch[1]).trim() : undefined,
    };
  }

  const withoutPrefix = raw.replace(/^mailto:/i, '');
  const [address, queryString] = withoutPrefix.split('?');
  const params = new URLSearchParams(queryString ?? '');
  return {
    to: decodeURIComponent(address || '').trim(),
    subject: params.get('subject') ?? undefined,
    body: params.get('body') ?? undefined,
  };
}

function parseSmsPayload(raw: string): SmsData {
  const withoutScheme = raw.replace(/^smsto:/i, '').replace(/^sms:/i, '');
  const [phone, ...rest] = withoutScheme.split(':');
  return {
    phone: phone.trim(),
    message: rest.length > 0 ? rest.join(':').trim() : undefined,
  };
}

function parseGeoPayload(raw: string): GeoData {
  const withoutScheme = raw.replace(/^geo:/i, '');
  const [coords, queryPart] = withoutScheme.split('?');
  const [lat = '0', lng = '0'] = coords.split(',');
  const cleanLat = lat.trim();
  const cleanLng = lng.trim();
  const params = new URLSearchParams(queryPart ?? '');
  const query = params.get('q') ?? undefined;
  return {
    latitude: cleanLat,
    longitude: cleanLng,
    query,
    mapsUrl: `https://maps.apple.com/?ll=${encodeURIComponent(cleanLat)},${encodeURIComponent(cleanLng)}`,
  };
}

function parseCalendarPayload(raw: string): CalendarData {
  const lines = raw.split(/\r?\n/);
  const fields: Record<string, string> = {};
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase();
    fields[key] = line.slice(idx + 1).trim();
  }
  return {
    title: fields.SUMMARY || 'Calendar Event',
    start: fields.DTSTART,
    end: fields.DTEND,
    location: fields.LOCATION,
  };
}

/**
 * Parses any decoded QR or barcode string into a structured, human-friendly payload.
 */
export function parseScanPayload(
  rawValue: string,
  format: ScanFormat = 'QR_CODE',
): ParsedPayload {
  const trimmed = rawValue.trim();
  const formatLabel = getFriendlyFormatLabel(format);

  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    const safety = analyzeUrlSafety(trimmed);
    return {
      kind: 'url',
      kindLabel: 'Blocked Link',
      formatLabel,
      title: 'Unsafe Link Detected',
      subtitle: safety.summary,
      rawValue,
      safety,
    };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const safety = analyzeUrlSafety(trimmed);
    return {
      kind: 'url',
      kindLabel: 'Website Link',
      formatLabel,
      title: safety.host,
      subtitle: safety.summary,
      rawValue,
      safety,
    };
  }

  if (/^WIFI:/i.test(trimmed)) {
    const wifi = parseWifiPayload(trimmed);
    return {
      kind: 'wifi',
      kindLabel: 'Wi-Fi Network',
      formatLabel,
      title: wifi.ssid,
      subtitle: `${wifi.encryption === 'NOPASS' ? 'Open network' : `${wifi.encryption} protected`}${wifi.hidden ? ' · Hidden' : ''}`,
      rawValue,
      wifi,
    };
  }

  if (/^BEGIN:VCARD/i.test(trimmed)) {
    const contact = parseVCardPayload(trimmed);
    return {
      kind: 'contact',
      kindLabel: 'Contact Card',
      formatLabel,
      title: contact.name,
      subtitle: contact.organization || contact.phone || contact.email || 'Saved vCard details',
      rawValue,
      contact,
    };
  }

  if (/^MECARD:/i.test(trimmed)) {
    const contact = parseMeCardPayload(trimmed);
    return {
      kind: 'contact',
      kindLabel: 'Contact Card',
      formatLabel,
      title: contact.name,
      subtitle: contact.phone || contact.email || 'MeCard contact details',
      rawValue,
      contact,
    };
  }

  if (/^(mailto:|MATMSG:)/i.test(trimmed)) {
    const email = parseEmailPayload(trimmed);
    return {
      kind: 'email',
      kindLabel: 'Email Message',
      formatLabel,
      title: email.to || 'New Email',
      subtitle: email.subject || 'Tap below to open in your Mail app',
      rawValue,
      email,
    };
  }

  if (/^tel:/i.test(trimmed)) {
    const number = trimmed.slice(4).trim();
    return {
      kind: 'phone',
      kindLabel: 'Phone Number',
      formatLabel,
      title: number || 'Phone Number',
      subtitle: 'Tap below to call or copy number',
      rawValue,
    };
  }

  if (/^(smsto:|sms:)/i.test(trimmed)) {
    const sms = parseSmsPayload(trimmed);
    return {
      kind: 'sms',
      kindLabel: 'Text Message',
      formatLabel,
      title: sms.phone || 'Text Message',
      subtitle: sms.message || 'Ready to open in Messages',
      rawValue,
      sms,
    };
  }

  if (/^geo:/i.test(trimmed)) {
    const geo = parseGeoPayload(trimmed);
    return {
      kind: 'geo',
      kindLabel: 'Map Location',
      formatLabel,
      title: geo.query || `${geo.latitude}, ${geo.longitude}`,
      subtitle: 'Open coordinates in Maps',
      rawValue,
      geo,
    };
  }

  if (/BEGIN:VEVENT/i.test(trimmed) || /^BEGIN:VCALENDAR/i.test(trimmed)) {
    const calendar = parseCalendarPayload(trimmed);
    return {
      kind: 'calendar',
      kindLabel: 'Calendar Event',
      formatLabel,
      title: calendar.title,
      subtitle: calendar.location || calendar.start || 'Event details detected',
      rawValue,
      calendar,
    };
  }

  if (
    PRODUCT_BARCODE_FORMATS.has(format) ||
    /^\d{8,14}$/.test(trimmed) ||
    (LINEAR_BARCODE_FORMATS.has(format) && /^\d{8,14}$/.test(trimmed))
  ) {
    return {
      kind: 'product',
      kindLabel: 'Product Barcode',
      formatLabel,
      title: trimmed,
      subtitle: 'Look up product nutrition, reviews, or store prices online',
      rawValue,
      product: {
        code: trimmed,
        lookupUrls: {
          openFoodFacts: `https://world.openfoodfacts.org/product/${encodeURIComponent(trimmed)}`,
          googleShopping: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(trimmed)}`,
        },
      },
    };
  }

  const singleLine = trimmed.replace(/\s+/g, ' ');
  return {
    kind: 'text',
    kindLabel: 'Plain Text',
    formatLabel,
    title: singleLine.length > 64 ? `${singleLine.slice(0, 61)}...` : singleLine || 'Empty Text',
    subtitle: `${trimmed.length} character${trimmed.length === 1 ? '' : 's'}`,
    rawValue,
  };
}
