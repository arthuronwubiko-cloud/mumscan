import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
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
  Star,
  Store,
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
  onOpenLens?: () => void;
  onNotify: (message: string) => void;
}

export function ResultSheet({
  appLanguage,
  record,
  onToggleFavorite,
  onClearCurrent,
  onOpenLens,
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
        <h2 className="section-heading">Your scan results appear here</h2>
        <p className="section-lead">
          Website links are checked for safety before anything opens, and barcodes load nutrition,
          ingredients, and store prices right on this page.
        </p>
        <div className="detail-grid" style={{ marginTop: 18 }}>
          <div className="detail-row">
            <span className="detail-label">Website Links</span>
            <span>Safety check shown before opening</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Wi-Fi Cards</span>
            <span>Shows network name and password copy</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Product Barcodes</span>
            <span>Food facts, ingredients, and store prices in one view</span>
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
      onNotify(
        `Translated from ${getLanguageDisplayName(res.detectedLang)} into ${getLanguageDisplayName(appLanguage)}.`,
      );
    } catch {
      onNotify('Translation is busy right now. Please check your connection and try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCopy = async (value: string, label = 'Copied to clipboard') => {
    const ok = await copyText(value);
    onNotify(ok ? label : 'Could not copy automatically. Please select and copy the text.');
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

  const productData = productLookup.data;
  const nutrition = productData?.nutritionFacts;
  const nutritionCells: Array<{ label: string; value: string }> = [];
  if (nutrition) {
    if (nutrition.energyKcal !== undefined) {
      nutritionCells.push({ label: 'Calories (100g)', value: `${nutrition.energyKcal} kcal` });
    }
    if (nutrition.fat !== undefined) {
      nutritionCells.push({ label: 'Fat', value: `${nutrition.fat} g` });
    }
    if (nutrition.saturatedFat !== undefined) {
      nutritionCells.push({ label: 'Sat. Fat', value: `${nutrition.saturatedFat} g` });
    }
    if (nutrition.carbs !== undefined) {
      nutritionCells.push({ label: 'Carbs', value: `${nutrition.carbs} g` });
    }
    if (nutrition.sugars !== undefined) {
      nutritionCells.push({ label: 'Sugars', value: `${nutrition.sugars} g` });
    }
    if (nutrition.fiber !== undefined) {
      nutritionCells.push({ label: 'Fiber', value: `${nutrition.fiber} g` });
    }
    if (nutrition.protein !== undefined) {
      nutritionCells.push({ label: 'Protein', value: `${nutrition.protein} g` });
    }
    if (nutrition.salt !== undefined) {
      nutritionCells.push({ label: 'Salt', value: `${nutrition.salt} g` });
    }
  }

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
        {productData?.found && productData.name ? productData.name : parsed.title}
      </h2>
      <p className="section-lead">
        {productData?.found && (productData.brand || productData.quantity)
          ? [productData.brand, productData.quantity].filter(Boolean).join(' · ')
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
              title="Looking up product details and store prices..."
              rows={3}
            />
          )}

          {productLookup.status === 'loaded' && productData?.found && (
            <div className="product-card" style={{ margin: 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="product-card-body">
                  {productData.imageUrl && (
                    <img
                      src={productData.imageUrl}
                      alt={productData.name || 'Product photo'}
                      className="product-thumb"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="chip-row" style={{ marginBottom: 8 }}>
                      <span className="pill pill-accent">{productData.classification}</span>
                      <span className="pill">
                        {productData.fromCache ? 'Saved Offline' : productData.sourceName}
                      </span>
                      {productData.gs1Origin && (
                        <span className="pill">Origin: {productData.gs1Origin}</span>
                      )}
                      {productData.priceRange && (
                        <span className="pill">Typical Price: {productData.priceRange}</span>
                      )}
                      {productData.nutriscoreGrade && (
                        <span className="pill">Nutri-Score {productData.nutriscoreGrade}</span>
                      )}
                      {nutrition?.ecoscoreGrade && (
                        <span className="pill">Eco-Score {nutrition.ecoscoreGrade}</span>
                      )}
                    </div>

                    {productData.isAlcoholic && (
                      <div
                        className="safety-banner is-caution"
                        style={{ margin: '0 0 10px', padding: '10px 12px' }}
                      >
                        <strong>Alcoholic Beverage Notice:</strong>{' '}
                        {productData.alcoholAbv
                          ? `Listed alcohol strength: ${productData.alcoholAbv}.`
                          : 'Contains alcohol. Check bottle label for strength.'}
                      </div>
                    )}

                    {productData.description && (
                      <p style={{ margin: '0 0 10px', fontSize: '0.94rem', color: 'var(--text-primary)' }}>
                        <strong>About This Product:</strong> {productData.description}
                      </p>
                    )}

                    {productData.usageSummary && (
                      <p style={{ margin: '0 0 10px', fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                        <strong>Suggested Uses:</strong> {productData.usageSummary.slice(0, 260)}
                        {productData.usageSummary.length > 260 ? '...' : ''}
                      </p>
                    )}

                    {productData.safetyWarnings && (
                      <div
                        className="safety-banner is-caution"
                        style={{ margin: '0 0 10px', padding: '10px 12px' }}
                      >
                        <strong>Label Warnings:</strong> {productData.safetyWarnings.slice(0, 260)}
                        {productData.safetyWarnings.length > 260 ? '...' : ''}
                      </div>
                    )}

                    {productData.highlights.length > 0 && (
                      <div style={{ marginBottom: 8 }}>
                        <strong>Key Highlights:</strong>
                        <ul className="safety-list" style={{ marginTop: 4 }}>
                          {productData.highlights.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {productData.allergens.length > 0 && (
                      <p style={{ margin: '0 0 6px', fontSize: '0.92rem' }}>
                        <strong>Allergens:</strong> {productData.allergens.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {/* In-App Food & Nutrition Facts */}
                {(nutritionCells.length > 0 || nutrition?.servingSize) && (
                  <div className="subcard-panel">
                    <div className="subcard-head">
                      <strong>Nutrition &amp; Food Facts</strong>
                      {nutrition?.servingSize && (
                        <span className="pill">Serving: {nutrition.servingSize}</span>
                      )}
                    </div>
                    {nutritionCells.length > 0 && (
                      <div className="nutrition-grid">
                        {nutritionCells.map((cell) => (
                          <div key={cell.label} className="nutrition-cell">
                            <span className="nutrition-label">{cell.label}</span>
                            <strong className="nutrition-val">{cell.value}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* In-App Store Prices & Retailers */}
                {(productData.storeOffers.length > 0 ||
                  productData.priceRange ||
                  productData.retailStores.length > 0) && (
                  <div className="subcard-panel">
                    <div className="subcard-head">
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Store size={16} color="var(--accent-primary)" />
                        Store Price Comparison
                      </strong>
                      {productData.priceRange && (
                        <span className="pill pill-accent">Range: {productData.priceRange}</span>
                      )}
                    </div>

                    {productData.storeOffers.length > 0 ? (
                      <div className="offer-list">
                        {productData.storeOffers.map((offer, idx) => (
                          <div key={`${offer.merchant}-${idx}`} className="offer-row">
                            <div style={{ minWidth: 0 }}>
                              <strong>{offer.merchant}</strong>
                              {(offer.availability || offer.condition) && (
                                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                                  {[offer.condition, offer.availability].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </div>
                            <span className="pill">{offer.price || 'Check store'}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        No individual merchant listings were returned for this barcode yet.
                      </p>
                    )}

                    {productData.retailStores.length > 0 && (
                      <p style={{ margin: '8px 0 0', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                        <strong>Reported Stores:</strong> {productData.retailStores.join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {productData.ingredientBreakdown.length > 0 && (
                  <div>
                    <strong style={{ display: 'block', marginBottom: 6 }}>
                      Ingredients &amp; What Each Does ({productData.ingredientBreakdown.length}):
                    </strong>
                    <div className="detail-grid" style={{ margin: 0 }}>
                      {productData.ingredientBreakdown.map((item) => (
                        <div
                          key={`${item.name}-${item.percentage ?? ''}`}
                          className="detail-row"
                          style={{
                            background: 'var(--bg-panel)',
                            border: '1px solid var(--border-hairline)',
                          }}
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

          {productLookup.status === 'loaded' && !productData?.found && (
            <div className="product-card" style={{ margin: 0 }}>
              <div className="chip-row" style={{ marginBottom: 8 }}>
                {productData?.gs1Origin && (
                  <span className="pill pill-accent">Made / Registered in: {productData.gs1Origin}</span>
                )}
              </div>
              <p style={{ margin: '0 0 12px', color: 'var(--text-primary)' }}>
                We couldn&apos;t find barcode <code>{parsed.product.code}</code> automatically.
                Take a photo of the front or back label and MumScan will read the ingredients for
                you.
              </p>
              {onOpenLens && (
                <button type="button" className="btn btn-primary" onClick={onOpenLens}>
                  <Camera size={18} />
                  Take Photo of Label
                </button>
              )}
            </div>
          )}

          {productLookup.status === 'error' && (
            <div className="product-card" style={{ margin: 0 }}>
              <p style={{ margin: '0 0 10px', color: 'var(--text-muted)' }}>
                We couldn&apos;t load product details right now. Please check your connection, or
                take a photo of the label instead.
              </p>
              {onOpenLens && (
                <button type="button" className="btn btn-secondary" onClick={onOpenLens}>
                  <Camera size={18} />
                  Take Photo of Label
                </button>
              )}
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
          <strong>Translated ({getLanguageDisplayName(appLanguage)}):</strong>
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
              : `Translate (${detectedLang === 'unknown' ? 'Auto' : getLanguageDisplayName(detectedLang)} to ${getLanguageDisplayName(appLanguage)})`}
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
              void handleOpen(parsed.email?.to ? `mailto:${parsed.email.to}` : record.rawValue)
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
