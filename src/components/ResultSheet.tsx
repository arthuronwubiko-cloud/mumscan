import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Languages,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Wifi,
} from 'lucide-react';
import { lookupProductByBarcode, type OpenFoodFactsProduct } from '../core/productLookup';
import {
  autoTranslateText,
  detectTextLanguage,
  getLanguageDisplayName,
} from '../core/translator';
import type { AppLanguage, ScanRecord } from '../types/scan';
import { copyText, openExternalSafe, shareContent } from '../platform/bridge';
import { SkeletonCard } from './SkeletonCard';

interface ResultSheetProps {
  appLanguage: AppLanguage;
  record: ScanRecord | null;
  onToggleFavorite: (id: string) => void;
  onClearCurrent: () => void;
  onNotify: (message: string) => void;
}

export function ResultSheet({
  appLanguage,
  record,
  onToggleFavorite,
  onClearCurrent,
  onNotify,
}: ResultSheetProps) {
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [productLookup, setProductLookup] = useState<{
    status: 'idle' | 'loading' | 'loaded' | 'error';
    data?: OpenFoodFactsProduct;
    error?: string;
  }>({ status: 'idle' });

  const productCode = record?.parsed.product?.code;

  useEffect(() => {
    setShowWifiPassword(false);
    setTranslatedText(null);
    if (!productCode) {
      setProductLookup({ status: 'idle' });
      return;
    }

    const controller = new AbortController();
    setProductLookup({ status: 'loading' });

    lookupProductByBarcode(productCode, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setProductLookup({ status: 'loaded', data });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setProductLookup({
            status: 'error',
            error: err instanceof Error ? err.message : 'Could not reach product database.',
          });
        }
      });

    return () => controller.abort();
  }, [productCode]);

  if (!record) {
    return (
      <section className="panel-card" aria-live="polite">
        <div className="chip-row">
          <span className="pill pill-accent">
            <ShieldCheck size={16} />
            Ready to Scan
          </span>
        </div>
        <h2 className="section-heading">Your scan details appear here</h2>
        <p className="section-lead">
          When you scan a QR code or barcode, we check any website link for safety first so
          nothing opens by surprise.
        </p>
        <div className="detail-grid" style={{ marginTop: 18 }}>
          <div className="detail-row">
            <span className="detail-label">Website Links</span>
            <span>Safety check shown before opening</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Wi-Fi Cards</span>
            <span>Shows network name &amp; easy password copy</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Grocery &amp; Retail Barcodes</span>
            <span>Free Open Food Facts lookup &amp; price search</span>
          </div>
        </div>
      </section>
    );
  }

  const { parsed } = record;
  const safety = parsed.safety;

  const translatableSource =
    productLookup.data?.ingredientsRaw || (parsed.kind === 'text' ? record.rawValue : '');
  const detectedLang = translatableSource ? detectTextLanguage(translatableSource) : 'unknown';

  const handleAutoTranslate = async () => {
    if (!translatableSource) return;
    setIsTranslating(true);
    try {
      const res = await autoTranslateText(translatableSource, appLanguage);
      setTranslatedText(res.translatedText);
      onNotify(`Translated from ${getLanguageDisplayName(res.detectedLang)} into ${getLanguageDisplayName(appLanguage)}.`);
    } catch {
      onNotify('Could not translate right now — check your internet connection.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCopy = async (value: string, label = 'Copied to clipboard') => {
    const ok = await copyText(value);
    onNotify(ok ? label : 'Could not copy automatically — please select and copy the text.');
  };

  const handleOpen = async (url: string) => {
    const result = await openExternalSafe(url);
    if (!result.ok) {
      onNotify(result.error || 'Could not open that link.');
    }
  };

  const handleShare = async () => {
    const outcome = await shareContent({
      title: parsed.title,
      text: record.rawValue,
      url: parsed.kind === 'url' && safety?.level !== 'danger' ? record.rawValue : undefined,
    });
    if (outcome === 'copied') {
      onNotify('Copied details so you can paste them into Messages or Mail.');
    } else if (outcome === 'shared') {
      onNotify('Shared successfully.');
    }
  };

  return (
    <section className="panel-card" aria-live="polite">
      <div className="chip-row">
        <span className="pill pill-accent">
          <QrCode size={15} />
          {parsed.kindLabel}
        </span>
        <span className="pill">{parsed.formatLabel}</span>
        <span className="pill">
          {new Date(record.scannedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>

      <h2 className="section-heading" style={{ wordBreak: 'break-word' }}>
        {productLookup.data?.found && productLookup.data.name
          ? productLookup.data.name
          : parsed.title}
      </h2>
      <p className="section-lead">
        {productLookup.data?.found && (productLookup.data.brand || productLookup.data.quantity)
          ? [productLookup.data.brand, productLookup.data.quantity].filter(Boolean).join(' · ')
          : parsed.subtitle}
      </p>

      {safety && (
        <div className={`safety-banner is-${safety.level}`}>
          <div className="safety-header">
            {safety.level === 'safe' && <CheckCircle2 size={20} />}
            {safety.level === 'caution' && <AlertTriangle size={20} />}
            {safety.level === 'danger' && <ShieldAlert size={20} />}
            <span>
              {safety.level === 'safe'
                ? 'Link Safety Check: Looks Safe'
                : safety.level === 'caution'
                  ? 'Link Safety Check: Double-Check Carefully'
                  : 'Link Safety Check: Suspicious Link'}
            </span>
          </div>
          {safety.warnings.length > 0 && (
            <ul className="safety-list">
              {safety.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {parsed.product && (
        <div style={{ margin: '14px 0' }}>
          {productLookup.status === 'loading' && (
            <SkeletonCard
              compact
              title="Looking up product details across global databases..."
              subtitle="Checking local cache, Open Facts, and UPC Global Catalog"
              rows={3}
            />
          )}

          {productLookup.status === 'loaded' && productLookup.data?.found && (
            <div className="product-card" style={{ margin: 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="product-card-body">
                  {productLookup.data.imageUrl && (
                    <img
                      src={productLookup.data.imageUrl}
                      alt={productLookup.data.name || 'Product photo'}
                      className="product-thumb"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="chip-row" style={{ marginBottom: 8 }}>
                      <span className="pill pill-accent">
                        {productLookup.data.classification}
                      </span>
                      <span className="pill">
                        {productLookup.data.fromCache
                          ? 'Local Cache (Offline Ready)'
                          : `${productLookup.data.sourceName} (Live)`}
                      </span>
                      {productLookup.data.priceRange && (
                        <span className="pill">
                          Typical Price: {productLookup.data.priceRange}
                        </span>
                      )}
                      {productLookup.data.nutriscoreGrade && (
                        <span className="pill">
                          Nutri-Score: {productLookup.data.nutriscoreGrade}
                        </span>
                      )}
                    </div>

                    {productLookup.data.isAlcoholic && (
                      <div
                        className="safety-banner is-caution"
                        style={{ margin: '0 0 10px', padding: '10px 12px' }}
                      >
                        <strong>Alcoholic Beverage Notice:</strong>{' '}
                        {productLookup.data.alcoholAbv
                          ? `Listed alcohol strength: ${productLookup.data.alcoholAbv}.`
                          : 'Classified as containing alcohol — verify strength on bottle label.'}
                      </div>
                    )}

                    {productLookup.data.description && (
                      <p style={{ margin: '0 0 10px', fontSize: '0.94rem', color: 'var(--text-primary)' }}>
                        <strong>About This Product:</strong> {productLookup.data.description}
                      </p>
                    )}

                    {productLookup.data.highlights.length > 0 && (
                      <div style={{ marginBottom: 8 }}>
                        <strong>Key Highlights &amp; Selling Points:</strong>
                        <ul className="safety-list" style={{ marginTop: 4 }}>
                          {productLookup.data.highlights.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {productLookup.data.allergens.length > 0 && (
                      <p style={{ margin: '0 0 6px', fontSize: '0.92rem' }}>
                        <strong>Allergens:</strong> {productLookup.data.allergens.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {productLookup.data.ingredientBreakdown.length > 0 && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 6 }}>
                      Ingredients &amp; What Each Does ({productLookup.data.ingredientBreakdown.length}):
                    </strong>
                    <div className="detail-grid" style={{ margin: 0 }}>
                      {productLookup.data.ingredientBreakdown.map((item) => (
                        <div
                          key={`${item.name}-${item.percentage ?? ''}`}
                          className="detail-row"
                          style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-hairline)' }}
                        >
                          <strong>
                            {item.name}
                            {item.percentage ? ` (${item.percentage})` : ''}
                          </strong>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                            {item.role}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {productLookup.status === 'loaded' && !productLookup.data?.found && (
            <div className="product-card" style={{ margin: 0 }}>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                No match found in Open Food / Beauty / Products Facts for barcode{' '}
                <code>{parsed.product.code}</code>. Use <strong>Compare Prices Online</strong> below
                to look it up directly across stores.
              </p>
            </div>
          )}

          {productLookup.status === 'error' && (
            <div className="product-card" style={{ margin: 0 }}>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                Could not load live product info right now (offline or busy). You can still copy
                or search barcode <code>{parsed.product.code}</code> online below.
              </p>
            </div>
          )}
        </div>
      )}

      {parsed.wifi && (
        <div className="detail-grid">
          <div className="detail-row">
            <span className="detail-label">
              <Wifi size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Network Name (SSID)
            </span>
            <span className="detail-value">{parsed.wifi.ssid}</span>
          </div>
          {parsed.wifi.password && (
            <div className="detail-row">
              <span className="detail-label">Password</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="detail-value">
                  {showWifiPassword ? parsed.wifi.password : '••••••••••••'}
                </span>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minHeight: 38, padding: '4px 10px' }}
                  onClick={() => setShowWifiPassword((prev) => !prev)}
                >
                  {showWifiPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  {showWifiPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {parsed.contact && (
        <div className="detail-grid">
          {parsed.contact.phone && (
            <div className="detail-row">
              <span className="detail-label">Phone</span>
              <span className="detail-value">{parsed.contact.phone}</span>
            </div>
          )}
          {parsed.contact.email && (
            <div className="detail-row">
              <span className="detail-label">Email</span>
              <span className="detail-value">{parsed.contact.email}</span>
            </div>
          )}
          {parsed.contact.organization && (
            <div className="detail-row">
              <span className="detail-label">Company</span>
              <span className="detail-value">{parsed.contact.organization}</span>
            </div>
          )}
        </div>
      )}

      {parsed.email && (
        <div className="detail-grid">
          <div className="detail-row">
            <span className="detail-label">Send To</span>
            <span className="detail-value">{parsed.email.to}</span>
          </div>
          {parsed.email.subject && (
            <div className="detail-row">
              <span className="detail-label">Subject</span>
              <span className="detail-value">{parsed.email.subject}</span>
            </div>
          )}
        </div>
      )}

      <div className="mono-box" aria-label="Full scanned content">
        {record.rawValue}
      </div>

      {translatedText && (
        <div className="product-card" style={{ marginTop: 8 }}>
          <strong>
            Translated ({getLanguageDisplayName(appLanguage)}):
          </strong>
          <div style={{ marginTop: 6 }}>{translatedText}</div>
        </div>
      )}

      <div className="btn-row">
        {translatableSource && detectedLang !== appLanguage && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isTranslating}
            onClick={() => void handleAutoTranslate()}
          >
            <Languages size={18} />
            {isTranslating
              ? 'Translating...'
              : `Auto-Translate (${detectedLang === 'unknown' ? 'Auto' : getLanguageDisplayName(detectedLang)} → ${getLanguageDisplayName(appLanguage)})`}
          </button>
        )}
        {parsed.kind === 'url' && safety?.level !== 'danger' && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleOpen(record.rawValue)}
          >
            <ExternalLink size={18} />
            {safety?.level === 'caution' ? 'Open Website Anyway' : 'Open Website'}
          </button>
        )}

        {parsed.kind === 'url' &&
          safety?.level === 'danger' &&
          safety.protocol !== 'javascript' &&
          safety.protocol !== 'data' &&
          safety.protocol !== 'vbscript' &&
          safety.protocol !== 'file' && (
            <button
              type="button"
              className="btn btn-danger-outline"
              onClick={() => void handleOpen(record.rawValue)}
            >
              <AlertTriangle size={18} />
              Open at Own Risk
            </button>
          )}

        {parsed.wifi?.password && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleCopy(parsed.wifi!.password, 'Wi-Fi password copied!')}
          >
            <Copy size={18} />
            Copy Wi-Fi Password
          </button>
        )}

        {parsed.kind === 'phone' && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleOpen(record.rawValue)}
          >
            <Phone size={18} />
            Call Number
          </button>
        )}

        {parsed.kind === 'email' && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              void handleOpen(
                parsed.email?.to ? `mailto:${parsed.email.to}` : record.rawValue,
              )
            }
          >
            <Mail size={18} />
            Open Mail App
          </button>
        )}

        {parsed.kind === 'sms' && parsed.sms && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleOpen(`sms:${parsed.sms!.phone}`)}
          >
            <MessageSquare size={18} />
            Open Messages
          </button>
        )}

        {parsed.geo && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleOpen(parsed.geo!.mapsUrl)}
          >
            <MapPin size={18} />
            Open in Maps
          </button>
        )}

        {parsed.product && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleOpen(parsed.product!.lookupUrls.googleShopping)}
            >
              <ShoppingBag size={18} />
              Compare Prices Online
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void handleOpen(parsed.product!.lookupUrls.openFoodFacts)}
            >
              Open Food Facts Page
            </button>
          </>
        )}

        {parsed.contact?.phone && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleOpen(`tel:${parsed.contact!.phone}`)}
          >
            <Phone size={18} />
            Call Contact
          </button>
        )}

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void handleCopy(record.rawValue)}
        >
          <Copy size={18} />
          Copy
        </button>

        <button type="button" className="btn btn-outline" onClick={() => void handleShare()}>
          <Share2 size={18} />
          Share
        </button>

        <button
          type="button"
          className={`btn ${record.favorite ? 'btn-warm' : 'btn-outline'}`}
          onClick={() => onToggleFavorite(record.id)}
        >
          <Star size={18} fill={record.favorite ? 'currentColor' : 'none'} />
          {record.favorite ? 'Favorited' : 'Save Favorite'}
        </button>

        <button type="button" className="btn btn-outline" onClick={onClearCurrent}>
          <Trash2 size={18} />
          Clear
        </button>
      </div>
    </section>
  );
}
