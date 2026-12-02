import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Smartphone, Trash2 } from 'lucide-react';
import { clearOfflineCaches, getStorageStatus } from '../core/idbCache';
import { getLabels } from '../core/uiLabels';
import type { AppLanguage } from '../types/scan';
import { PreferencesCard } from './PreferencesCard';

interface PlatformOverviewProps {
  appLanguage: AppLanguage;
  onNotify: (message: string) => void;
}

export function PlatformOverview({ appLanguage, onNotify }: PlatformOverviewProps) {
  const labels = getLabels(appLanguage);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  const refreshStatus = useCallback(async () => {
    const status = await getStorageStatus();
    setSavedCount(status.cachedProductsCount);
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleClearCache = async () => {
    setIsClearing(true);
    try {
      await clearOfflineCaches();
      await refreshStatus();
      onNotify('Cleared saved product cache. Your scan history is still saved.');
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PreferencesCard appLanguage={appLanguage} onNotify={onNotify} />

      <section className="panel-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Smartphone size={22} color="var(--accent-primary)" />
          <h2 className="section-heading">{labels.helpPhoneHeading}</h2>
        </div>
        <p className="section-lead">
          Add MumScan to your Home Screen so it opens like a regular app with one tap.
        </p>

        <div className="detail-grid" style={{ marginTop: 16 }}>
          <div
            className="detail-row"
            style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
          >
            <strong>On iPhone (Safari)</strong>
            <span style={{ color: 'var(--text-muted)' }}>
              Tap the <strong>Share</strong> icon at the bottom of your screen, then choose{' '}
              <strong>Add to Home Screen</strong>.
            </span>
          </div>

          <div
            className="detail-row"
            style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
          >
            <strong>On Android</strong>
            <span style={{ color: 'var(--text-muted)' }}>
              Tap the menu button in Chrome, Brave, or Samsung Internet, then choose{' '}
              <strong>Add to Home screen</strong> or <strong>Install app</strong>.
            </span>
          </div>

          <div
            className="detail-row"
            style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
          >
            <strong>Works in Any Browser</strong>
            <span style={{ color: 'var(--text-muted)' }}>
              You can use MumScan anytime in Safari, Chrome, Brave, Edge, Firefox, or any other
              browser without downloading anything extra.
            </span>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <HardDrive size={22} color="var(--accent-primary)" />
          <h2 className="section-heading">{labels.helpMemoryHeading}</h2>
        </div>
        <p className="section-lead">
          MumScan remembers scanned products in your browser&apos;s built-in memory so repeat
          scans open fast, even when your signal is weak.
        </p>

        <div className="detail-grid" style={{ marginTop: 16 }}>
          <div className="detail-row">
            <span className="detail-label">Products Remembered on This Device</span>
            <strong>{savedCount === null ? '...' : `${savedCount} items`}</strong>
          </div>
        </div>

        <div className="btn-row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={isClearing}
            onClick={() => void handleClearCache()}
          >
            <Trash2 size={17} />
            {isClearing ? 'Clearing...' : 'Clear Saved Product Cache'}
          </button>
        </div>
      </section>
    </div>
  );
}
