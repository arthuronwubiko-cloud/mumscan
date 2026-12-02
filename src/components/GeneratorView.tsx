import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Printer, QrCode, ScanLine } from 'lucide-react';
import {
  buildGeneratorPayload,
  buildWifiCardHtml,
  renderQrPngDataUrl,
  renderQrSvg,
  type GeneratorFields,
} from '../core/generator';
import { copyText, downloadFile } from '../platform/bridge';
import { getLabels } from '../core/uiLabels';
import type { AppLanguage, EccLevel, GeneratorKind } from '../types/scan';

export interface GeneratorPrefill {
  kind: GeneratorKind;
  value: string;
  nonce: number;
}

interface GeneratorViewProps {
  appLanguage: AppLanguage;
  prefill?: GeneratorPrefill | null;
  onSendToScanner: (payload: string) => void;
  onNotify: (message: string) => void;
}

const COLOR_PRESETS = [
  { label: 'Espresso on Linen', dark: '#23201D', light: '#FBF8F3' },
  { label: 'Botanical Sage', dark: '#26685C', light: '#FFFFFF' },
  { label: 'Terracotta Clay', dark: '#A64D38', light: '#FFFFFF' },
  { label: 'Classic Crisp Black', dark: '#111111', light: '#FFFFFF' },
];

const INITIAL_FIELDS: GeneratorFields = {
  url: 'https://example.com',
  wifiSsid: '',
  wifiPassword: '',
  wifiEncryption: 'WPA',
  wifiHidden: false,
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  contactOrg: '',
  text: '',
  emailTo: '',
  emailSubject: '',
  emailBody: '',
  phone: '',
};

