import { CheckCircle2, Copy, ExternalLink, Globe, Laptop, PackageCheck, Smartphone } from 'lucide-react';
import { copyText, detectRuntimeTarget, getRuntimeLabel, openExternalSafe } from '../platform/bridge';

interface PlatformOverviewProps {
  onNotify: (message: string) => void;
}

const COMMANDS = [
  {
    label: 'Run Web & Wi-Fi Safari Preview',
    cmd: 'npm run dev',
  },
  {
    label: 'Launch Mac Desktop App (with npm run dev running)',
    cmd: 'npm run desktop:dev',
  },
  {
    label: 'Build Mac .DMG Installer',
    cmd: 'npm run desktop:build',
  },
  {
    label: 'Create Android Project (requires Android Studio)',
    cmd: 'npm run android:init && npm run android:open',
  },
  {
    label: 'Create iPhone 14 Pro Max / iOS 16+ Project (requires Xcode)',
    cmd: 'npm run ios:init && npm run ios:open',
  },
];

export function PlatformOverview({ onNotify }: PlatformOverviewProps) {
  const runtime = detectRuntimeTarget();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="panel-card">
        <div className="chip-row">
          <span className="pill pill-accent">Running Now: {getRuntimeLabel(runtime)}</span>
        </div>
        <h2 className="section-heading">Works across iPhone, Android, MacBook &amp; Web</h2>
        <p className="section-lead">
          One clean codebase powers your phone, desktop, and web app—with zero ads, in-app Visual
          Lens, and wireless updates.
        </p>

        <div className="two-col-grid" style={{ marginTop: 16 }}>
          <div className="history-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Smartphone size={22} color="var(--accent-primary)" />
              <h3 style={{ margin: 0 }}>iPhone 14 Pro Max &amp; iOS</h3>
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>Fastest &amp; Wireless Updates:</strong> Open{' '}
              <code>https://mumscan.vercel.app</code> in <strong>Safari</strong>, tap{' '}
              <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>. It installs with
              the Greek <strong>M</strong> icon, full rear-camera scanning, and automatic wireless
              updates.
            </p>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>Native Xcode Build:</strong> Ready in <code>platform/ios/</code> targeting iOS
              16.0+. Run <code>npm run ios:init && npm run ios:open</code> once Xcode is installed.
            </p>
          </div>

          <div className="history-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <PackageCheck size={22} color="var(--accent-primary)" />
              <h3 style={{ margin: 0 }}>Android APK (Cloud Built)</h3>
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              Because Android Studio is not installed on this Mac, every push to GitHub
              automatically builds a downloadable <code>app-debug.apk</code> (
              <code>MumScan-android-apk</code>) in the cloud via GitHub Actions!
            </p>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 42 }}
                onClick={() =>
                  void openExternalSafe(
                    'https://github.com/arthuronwubiko-cloud/mumscan/actions/workflows/android-apk.yml',
                  )
                }
              >
                <ExternalLink size={17} />
                Download Android APK Builds
              </button>
            </div>
          </div>

          <div className="history-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Laptop size={22} color="var(--accent-primary)" />
              <h3 style={{ margin: 0 }}>MacBook &amp; Web Desktop</h3>
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>Mac Desktop (Electron):</strong> Supports MacBook camera, drag-and-drop
              screenshots, and instant <code>Cmd+Shift+V</code> clipboard scanning on Apple Silicon
              and Intel Macs.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--status-safe)' }}>
              <Globe size={18} />
              <strong>PWA Manifest &amp; Safe-Area Insets Ready</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <h2 className="section-heading">Top-50 Store Features Included</h2>
        <div className="detail-grid" style={{ marginTop: 14 }}>
          {[
            '100% In-App Visual Lens (lazy-loaded MobileNet + Tesseract.js OCR + Wikipedia overview + ingredient functions)',
            'Auto-focus QR, Data Matrix, Aztec, PDF417, EAN-13/8, UPC-A/E & Code 128 capture',
            'Pre-navigation Link Safety Check (detects IP links, @ tricks, punycode, HTTP & shorteners)',
            'Cache-first Worldwide Product Lookup (Food, Drinks, Alcohol, Perfumes, Soaps) + In-App Auto-Translator',
            'Clean QR Generator + Offline Searchable History + Spreadsheet-Safe CSV / JSON / TXT Export',
          ].map((item) => (
            <div key={item} className="detail-row" style={{ justifyContent: 'flex-start', gap: 10 }}>
              <CheckCircle2 size={18} color="var(--status-safe)" style={{ flexShrink: 0 }} />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-card">
        <h2 className="section-heading">Quick Terminal Commands</h2>
        <div className="detail-grid" style={{ marginTop: 14 }}>
          {COMMANDS.map((entry) => (
            <div key={entry.cmd} className="detail-row">
              <div>
                <div className="detail-label">{entry.label}</div>
                <div className="detail-value">{entry.cmd}</div>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: 42, padding: '6px 12px' }}
                onClick={async () => {
                  const ok = await copyText(entry.cmd);
                  onNotify(ok ? `Copied: ${entry.cmd}` : 'Copy failed');
                }}
              >
                <Copy size={16} />
                Copy
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
