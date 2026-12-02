import QRCode from 'qrcode';
import type { EccLevel, GeneratorKind } from '../types/scan';

export interface GeneratorFields {
  url: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiHidden: boolean;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactOrg: string;
  text: string;
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  phone: string;
}

export interface QrRenderOptions {
  ecc: EccLevel;
  darkColor: string;
  lightColor: string;
  margin?: number;
}

function escapeWifiField(value: string): string {
  return value.replace(/([\\;:,])/g, '\\$1');
}

export function buildGeneratorPayload(
  kind: GeneratorKind,
  fields: GeneratorFields,
): string {
  switch (kind) {
    case 'url': {
      const raw = fields.url.trim();
      if (!raw) return '';
      return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    }
    case 'wifi': {
      const ssid = fields.wifiSsid.trim();
      if (!ssid) return '';
      const enc = fields.wifiEncryption;
      const passPart = enc === 'nopass' ? '' : `P:${escapeWifiField(fields.wifiPassword)};`;
      const hiddenPart = fields.wifiHidden ? 'H:true;' : '';
      return `WIFI:T:${enc};S:${escapeWifiField(ssid)};${passPart}${hiddenPart};`;
    }
    case 'contact': {
      const name = fields.contactName.trim();
      if (!name) return '';
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${name}`, `N:${name};;;`];
      if (fields.contactOrg.trim()) lines.push(`ORG:${fields.contactOrg.trim()}`);
      if (fields.contactPhone.trim()) lines.push(`TEL:${fields.contactPhone.trim()}`);
      if (fields.contactEmail.trim()) lines.push(`EMAIL:${fields.contactEmail.trim()}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }
    case 'email': {
      const to = fields.emailTo.trim();
      if (!to) return '';
      const params = new URLSearchParams();
      if (fields.emailSubject.trim()) params.set('subject', fields.emailSubject.trim());
      if (fields.emailBody.trim()) params.set('body', fields.emailBody.trim());
      const query = params.toString();
      return query ? `mailto:${to}?${query}` : `mailto:${to}`;
    }
    case 'phone': {
      const num = fields.phone.trim();
      return num ? `tel:${num}` : '';
    }
    case 'text':
      return fields.text.trim();
  }
}

export async function renderQrSvg(
  payload: string,
  options: QrRenderOptions,
): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: options.ecc,
    margin: options.margin ?? 2,
    color: {
      dark: options.darkColor,
      light: options.lightColor,
    },
  });
}

export async function renderQrPngDataUrl(
  payload: string,
  options: QrRenderOptions,
): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 720,
    errorCorrectionLevel: options.ecc,
    margin: options.margin ?? 2,
    color: {
      dark: options.darkColor,
      light: options.lightColor,
    },
  });
}
