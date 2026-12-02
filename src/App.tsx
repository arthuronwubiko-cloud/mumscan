import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Globe2, History, Laptop, QrCode, ScanLine, Search, Type, Volume2, VolumeX } from 'lucide-react';
import { CORE_LANGUAGES, getStrings } from './core/i18n';
import { parseScanPayload } from './core/parser';
import { decodeImageSource } from './core/scannerEngine';
import {
  isOnboardingDone,
  isQuietMode,
  loadAppLanguage,
  loadFontPreset,
  loadHistoryRetention,
  loadScanHistory,
  loadScanHistoryAsync,
  loadTextSizePreference,
  markOnboardingDone,
  pruneHistoryByRetention,
  saveAppLanguage,
  saveFontPreset,
  saveHistoryRetention,
  saveScanHistory,
  saveTextSizePreference,
  setQuietMode,
  type HistoryRetentionDays,
} from './core/storage';
import { detectRuntimeTarget, triggerHaptic } from './platform/bridge';
import { playScanChime } from './core/sound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { ScannerView } from './components/ScannerView';
import { SkeletonCard } from './components/SkeletonCard';
import type {
  AppLanguage,
  AppTab,
  FontPreset,
  GeneratorKind,
  ScanFormat,
  ScanRecord,
  ScanSource,
  TextSizePreference,
} from './types/scan';
import type { GeneratorPrefill } from './components/GeneratorView';

const CatalogView = lazy(() =>
  import('./components/CatalogView').then((m) => ({ default: m.CatalogView })),
);
const GeneratorView = lazy(() =>
  import('./components/GeneratorView').then((m) => ({ default: m.GeneratorView })),
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView })),
);
const PlatformOverview = lazy(() =>
  import('./components/PlatformOverview').then((m) => ({ default: m.PlatformOverview })),
);

const FONT_OPTIONS: Array<{ id: FontPreset; label: string }> = [
  { id: 'editorial', label: 'Whiskey Cream (Default)' },
  { id: 'segoe', label: 'Segoe UI' },
  { id: 'calibri', label: 'Calibri' },
  { id: 'cambria', label: 'Cambria' },
  { id: 'georgia', label: 'Georgia' },
  { id: 'verdana', label: 'Verdana' },
  { id: 'trebuchet', label: 'Trebuchet MS' },
  { id: 'tahoma', label: 'Tahoma' },
  { id: 'arial', label: 'Arial' },
  { id: 'times', label: 'Times New Roman' },
  { id: 'consolas', label: 'Consolas' },
];

