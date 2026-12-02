import { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Languages,
  Loader2,
  Search,
} from 'lucide-react';
import { analyzePhotoInApp, type InAppLensResult } from '../core/inAppLens';
import {
  buildCosmeticProfileCells,
  cacheResolvedProduct,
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
import { getLabels } from '../core/uiLabels';
import { SkeletonCard } from './SkeletonCard';

interface CatalogViewProps {
  appLanguage: AppLanguage;
  onSelectBarcode: (barcode: string, format: ScanFormat, source: ScanSource) => void;
  onNotify: (message: string) => void;
}

const SAMPLE_SEARCHES = [
  'Nivea Creme',
  'Nivea Roll-On',
  'CeraVe Moisturizing Cream',
  'Chanel No 5',
  'Laundry Detergent',
  'Nutella',
];

export function CatalogView({
  appLanguage,
  onSelectBarcode,
  onNotify,
}: CatalogViewProps) {
  const labels = getLabels(appLanguage);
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
    setLensStage('Reading photo...');
    try {
      const outcome = await analyzePhotoInApp(file, (step) => setLensStage(step), appLanguage);
      setLensResult(outcome);
      if (outcome.ocrText) {
        setTranslateInput(outcome.ocrText);
      }
      if (outcome.suggestedQuery) {
        setQuery(outcome.suggestedQuery);
      }
      if (outcome.catalogMatches.length > 0) {
        setResults(outcome.catalogMatches);
        setHasSearched(true);
      }
      onNotify(
        outcome.catalogMatches.length > 0
          ? `Found ${outcome.catalogMatches.length} online match${outcome.catalogMatches.length === 1 ? '' : 'es'} for this item.`
          : 'Finished inspecting your photo and checked online.',
      );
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
      onNotify('Could not translate right now. Please check your internet connection.');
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
        onNotify('No exact match found. Try a shorter brand or take a photo of the label above.');
      }
    } catch {
      onNotify('Could not reach global product catalogs right now.');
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
      onNotify(res.fromCache ? 'Loaded translation from offline cache.' : 'Translated.');
    } catch {
      onNotify('Translation service was busy. Please try again in a moment.');
    } finally {
      setIsTranslating(false);
    }
  };

  const detectedLive = translateInput.trim() ? detectTextLanguage(translateInput) : 'unknown';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Photo Reader */}
      <section className="panel-card">
        <h2 className="section-heading">{labels.photoHeading}</h2>
        <p className="section-lead">
          Take or pick a photo of any bottle, tin, soap, perfume, or medicine box. MumScan reads
          the printed label, explains what each ingredient does, and translates foreign text.
        </p>

        <div className="btn-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isAnalyzingPhoto}
            onClick={() => cameraPhotoRef.current?.click()}
          >
            <Camera size={18} />
            {labels.takePhoto}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isAnalyzingPhoto}
            onClick={() => libraryPhotoRef.current?.click()}
          >
            <ImagePlus size={18} />
            {labels.pickFromPhotos}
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
              title="Inspecting your photo..."
              subtitle={lensStage || 'Reading label and checking product catalogs'}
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
                    <strong>Barcode Found:</strong> <code>{lensResult.barcode.rawValue}</code>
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
                    Open Full Product Details
                  </button>
                </div>
              </div>
            )}

            {lensResult.predictions.length > 0 && (
              <div className="product-card" style={{ margin: 0 }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>Visual Recognition:</strong>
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
                  Ingredients Read from Label ({lensResult.directIngredients.length}):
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

            {lensResult.suggestedQuery && lensResult.catalogMatches.length === 0 && (
              <div className="product-card" style={{ margin: 0 }}>
                <strong style={{ display: 'block', marginBottom: 6 }}>
                  Online Search for &ldquo;{lensResult.suggestedQuery}&rdquo;
                </strong>
                <p style={{ margin: '0 0 10px', fontSize: '0.92rem', color: 'var(--text-muted)' }}>
                  No exact barcode entry was found in open product registries. Search the live web
                  for this item:
                </p>
                <div className="btn-row">
                  <a
                    className="btn btn-primary"
                    href={`https://www.google.com/search?q=${encodeURIComponent(lensResult.suggestedQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Search Google
                  </a>
                  <a
                    className="btn btn-secondary"
                    href={`https://www.amazon.com/s?k=${encodeURIComponent(lensResult.suggestedQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Search Amazon
                  </a>
                </div>
              </div>
            )}

            {lensResult.catalogMatches.length > 0 && (
              <div>
                <strong style={{ display: 'block', marginBottom: 8 }}>
                  Matching Products Found:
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
                          {item.fragranceNotes && item.fragranceNotes.length > 0 && (
                            <div className="chip-row" style={{ marginTop: 6 }}>
                              {item.fragranceNotes.map((note) => (
                                <span key={note} className="pill pill-accent">
                                  {note}
                                </span>
                              ))}
                            </div>
                          )}
                          {(() => {
                            const profileCells = buildCosmeticProfileCells(item);
                            if (profileCells.length === 0) return null;
                            return (
                              <div className="nutrition-grid" style={{ marginTop: 10 }}>
                                {profileCells.slice(0, 4).map((cell) => (
                                  <div
                                    key={cell.label}
                                    className={`nutrition-cell ${cell.level ? `level-${cell.level}` : ''}`}
                                  >
                                    <span className="nutrition-label">{cell.label}</span>
                                    <strong className="nutrition-val">{cell.value}</strong>
                                    {cell.tag && (
                                      <span className={`level-tag level-tag-${cell.level ?? 'low'}`}>
                                        {cell.tag}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                          {item.ingredientBreakdown.length > 0 && (
                            <p style={{ margin: '6px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                              {item.ingredientBreakdown
                                .slice(0, 4)
                                .map((ing) => `${ing.name} (${ing.role})`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 42 }}
                        onClick={() => {
                          cacheResolvedProduct(item);
                          onSelectBarcode(item.code, 'EAN_13', 'sample');
                        }}
                      >
                        Open Product Details
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Product Search */}
      <section className="panel-card">
        <h2 className="section-heading">{labels.searchHeading}</h2>
        <p className="section-lead">
          Type any item name or barcode number to look up nutrition facts, ingredients, and prices.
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
            placeholder="Try Mentholated Dusting Powder, Dove Soap, Olive Oil, or a barcode..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={isSearching}>
            {isSearching ? <Loader2 size={18} className="spin-icon" /> : <Search size={18} />}
            {isSearching ? 'Searching...' : labels.searchButton}
          </button>
        </form>

        <div className="btn-row" style={{ marginTop: 10 }}>
          {SAMPLE_SEARCHES.map((sample) => (
            <button
              key={sample}
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => void handleCatalogSearch(sample)}
            >
              {sample}
            </button>
          ))}
        </div>

        {isSearching && (
          <div style={{ marginTop: 16 }}>
            <SkeletonCard compact title="Searching global product registries..." rows={3} />
          </div>
        )}

        {hasSearched && !isSearching && (
          <div style={{ marginTop: 16 }}>
            {results.length === 0 ? (
              <div className="history-item">
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                  No match found for <strong>{query}</strong>. Try a shorter brand name or tap{' '}
                  <strong>Take Photo</strong> above to read its packaging directly.
                </p>
              </div>
            ) : (
              <div className="detail-grid">
                {results.map((item) => {
                  const hasNumericBarcode = /^\d{8,14}$/.test(item.code);
                  return (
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
                            {item.priceRange && <span className="pill">{item.priceRange}</span>}
                            {item.quantity && <span className="pill">{item.quantity}</span>}
                          </div>
                          <h3 style={{ margin: '0 0 4px' }}>{item.name || 'Unnamed Product'}</h3>
                          {(item.brand || hasNumericBarcode) && (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                              {[item.brand, hasNumericBarcode ? `Barcode: ${item.code}` : null]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {item.description && !item.ingredientBreakdown.length && (
                            <p style={{ margin: '8px 0 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                              {item.description.slice(0, 180)}
                              {item.description.length > 180 ? '...' : ''}
                            </p>
                          )}
                          {item.fragranceNotes && item.fragranceNotes.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                              <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: 4 }}>
                                Fragrance Notes:
                              </strong>
                              <div className="chip-row">
                                {item.fragranceNotes.map((note) => (
                                  <span key={note} className="pill pill-accent">
                                    {note}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {(() => {
                            const profileCells = buildCosmeticProfileCells(item);
                            if (profileCells.length === 0) return null;
                            return (
                              <div className="nutrition-grid" style={{ marginTop: 10 }}>
                                {profileCells.slice(0, 4).map((cell) => (
                                  <div
                                    key={cell.label}
                                    className={`nutrition-cell ${cell.level ? `level-${cell.level}` : ''}`}
                                  >
                                    <span className="nutrition-label">{cell.label}</span>
                                    <strong className="nutrition-val">{cell.value}</strong>
                                    {cell.tag && (
                                      <span className={`level-tag level-tag-${cell.level ?? 'low'}`}>
                                        {cell.tag}
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                          {item.ingredientBreakdown.length > 0 && (
                            <div style={{ marginTop: 8 }}>
                              <strong style={{ fontSize: '0.88rem', display: 'block', marginBottom: 4 }}>
                                Ingredients &amp; Essential Functions ({item.ingredientBreakdown.length}):
                              </strong>
                              <div className="detail-grid" style={{ margin: 0 }}>
                                {item.ingredientBreakdown.slice(0, 6).map((ing) => (
                                  <div
                                    key={`${ing.name}-${ing.percentage ?? ''}`}
                                    className="detail-row"
                                    style={{
                                      background: 'var(--bg-panel)',
                                      border: '1px solid var(--border-hairline)',
                                      padding: '6px 10px',
                                    }}
                                  >
                                    <strong>{ing.name}</strong>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                                      {ing.role}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ minHeight: 42 }}
                          onClick={() => {
                            cacheResolvedProduct(item);
                            onSelectBarcode(item.code, 'EAN_13', 'sample');
                          }}
                        >
                          View Full Facts &amp; Breakdown
                        </button>
                        {item.ingredientsRaw && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ minHeight: 42 }}
                            onClick={() => {
                              setTranslateInput(item.ingredientsRaw || '');
                              onNotify('Copied ingredients into the Translator below.');
                            }}
                          >
                            <Languages size={17} />
                            Translate Ingredients
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Label & Ingredient Translator */}
      <section className="panel-card">
        <div className="chip-row" style={{ marginBottom: 8 }}>
          {detectedLive !== 'unknown' && (
            <span className="pill pill-accent">
              Detected: {getLanguageDisplayName(detectedLive)}
            </span>
          )}
        </div>
        <h2 className="section-heading">{labels.translatorHeading}</h2>
        <p className="section-lead">
          Automatically identifies 7 core languages (English, Spanish, Japanese, Chinese, French,
          Portuguese, Arabic) plus additional languages when connected.
        </p>
        <div className="field-group" style={{ marginTop: 14 }}>
          <label htmlFor="translate-source" className="field-label">
            Text or Ingredients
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
            <optgroup label="Additional Online Languages">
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
            {isTranslating ? 'Translating...' : labels.translateBtn}
          </button>
        </div>
        {isTranslating && (
          <div style={{ marginTop: 14 }}>
            <SkeletonCard compact title="Translating..." rows={2} />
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
