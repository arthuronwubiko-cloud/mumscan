import { useRef, useState } from 'react';
import {
  Camera,
  Globe,
  ImagePlus,
  Languages,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { analyzePhotoInApp, type InAppLensResult } from '../core/inAppLens';
import {
  searchGlobalCatalog,
  type OpenFoodFactsProduct,
} from '../core/productLookup';
import {
  autoTranslateText,
  CORE_TRANSLATION_LANGUAGES,
  detectTextLanguage,
  EXTRA_ONLINE_LANGUAGES,
  getLanguageDisplayName,
} from '../core/translator';
import type { AppLanguage, ScanFormat, ScanSource } from '../types/scan';
import { SkeletonCard } from './SkeletonCard';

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
  const cameraPhotoRef = useRef<HTMLInputElement | null>(null);
  const libraryPhotoRef = useRef<HTMLInputElement | null>(null);

  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [lensStage, setLensStage] = useState('');
  const [lensResult, setLensResult] = useState<InAppLensResult | null>(null);
  const [lensTranslated, setLensTranslated] = useState('');
  const [isTranslatingLens, setIsTranslatingLens] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OpenFoodFactsProduct[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [translateInput, setTranslateInput] = useState('');
  const [targetLang, setTargetLang] = useState<string>(appLanguage);
  const [translatedOutput, setTranslatedOutput] = useState('');
  const [detectedSourceLabel, setDetectedSourceLabel] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  const handleAnalyzePhoto = async (file: File) => {
    setIsAnalyzingPhoto(true);
    setLensTranslated('');
    setLensStage('Preparing photo inside MumScan...');
    try {
      const outcome = await analyzePhotoInApp(file, (step) => setLensStage(step));
      setLensResult(outcome);
      if (outcome.ocrText) {
        setTranslateInput(outcome.ocrText);
      }
      onNotify('Visual Lens finished analyzing your photo inside MumScan!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not analyze that photo.');
    } finally {
      setIsAnalyzingPhoto(false);
      setLensStage('');
    }
  };

  const handleTranslateLensOcr = async () => {
    if (!lensResult?.ocrText) return;
    setIsTranslatingLens(true);
    try {
      const res = await autoTranslateText(lensResult.ocrText, appLanguage);
      setLensTranslated(res.translatedText);
      onNotify(`Translated to ${getLanguageDisplayName(appLanguage)}.`);
    } catch {
      onNotify('Could not translate right now — check your internet connection.');
    } finally {
      setIsTranslatingLens(false);
    }
  };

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
        onNotify('No exact match in the global catalog — try snapping a label photo above.');
      }
    } catch {
      onNotify('Could not reach worldwide product catalogs right now.');
    } finally {
      setIsSearching(false);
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
      onNotify('Free translation service was busy — please try again in a moment.');
    } finally {
      setIsTranslating(false);
    }
  };

  const detectedLive = translateInput.trim() ? detectTextLanguage(translateInput) : 'unknown';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 100% In-App Visual Lens (Zero External Redirects) */}
      <section className="panel-card">
        <div className="chip-row">
          <span className="pill pill-accent">100% Inside MumScan</span>
          <span className="pill">No External Sites · No Ads · $0 Free</span>
        </div>
        <h2 className="section-heading">In-App Visual Lens</h2>
        <p className="section-lead">
          Snap or pick a photo of any bottle, perfume, soap, jar, or foreign label—MumScan reads the
          text, identifies what it is, explains ingredients, and translates right here.
        </p>

        <div className="btn-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isAnalyzingPhoto}
            onClick={() => cameraPhotoRef.current?.click()}
          >
            <Camera size={18} />
            Take Photo with Camera
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isAnalyzingPhoto}
            onClick={() => libraryPhotoRef.current?.click()}
          >
            <ImagePlus size={18} />
            Pick Photo from Library
          </button>
        </div>

        <input
          ref={cameraPhotoRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Take a photo with camera for Visual Lens"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleAnalyzePhoto(file);
            e.target.value = '';
          }}
        />
        <input
          ref={libraryPhotoRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Choose a photo from library for Visual Lens"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleAnalyzePhoto(file);
            e.target.value = '';
          }}
        />

        {isAnalyzingPhoto && (
          <div style={{ marginTop: 16 }}>
            <SkeletonCard
              compact
              title="Analyzing photo inside MumScan..."
              subtitle={lensStage || 'Loading visual & text models...'}
              rows={4}
            />
          </div>
        )}

        {!isAnalyzingPhoto && lensResult && (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <img
              src={lensResult.previewUrl}
              alt="Analyzed item"
              className="lens-preview-img"
              loading="lazy"
              decoding="async"
            />

            {lensResult.barcode && (
              <div className="safety-banner is-safe" style={{ margin: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <span>
                    <strong>Code Found:</strong> <code>{lensResult.barcode.rawValue}</code>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ minHeight: 42 }}
                    onClick={() =>
                      onSelectBarcode(
                        lensResult.barcode!.rawValue,
                        lensResult.barcode!.format,
                        'image',
                      )
                    }
                  >
                    Open Full Code &amp; Safety Card
                  </button>
                </div>
              </div>
            )}

            {lensResult.predictions.length > 0 && (
              <div className="product-card" style={{ margin: 0 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>
                  Visual Object Matches (On-Device):
                </strong>
                <div className="chip-row" style={{ marginBottom: 0 }}>
                  {lensResult.predictions.map((pred) => (
                    <span key={pred.label} className="pill pill-accent">
                      {pred.label} · {pred.confidence}%
                    </span>
                  ))}
                </div>
              </div>
            )}

            {lensResult.wikiOverview && (
              <div className="product-card" style={{ margin: 0 }}>
                <div className="product-card-body">
                  {lensResult.wikiOverview.thumbnailUrl && (
                    <img
                      src={lensResult.wikiOverview.thumbnailUrl}
                      alt={lensResult.wikiOverview.title}
                      className="product-thumb"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <div>
                    <strong>{lensResult.wikiOverview.title}</strong>
                    <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                      {lensResult.wikiOverview.extract}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {lensResult.ocrText && (
              <div className="product-card" style={{ margin: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <strong>
                    Printed Label Text (
                    {lensResult.detectedLanguage === 'unknown'
                      ? 'Auto'
                      : getLanguageDisplayName(lensResult.detectedLanguage)}
                    ):
                  </strong>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 40, padding: '6px 12px' }}
                    disabled={isTranslatingLens}
                    onClick={() => void handleTranslateLensOcr()}
                  >
                    <Languages size={16} />
                    {isTranslatingLens
                      ? 'Translating...'
                      : `Translate to ${getLanguageDisplayName(appLanguage)}`}
                  </button>
                </div>
                <div className="mono-box" style={{ margin: 0, background: 'var(--bg-panel)' }}>
                  {lensResult.ocrText}
                </div>
                {lensTranslated && (
                  <div className="mono-box" style={{ marginTop: 8, background: 'var(--accent-primary-soft)' }}>
                    <strong>Translated:</strong> {lensTranslated}
                  </div>
                )}
              </div>
            )}

            {lensResult.directIngredients.length > 0 && (
              <div className="product-card" style={{ margin: 0 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>
                  Ingredients Read from Photo &amp; Their Functions (
                  {lensResult.directIngredients.length}):
                </strong>
                <div className="detail-grid" style={{ margin: 0 }}>
                  {lensResult.directIngredients.map((item) => (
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

            {lensResult.catalogMatches.length > 0 && (
              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>
                  Matching Worldwide Products Found:
                </strong>
                <div className="detail-grid" style={{ margin: 0 }}>
                  {lensResult.catalogMatches.slice(0, 4).map((item) => (
                    <article key={`${item.code}-${item.name ?? ''}`} className="history-item">
                      <div className="product-card-body">
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.name || 'Product'}
                            className="product-thumb"
                            loading="lazy"
                            decoding="async"
                          />
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <span className="pill pill-accent">{item.classification}</span>
                          <h3 style={{ margin: '6px 0 2px' }}>{item.name || 'Unnamed Product'}</h3>
                          {item.brand && (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                              {item.brand}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 42 }}
                        onClick={() => onSelectBarcode(item.code, 'EAN_13', 'sample')}
                      >
                        View Full Ingredients &amp; Functions
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Worldwide Product Catalog Search */}
      <section className="panel-card">
        <div className="chip-row">
          <span className="pill pill-accent">
            <Globe size={15} />
            Worldwide Catalog (Zero Region Lock)
          </span>
          <span className="pill">Food · Drinks · Alcohol · Perfumes · Soaps</span>
        </div>
        <h2 className="section-heading">Search any product by name or barcode</h2>
        <p className="section-lead">
          Type any item name worldwide to inspect its ingredients, selling points, and what each
          ingredient does—all inside MumScan.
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
            style={{ flex: '1 1 240px' }}
            placeholder="e.g. Dove Soap, Chanel Perfume, Olive Oil, Nutella..."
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

        {isSearching && (
          <div style={{ marginTop: 16 }}>
            <SkeletonCard compact title="Searching worldwide catalogs..." rows={3} />
          </div>
        )}

        {hasSearched && !isSearching && (
          <div style={{ marginTop: 16 }}>
            {results.length === 0 ? (
              <div className="history-item">
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                  No catalog entry found for <strong>{query}</strong>. Try a shorter brand name or
                  use <strong>Take Photo with Camera</strong> above to read its label directly.
                </p>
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
                          loading="lazy"
                          decoding="async"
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
                            onNotify('Copied ingredients into the In-App Translator below.');
                          }}
                        >
                          <Languages size={17} />
                          Translate Ingredients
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

      {/* 100% In-App Translator */}
      <section className="panel-card">
        <div className="chip-row" style={{ marginBottom: 8 }}>
          <span className="pill pill-accent">Auto-Detects Language (In-App)</span>
          {detectedLive !== 'unknown' && (
            <span className="pill">Detected: {getLanguageDisplayName(detectedLive)}</span>
          )}
        </div>
        <h2 className="section-heading">Label &amp; Ingredient Translator</h2>
        <p className="section-lead">
          7 core languages built in (English, Spanish, Japanese, Chinese, French, Portuguese,
          Arabic) plus extra languages downloadable on demand—all without leaving MumScan.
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
        </div>
        {isTranslating && (
          <div style={{ marginTop: 14 }}>
            <SkeletonCard compact title="Translating inside MumScan..." rows={2} />
          </div>
        )}
        {!isTranslating && translatedOutput && (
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
  );
}
