import { useState } from 'react';
import {
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Languages,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  searchGlobalCatalog,
  type OpenFoodFactsProduct,
} from '../core/productLookup';
import { decodeImageSource } from '../core/scannerEngine';
import {
  autoTranslateText,
  buildGoogleTranslateUrl,
  CORE_TRANSLATION_LANGUAGES,
  detectTextLanguage,
  EXTRA_ONLINE_LANGUAGES,
  getLanguageDisplayName,
} from '../core/translator';
import { openExternalSafe } from '../platform/bridge';
import type { AppLanguage, ScanFormat, ScanSource } from '../types/scan';

interface CatalogViewProps {
  appLanguage: AppLanguage;
  onSelectBarcode: (barcode: string, format: ScanFormat, source: ScanSource) => void;
  onNotify: (message: string) => void;
}

export function CatalogView({
  appLanguage,
  onSelectBarcode,
  onNotify,
}: CatalogViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OpenFoodFactsProduct[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isScanningUrl, setIsScanningUrl] = useState(false);

  const [translateInput, setTranslateInput] = useState('');
  const [targetLang, setTargetLang] = useState<string>(appLanguage);
  const [translatedOutput, setTranslatedOutput] = useState('');
  const [detectedSourceLabel, setDetectedSourceLabel] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  const handleCatalogSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q) return;
    setQuery(q);
    setIsSearching(true);
    setHasSearched(true);
    try {
      const found = await searchGlobalCatalog(q);
      setResults(found);
      if (found.length === 0) {
        onNotify('No direct catalog match — tap Search Global Web below.');
      }
    } catch {
      onNotify('Could not reach worldwide product catalogs right now.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleScanWebImageUrl = async () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    setIsScanningUrl(true);
    try {
      const decoded = await decodeImageSource(url);
      onSelectBarcode(decoded.rawValue, decoded.format, 'image');
      onNotify('Decoded the barcode from that web image!');
    } catch {
      onNotify(
        'That website blocks direct image reading (CORS). Save or copy the image and paste with Cmd+V or Scan from Photos!',
      );
    } finally {
      setIsScanningUrl(false);
    }
  };

  const handleTranslate = async () => {
    if (!translateInput.trim()) return;
    setIsTranslating(true);
    try {
      const res = await autoTranslateText(translateInput, targetLang);
      setTranslatedOutput(res.translatedText);
      setDetectedSourceLabel(
        res.detectedLang === 'unknown'
          ? 'Auto-detected'
          : `Detected: ${getLanguageDisplayName(res.detectedLang)}`,
      );
      onNotify(res.fromCache ? 'Translated instantly from local cache.' : 'Translated!');
    } catch {
      onNotify('Translation service was busy — tap Google Translate below.');
    } finally {
      setIsTranslating(false);
    }
  };

  const detectedLive = translateInput.trim() ? detectTextLanguage(translateInput) : 'unknown';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="panel-card">
        <div className="chip-row">
          <span className="pill pill-accent">
            <Globe size={15} />
            Worldwide Catalog (Zero Region Lock)
          </span>
          <span className="pill">Food · Beverages · Alcohol · Perfumes · Soaps · Barcodes</span>
        </div>
        <h2 className="section-heading">Search any product worldwide</h2>
        <p className="section-lead">
          Type any item name or barcode—from perfumes and soaps to snacks and drinks—to view its
          highlights, ingredients, and what each ingredient does.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCatalogSearch();
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}
        >
          <input
            className="input"
            style={{ flex: '1 1 260px' }}
            placeholder="Type e.g. Chanel Perfume, Dove Soap, Nutella, Whiskey, or barcode..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={isSearching}>
            {isSearching ? <Loader2 size={18} className="spin-icon" /> : <Search size={18} />}
            {isSearching ? 'Searching...' : 'Search Worldwide'}
          </button>
        </form>

        <div className="btn-row" style={{ marginTop: 10 }}>
          {['Dove Soap', 'Chanel Perfume', 'Olive Oil', 'Nutella'].map((sample) => (
            <button
              key={sample}
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => void handleCatalogSearch(sample)}
            >
              <Sparkles size={15} />
              {sample}
            </button>
          ))}
        </div>

        {hasSearched && !isSearching && (
          <div style={{ marginTop: 18 }}>
            {results.length === 0 ? (
              <div className="history-item">
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                  No direct Open Facts match for <strong>{query}</strong>.
                </p>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      void openExternalSafe(
                        `https://www.google.com/search?q=${encodeURIComponent(query + ' ingredients details')}`,
                      )
                    }
                  >
                    <ExternalLink size={17} />
                    Search Global Web
                  </button>
                </div>
              </div>
            ) : (
              <div className="detail-grid">
                {results.map((item) => (
                  <article key={`${item.code}-${item.name ?? ''}`} className="history-item">
                    <div className="product-card-body">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.name || 'Product'}
                          className="product-thumb"
                        />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="chip-row" style={{ marginBottom: 6 }}>
                          <span className="pill pill-accent">{item.classification}</span>
                          {item.sourceName && <span className="pill">{item.sourceName}</span>}
                          {item.quantity && <span className="pill">{item.quantity}</span>}
                        </div>
                        <h3 style={{ margin: '0 0 4px' }}>{item.name || 'Unnamed Product'}</h3>
                        {item.brand && (
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                            {item.brand} · Barcode: <code>{item.code}</code>
                          </div>
                        )}
                        {item.ingredientBreakdown.length > 0 && (
                          <p style={{ margin: '8px 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                            <strong>{item.ingredientBreakdown.length} ingredients mapped</strong> —{' '}
                            {item.ingredientBreakdown
                              .slice(0, 3)
                              .map((i) => `${i.name} (${i.role})`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 42 }}
                        onClick={() => onSelectBarcode(item.code, 'EAN_13', 'sample')}
                      >
                        View Full Ingredients &amp; Functions
                      </button>
                      {item.ingredientsRaw && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ minHeight: 42 }}
                          onClick={() => {
                            setTranslateInput(item.ingredientsRaw || '');
                            onNotify('Copied ingredients into the Auto-Translator below.');
                          }}
                        >
                          <Languages size={17} />
                          Send to Translator
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="two-col-grid">
        <section className="panel-card">
          <h2 className="section-heading">Visual Search &amp; Web Image URL</h2>
          <p className="section-lead">
            Scan a barcode from a direct web image URL, or launch Google Lens Visual Search for
            unlabeled objects, perfumes, or text.
          </p>
          <div className="field-group" style={{ marginTop: 14 }}>
            <label htmlFor="web-img-url" className="field-label">
              Online Image URL
            </label>
            <input
              id="web-img-url"
              className="input"
              type="url"
              placeholder="https://example.com/barcode-image.png"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
            />
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!imageUrlInput.trim() || isScanningUrl}
              onClick={() => void handleScanWebImageUrl()}
            >
              <ImageIcon size={18} />
              {isScanningUrl ? 'Scanning Image...' : 'Scan Barcode from Image URL'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                void openExternalSafe(
                  imageUrlInput.trim()
                    ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imageUrlInput.trim())}`
                    : 'https://lens.google.com/',
                )
              }
            >
              <ExternalLink size={18} />
              Open Google Lens Visual Search
            </button>
          </div>
        </section>

        <section className="panel-card">
          <div className="chip-row" style={{ marginBottom: 8 }}>
            <span className="pill pill-accent">Auto-Detects Language</span>
            {detectedLive !== 'unknown' && (
              <span className="pill">Detected: {getLanguageDisplayName(detectedLive)}</span>
            )}
          </div>
          <h2 className="section-heading">Label &amp; Visual Translator</h2>
          <p className="section-lead">
            7 core languages built in (English, Spanish, Japanese, Chinese, French, Portuguese,
            Arabic) plus extra languages downloadable from the internet.
          </p>
          <div className="field-group" style={{ marginTop: 14 }}>
            <label htmlFor="translate-source" className="field-label">
              Text or Ingredients (Language detected automatically)
            </label>
            <textarea
              id="translate-source"
              className="textarea"
              placeholder="Paste foreign text, scanned label text, or ingredients..."
              value={translateInput}
              onChange={(e) => setTranslateInput(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="translate-lang" className="field-label">
              Translate Into
            </label>
            <select
              id="translate-lang"
              className="select"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
            >
              <optgroup label="Core Built-In Languages">
                {CORE_TRANSLATION_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Additional Languages (Downloaded via Internet)">
                {EXTRA_ONLINE_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!translateInput.trim() || isTranslating}
              onClick={() => void handleTranslate()}
            >
              <Languages size={18} />
              {isTranslating ? 'Translating...' : 'Auto-Detect & Translate'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={!translateInput.trim()}
              onClick={() =>
                void openExternalSafe(buildGoogleTranslateUrl(translateInput, targetLang))
              }
            >
              <ExternalLink size={18} />
              Google Translate
            </button>
          </div>
          {translatedOutput && (
            <div className="mono-box" style={{ marginTop: 14 }}>
              {detectedSourceLabel && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                  {detectedSourceLabel}
                </div>
              )}
              {translatedOutput}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