const KIND_TABS: Array<{ id: GeneratorKind; label: string }> = [
  { id: 'url', label: 'Website' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'contact', label: 'Contact Card' },
  { id: 'text', label: 'Note' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
];

export function GeneratorView({ appLanguage, prefill, onSendToScanner, onNotify }: GeneratorViewProps) {
  const labels = getLabels(appLanguage);
  const [kind, setKind] = useState<GeneratorKind>('url');
  const [fields, setFields] = useState<GeneratorFields>(INITIAL_FIELDS);
  const [ecc, setEcc] = useState<EccLevel>('M');
  const [presetIndex, setPresetIndex] = useState(0);
  const [monogram, setMonogram] = useState('');
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    if (!prefill) return;
    setKind(prefill.kind);
    setFields((prev) => ({
      ...prev,
      url: prefill.kind === 'url' ? prefill.value : prev.url,
      text: prefill.kind === 'text' ? prefill.value : prev.text,
      phone: prefill.kind === 'phone' ? prefill.value.replace(/^tel:/i, '') : prev.phone,
      emailTo: prefill.kind === 'email' ? prefill.value.replace(/^mailto:/i, '').split('?')[0] : prev.emailTo,
    }));
  }, [prefill]);

  const payload = useMemo(() => buildGeneratorPayload(kind, fields), [kind, fields]);
  const preset = COLOR_PRESETS[presetIndex] ?? COLOR_PRESETS[0];

  useEffect(() => {
    let cancelled = false;
    if (!payload) {
      setSvgMarkup('');
      return;
    }

    renderQrSvg(payload, {
      ecc,
      darkColor: preset.dark,
      lightColor: preset.light,
      monogram,
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });

    return () => {
      cancelled = true;
    };
  }, [payload, ecc, preset.dark, preset.light, monogram]);

  const updateField = <K extends keyof GeneratorFields>(key: K, value: GeneratorFields[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleDownloadPng = async () => {
    if (!payload) return;
    const pngUrl = await renderQrPngDataUrl(payload, {
      ecc,
      darkColor: preset.dark,
      lightColor: preset.light,
      monogram,
    });
    downloadFile(`mumcode-${kind}.png`, pngUrl);
    onNotify('Saved PNG QR image to your Downloads.');
  };

  const handleDownloadWifiCard = () => {
    if (kind !== 'wifi' || !svgMarkup || !fields.wifiSsid.trim()) return;
    const html = buildWifiCardHtml(
      fields.wifiSsid.trim(),
      fields.wifiPassword,
      fields.wifiEncryption,
      svgMarkup,
    );
    downloadFile('guest-wifi-card.html', html, 'text/html;charset=utf-8');
    onNotify('Saved printable Guest Wi-Fi Card.');
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    downloadFile(`mumcode-${kind}.svg`, svgMarkup, 'image/svg+xml;charset=utf-8');
    onNotify('Saved SVG QR graphic to your Downloads.');
  };

  const handleCopyImage = async () => {
    if (!payload) return;
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        onNotify('Image clipboard is not supported on this browser — use Save as PNG.');
        return;
      }
      const pngUrl = await renderQrPngDataUrl(payload, {
        ecc,
        darkColor: preset.dark,
        lightColor: preset.light,
        monogram,
      });
      const blob = await (await fetch(pngUrl)).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      onNotify('QR image copied! Paste it into any chat or email.');
    } catch {
      onNotify('Could not copy QR image — use Save as PNG instead.');
    }
  };

  const handleCopyPayload = async () => {
    if (!payload) return;
    const ok = await copyText(payload);
    onNotify(ok ? 'QR text copied!' : 'Could not copy QR text.');
  };

  return (
    <div className="two-col-grid">
      <section className="panel-card">
        <h2 className="section-heading">{labels.createHeading}</h2>
        <p className="section-lead">
          Share your home Wi-Fi, contact details, or favorite link cleanly without ads.
        </p>

        <div className="segmented-row" style={{ marginTop: 16 }} role="tablist" aria-label="QR Type">
          {KIND_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kind === tab.id}
              className={`seg-btn ${kind === tab.id ? 'is-active' : ''}`}
              onClick={() => setKind(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {kind === 'url' && (
          <div className="field-group">
            <label htmlFor="qr-url" className="field-label">
              Website Address
            </label>
            <input
              id="qr-url"
              className="input"
              type="url"
              placeholder="https://example.com"
              value={fields.url}
              onChange={(e) => updateField('url', e.target.value)}
            />
          </div>
        )}

        {kind === 'wifi' && (
          <>
            <div className="field-group">
              <label htmlFor="qr-wifi-ssid" className="field-label">
                Wi-Fi Network Name (SSID)
              </label>
              <input
                id="qr-wifi-ssid"
                className="input"
                placeholder="e.g., Home-WiFi"
                value={fields.wifiSsid}
                onChange={(e) => updateField('wifiSsid', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-wifi-pass" className="field-label">
                Wi-Fi Password
              </label>
              <input
                id="qr-wifi-pass"
                className="input"
                placeholder="Enter network password"
                value={fields.wifiPassword}
                onChange={(e) => updateField('wifiPassword', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-wifi-sec" className="field-label">
                Security Type
              </label>
              <select
                id="qr-wifi-sec"
                className="select"
                value={fields.wifiEncryption}
                onChange={(e) =>
                  updateField('wifiEncryption', e.target.value as GeneratorFields['wifiEncryption'])
                }
              >
                <option value="WPA">WPA / WPA2 / WPA3 (Most Common)</option>
                <option value="WEP">WEP (Older Router)</option>
                <option value="nopass">No Password (Open Network)</option>
              </select>
            </div>
            {fields.wifiEncryption === 'nopass' && (
              <div className="safety-banner is-caution" role="alert" style={{ marginTop: 8 }}>
                <strong>Open Network Warning:</strong> Anyone nearby can join without a password.
                Avoid sharing sensitive accounts on open Wi-Fi.
              </div>
            )}
          </>
        )}

        {kind === 'contact' && (
          <>
            <div className="field-group">
              <label htmlFor="qr-contact-name" className="field-label">
                Full Name
              </label>
              <input
                id="qr-contact-name"
                className="input"
                placeholder="e.g., Clara Johnson"
                value={fields.contactName}
                onChange={(e) => updateField('contactName', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-contact-phone" className="field-label">
                Phone Number
              </label>
              <input
                id="qr-contact-phone"
                className="input"
                type="tel"
                placeholder="+1 555 234 5678"
                value={fields.contactPhone}
                onChange={(e) => updateField('contactPhone', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-contact-email" className="field-label">
                Email Address
              </label>
              <input
                id="qr-contact-email"
                className="input"
                type="email"
                placeholder="clara@example.com"
                value={fields.contactEmail}
                onChange={(e) => updateField('contactEmail', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-contact-org" className="field-label">
                Company or Note (Optional)
              </label>
              <input
                id="qr-contact-org"
                className="input"
                placeholder="Studio / Family"
                value={fields.contactOrg}
                onChange={(e) => updateField('contactOrg', e.target.value)}
              />
            </div>
          </>
        )}

        {kind === 'text' && (
          <div className="field-group">
            <label htmlFor="qr-text" className="field-label">
              Message or Note
            </label>
            <textarea
              id="qr-text"
              className="textarea"
              placeholder="Write any note, gate code, or instructions..."
              value={fields.text}
              onChange={(e) => updateField('text', e.target.value)}
            />
          </div>
        )}

        {kind === 'email' && (
          <>
            <div className="field-group">
              <label htmlFor="qr-email-to" className="field-label">
                Recipient Email
              </label>
              <input
                id="qr-email-to"
                className="input"
                type="email"
                placeholder="hello@example.com"
                value={fields.emailTo}
                onChange={(e) => updateField('emailTo', e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="qr-email-subject" className="field-label">
                Subject Line (Optional)
              </label>
              <input
                id="qr-email-subject"
                className="input"
                placeholder="Quick question"
                value={fields.emailSubject}
                onChange={(e) => updateField('emailSubject', e.target.value)}
              />
            </div>
          </>
        )}

        {kind === 'phone' && (
          <div className="field-group">
            <label htmlFor="qr-phone" className="field-label">
              Phone Number
            </label>
            <input
              id="qr-phone"
              className="input"
              type="tel"
              placeholder="+1 555 234 5678"
              value={fields.phone}
              onChange={(e) => updateField('phone', e.target.value)}
            />
          </div>
        )}

        <div className="field-group">
          <span className="field-label">Color Style</span>
          <div className="segmented-row" style={{ marginBottom: 0 }}>
            {COLOR_PRESETS.map((item, idx) => (
              <button
                key={item.label}
                type="button"
                className={`seg-btn ${presetIndex === idx ? 'is-active' : ''}`}
                onClick={() => setPresetIndex(idx)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="qr-ecc" className="field-label">
            Print Quality
          </label>
          <select
            id="qr-ecc"
            className="select"
            value={monogram.trim() ? 'H' : ecc}
            disabled={Boolean(monogram.trim())}
            onChange={(e) => setEcc(e.target.value as EccLevel)}
          >
            <option value="L">Compact</option>
            <option value="M">Standard (Recommended)</option>
            <option value="Q">High (Best for stickers and printouts)</option>
            <option value="H">Extra Durable (Works even if smudged)</option>
          </select>
        </div>

        <div className="field-group" style={{ marginBottom: 0 }}>
          <label htmlFor="qr-monogram" className="field-label">
            Center Initials Badge (Optional, 1–2 letters)
          </label>
          <input
            id="qr-monogram"
            className="input"
            maxLength={2}
            placeholder="e.g., M or HQ (auto-enables High durability)"
            value={monogram}
            onChange={(e) => setMonogram(e.target.value.toUpperCase().slice(0, 2))}
          />
        </div>
      </section>

      <section className="panel-card">
        <h2 className="section-heading">Live QR Preview</h2>
        <p className="section-lead">
          Point another phone at this square to test it immediately, or save it as an image.
        </p>

        <div className="qr-preview-stage" style={{ marginTop: 16 }}>
          {svgMarkup ? (
            <div
              className="qr-svg-holder"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
              aria-label="Generated QR code preview"
            />
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <QrCode size={48} style={{ opacity: 0.45 }} />
              <p style={{ marginTop: 10 }}>Fill in a field on the left to generate your QR code.</p>
            </div>
          )}
        </div>

        {payload && (
          <div className="mono-box" aria-label="Encoded QR content">
            {payload}
          </div>
        )}

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!payload}
            onClick={() => void handleDownloadPng()}
          >
            <Download size={18} />
            Save as PNG
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={!svgMarkup}
            onClick={handleDownloadSvg}
          >
            <Download size={18} />
            Save as SVG
          </button>

          <button
            type="button"
            className="btn btn-outline"
            disabled={!payload}
            onClick={() => void handleCopyImage()}
          >
            <Copy size={18} />
            Copy QR Image
          </button>

          <button
            type="button"
            className="btn btn-outline"
            disabled={!payload}
            onClick={() => void handleCopyPayload()}
          >
            <Copy size={18} />
            Copy Text
          </button>

          <button
            type="button"
            className="btn btn-outline"
            disabled={!payload}
            onClick={() => onSendToScanner(payload)}
          >
            <ScanLine size={18} />
            Preview in Scanner
          </button>

          {kind === 'wifi' && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!svgMarkup || !fields.wifiSsid.trim()}
              onClick={handleDownloadWifiCard}
            >
              <Printer size={18} />
              Guest Wi-Fi Card
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
