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
  monogram?: string;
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

function cleanMonogram(raw?: string): string {
  return (raw ?? '').trim().slice(0, 2).toUpperCase();
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (c) =>
    ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c] ?? c),
  );
}

export async function renderQrSvg(
  payload: string,
  options: QrRenderOptions,
): Promise<string> {
  const badge = cleanMonogram(options.monogram);
  const svg = await QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: badge ? 'H' : options.ecc,
    margin: options.margin ?? 2,
    color: {
      dark: options.darkColor,
      light: options.lightColor,
    },
  });
  if (!badge) return svg;

  const vbMatch = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  const size = vbMatch ? Number(vbMatch[1]) : 33;
  const box = size * 0.24;
  const x = (size - box) / 2;
  const r = box * 0.22;
  const fontSize = box * 0.56;
  const overlay =
    `<rect x="${x.toFixed(2)}" y="${x.toFixed(2)}" width="${box.toFixed(2)}" height="${box.toFixed(2)}" rx="${r.toFixed(2)}" fill="${options.lightColor}" stroke="${options.darkColor}" stroke-width="${(size * 0.025).toFixed(2)}" />` +
    `<text x="${(size / 2).toFixed(2)}" y="${(size / 2 + fontSize * 0.36).toFixed(2)}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="${fontSize.toFixed(2)}" fill="${options.darkColor}">${escapeXml(badge)}</text>`;
  return svg.replace('</svg>', `${overlay}</svg>`);
}

export async function renderQrPngDataUrl(
  payload: string,
  options: QrRenderOptions,
): Promise<string> {
  const badge = cleanMonogram(options.monogram);
  const url = await QRCode.toDataURL(payload, {
    width: 720,
    errorCorrectionLevel: badge ? 'H' : options.ecc,
    margin: options.margin ?? 2,
    color: {
      dark: options.darkColor,
      light: options.lightColor,
    },
  });
  if (!badge || typeof document === 'undefined') return url;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(url);
        return;
      }
      ctx.drawImage(img, 0, 0);
      const box = img.width * 0.22;
      const x = (img.width - box) / 2;
      const y = (img.height - box) / 2;
      ctx.fillStyle = options.lightColor;
      ctx.strokeStyle = options.darkColor;
      ctx.lineWidth = Math.max(4, img.width * 0.012);
      ctx.beginPath();
      ctx.roundRect(x, y, box, box, box * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = options.darkColor;
      ctx.font = `800 ${Math.round(box * 0.52)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, img.width / 2, img.height / 2 + 2);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

export function buildWifiCardHtml(
  ssid: string,
  password: string,
  encryption: 'WPA' | 'WEP' | 'nopass',
  qrSvg: string,
): string {
  const encLabel = encryption === 'nopass' ? 'Open network (no password)' : encryption;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Guest Wi-Fi — ${escapeXml(ssid)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #f8f5ef; color: #23201d; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  .card { background: #fff; border: 2px solid #23201d; border-radius: 20px; padding: 28px 32px; max-width: 360px; text-align: center; box-shadow: 0 12px 30px rgba(0,0,0,0.08); }
  .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #7a6f63; margin: 0 0 6px; }
  h1 { font-size: 24px; margin: 0 0 16px; }
  .qr { width: 220px; height: 220px; margin: 0 auto 18px; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .row { background: #f8f5ef; border-radius: 10px; padding: 10px 14px; margin: 8px 0; text-align: left; }
  .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #7a6f63; display: block; }
  .val { font-size: 16px; font-weight: 700; word-break: break-all; }
  .hint { font-size: 12px; color: #7a6f63; margin-top: 14px; }
  @media print { body { background: #fff; } .card { box-shadow: none; } }
</style>
</head>
<body>
  <div class="card">
    <p class="eyebrow">Guest Wi-Fi</p>
    <h1>Scan to Connect</h1>
    <div class="qr">${qrSvg}</div>
    <div class="row"><span class="label">Network Name</span><span class="val">${escapeXml(ssid)}</span></div>
    ${encryption === 'nopass' ? '' : `<div class="row"><span class="label">Password</span><span class="val">${escapeXml(password)}</span></div>`}
    <p class="hint">${escapeXml(encLabel)} · Generated by MumScan</p>
  </div>
</body>
</html>`;
}