function createScanId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('scan');
  const [history, setHistory] = useState<ScanRecord[]>(() => loadScanHistory());
  const [activeRecord, setActiveRecord] = useState<ScanRecord | null>(() => loadScanHistory()[0] ?? null);
  const [textSize, setTextSize] = useState<TextSizePreference>(() => loadTextSizePreference());
  const [fontPreset, setFontPreset] = useState<FontPreset>(() => loadFontPreset());
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() => loadAppLanguage());
  const [quietMode, setQuietModeState] = useState<boolean>(() => isQuietMode());
  const [retention, setRetention] = useState<HistoryRetentionDays>(() => loadHistoryRetention());
  const [generatorPrefill, setGeneratorPrefill] = useState<GeneratorPrefill | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !isOnboardingDone());
  const [toast, setToast] = useState<string | null>(null);

  const runtimeTarget = detectRuntimeTarget();
  const isMacElectron = runtimeTarget === 'macos-desktop';
  const strings = getStrings(appLanguage);

  useEffect(() => {
    let cancelled = false;
    void loadScanHistoryAsync().then((loaded) => {
      if (cancelled || loaded.length === 0) return;
      setHistory((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev, ...loaded.filter((item) => !seen.has(item.id))];
        return merged.slice(0, 5000);
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
    saveTextSizePreference(textSize);
  }, [textSize]);

  useEffect(() => {
    document.documentElement.dataset.fontPreset = fontPreset;
    saveFontPreset(fontPreset);
  }, [fontPreset]);

  useEffect(() => {
    const langMeta = CORE_LANGUAGES.find((l) => l.code === appLanguage);
    document.documentElement.lang = appLanguage;
    document.documentElement.dir = langMeta?.dir ?? 'ltr';
    saveAppLanguage(appLanguage);
  }, [appLanguage]);

  useEffect(() => {
    saveScanHistory(history);
  }, [history]);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleScanCaptured = useCallback(
    (rawValue: string, format: ScanFormat, source: ScanSource, batchId?: string) => {
      const parsed = parseScanPayload(rawValue, format);
      const record: ScanRecord = {
        id: createScanId(),
        rawValue,
        format,
        parsed,
        scannedAt: new Date().toISOString(),
        favorite: false,
        batchId,
        source,
      };
      triggerHaptic(35);
      if (source !== 'sample') playScanChime();
      setActiveRecord(record);
      setHistory((prev) => [record, ...prev].slice(0, 5000));
    },
    [],
  );

  // Global Cmd+V / Ctrl+V image paste anywhere in the app
  useEffect(() => {
    const handlePaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          try {
            const decoded = await decodeImageSource(blob);
            handleScanCaptured(decoded.rawValue, decoded.format, 'clipboard');
            setActiveTab('scan');
            notify('Scanned the code from your pasted image.');
          } catch (err) {
            notify(err instanceof Error ? err.message : 'No code found in pasted image.');
          }
          break;
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleScanCaptured, notify]);

  // Electron macOS Cmd+Shift+V menu shortcut hook
  useEffect(() => {
    if (!window.mumDesktop?.onClipboardScanShortcut) return;
    return window.mumDesktop.onClipboardScanShortcut(async () => {
      const dataUrl = await window.mumDesktop?.readClipboardImage();
      if (!dataUrl) {
        notify('Copy a screenshot or QR image first, then press Cmd+Shift+V.');
        return;
      }
      try {
        const decoded = await decodeImageSource(dataUrl);
        handleScanCaptured(decoded.rawValue, decoded.format, 'clipboard');
        setActiveTab('scan');
        notify('Scanned image from your Mac clipboard.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'No QR or barcode found in clipboard image.');
      }
    });
  }, [handleScanCaptured, notify]);

  const handleToggleFavorite = (id: string) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, favorite: !item.favorite } : item)),
    );
    setActiveRecord((prev) => (prev && prev.id === id ? { ...prev, favorite: !prev.favorite } : prev));
  };

  const handleDeleteRecord = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    setActiveRecord((prev) => (prev && prev.id === id ? null : prev));
  };

  const handleUpdateNote = (id: string, note: string) => {
    setHistory((prev) => prev.map((item) => (item.id === id ? { ...item, note } : item)));
    setActiveRecord((prev) => (prev && prev.id === id ? { ...prev, note } : prev));
  };

  const handleToggleQuietMode = () => {
    setQuietModeState((prev) => {
      const next = !prev;
      setQuietMode(next);
      notify(next ? 'Quiet mode on — sound & haptics muted.' : 'Sound & haptics enabled.');
      return next;
    });
  };

  const handleChangeRetention = (days: HistoryRetentionDays) => {
    setRetention(days);
    saveHistoryRetention(days);
    setHistory((prev) => pruneHistoryByRetention(prev, days));
    notify(
      days === 'forever'
        ? 'History retention set to keep forever.'
        : `Auto-pruned non-favorite scans older than ${days} days.`,
    );
  };

  const handleMakeQr = useCallback((rawValue: string) => {
    let kind: GeneratorKind = 'text';
    if (/^https?:\/\//i.test(rawValue)) kind = 'url';
    else if (/^tel:/i.test(rawValue)) kind = 'phone';
    else if (/^mailto:/i.test(rawValue)) kind = 'email';
    setGeneratorPrefill({ kind, value: rawValue, nonce: Date.now() });
    setActiveTab('create');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const tabMap: Record<string, AppTab> = {
        '1': 'scan',
        '2': 'catalog',
        '3': 'create',
        '4': 'history',
      };
      const next = tabMap[e.key];
      if (next) {
        setActiveTab(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navItems: Array<{
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: typeof ScanLine;
    badge?: number;
  }> = [
    { id: 'scan', label: strings.tabs.scan, mobileLabel: 'Scan', icon: ScanLine },
    { id: 'catalog', label: strings.tabs.catalog, mobileLabel: 'Search', icon: Search },
    { id: 'create', label: strings.tabs.create, mobileLabel: 'Create', icon: QrCode },
    {
      id: 'history',
      label: strings.tabs.history,
      mobileLabel: 'Saved',
      icon: History,
      badge: history.length > 0 ? history.length : undefined,
    },
    { id: 'platforms', label: strings.tabs.platforms, mobileLabel: 'Help', icon: Laptop },
  ];

  return (
    <div className={`app-shell ${isMacElectron ? 'is-mac-electron' : ''}`}>
      <header className="top-header">
        <div className="brand-lockup">
          <div className="brand-icon" aria-hidden="true">
            <img src="./favicon.svg" alt="" width={28} height={28} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 className="brand-title">MumScan</h1>
            <p className="brand-subtitle">{strings.brandSubtitle}</p>
          </div>
        </div>

        <div className="header-controls">
          <button
            type="button"
            className="text-size-btn"
            onClick={() => setShowOnboarding(true)}
          >
            <Globe2 size={16} />
            <span className="desktop-only-label">{strings.guideLangBtn}</span>
            <span className="mobile-only-label">Guide</span>
          </button>
          <label htmlFor="font-preset-select" className="sr-only">
            Choose Font Style
          </label>
          <select
            id="font-preset-select"
            className="font-select header-font-select"
            value={fontPreset}
            onChange={(e) => setFontPreset(e.target.value as FontPreset)}
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`text-size-btn ${quietMode ? 'is-active' : ''}`}
            aria-pressed={quietMode}
            title={quietMode ? 'Quiet mode on (muted)' : 'Mute scan sound & haptics'}
            onClick={handleToggleQuietMode}
          >
            {quietMode ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span className="desktop-only-label">{quietMode ? 'Muted' : 'Quiet'}</span>
          </button>
          <button
            type="button"
            className={`text-size-btn ${textSize === 'large' ? 'is-active' : ''}`}
            aria-pressed={textSize === 'large'}
            onClick={() =>
              setTextSize((prev) => (prev === 'standard' ? 'large' : 'standard'))
            }
          >
            <Type size={16} />
            <span className="desktop-only-label">
              {textSize === 'large' ? 'Text: Large' : 'Larger Text'}
            </span>
            <span className="mobile-only-label">
              {textSize === 'large' ? 'A+' : 'A'}
            </span>
          </button>
        </div>
      </header>

      <div className="workspace-frame">
        <nav className="desktop-rail" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <span className="nav-item-label">
                  <Icon size={20} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>

        <main className="page-content">
          <ErrorBoundary key={activeTab}>
            {activeTab === 'scan' && (
              <ScannerView
                appLanguage={appLanguage}
                activeRecord={activeRecord}
                recentRecords={history}
                onSelectRecord={(rec) => setActiveRecord(rec)}
                onScanCaptured={handleScanCaptured}
                onToggleFavorite={handleToggleFavorite}
                onUpdateNote={handleUpdateNote}
                onMakeQr={handleMakeQr}
                onClearCurrent={() => setActiveRecord(null)}
                onOpenLens={() => setActiveTab('catalog')}
                onNotify={notify}
              />
            )}

            {activeTab !== 'scan' && (
              <Suspense fallback={<SkeletonCard title="Loading section..." rows={4} />}>
                {activeTab === 'catalog' && (
                  <CatalogView
                    appLanguage={appLanguage}
                    onSelectBarcode={(barcode, format, source) => {
                      handleScanCaptured(barcode, format, source);
                      setActiveTab('scan');
                    }}
                    onNotify={notify}
                  />
                )}

                {activeTab === 'create' && (
                  <GeneratorView
                    appLanguage={appLanguage}
                    prefill={generatorPrefill}
                    onSendToScanner={(payload) => {
                      handleScanCaptured(payload, 'QR_CODE', 'sample');
                      setActiveTab('scan');
                      notify('Loaded your QR code into the scanner.');
                    }}
                    onNotify={notify}
                  />
                )}

                {activeTab === 'history' && (
                  <HistoryView
                    appLanguage={appLanguage}
                    records={history}
                    retention={retention}
                    onChangeRetention={handleChangeRetention}
                    onImportRecords={(merged, added) => {
                      setHistory(merged);
                      notify(
                        added > 0
                          ? `Imported ${added} new scan${added === 1 ? '' : 's'} from backup.`
                          : 'All scans in that backup were already saved.',
                      );
                    }}
                    onMakeQr={handleMakeQr}
                    onInspect={(rec) => {
                      setActiveRecord(rec);
                      setActiveTab('scan');
                    }}
                    onToggleFavorite={handleToggleFavorite}
                    onDeleteRecord={handleDeleteRecord}
                    onUpdateNote={handleUpdateNote}
                    onClearAll={() => {
                      setHistory([]);
                      setActiveRecord(null);
                    }}
                    onNotify={notify}
                  />
                )}

                {activeTab === 'platforms' && (
                  <PlatformOverview appLanguage={appLanguage} onNotify={notify} />
                )}
              </Suspense>
            )}
          </ErrorBoundary>
        </main>
      </div>

      <nav className="mobile-tabbar" aria-label="Mobile Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={20} />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      <OnboardingModal
        open={showOnboarding}
        appLanguage={appLanguage}
        onSelectLanguage={(lang) => setAppLanguage(lang)}
        fontPreset={fontPreset}
        onChangeFontPreset={(preset) => setFontPreset(preset)}
        fontOptions={FONT_OPTIONS}
        onClose={() => {
          markOnboardingDone();
          setShowOnboarding(false);
        }}
      />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
