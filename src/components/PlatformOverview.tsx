import { CheckCircle2, Copy, Globe, Laptop, Smartphone } from 'lucide-react';
import { copyText, detectRuntimeTarget, getRuntimeLabel } from '../platform/bridge';

interface PlatformOverviewProps {
  onNotify: (message: string) => void;
}

const COMMANDS = [
  {
    label: 'Run Web & iPhone Safari Preview',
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
    label: 'Create iPhone 13+ Native Project (after installing Xcode)',
    cmd: 'npm run ios:init && npm run ios:open',
  },
];

export function PlatformOverview({ onNotify }: PlatformOverviewProps) {
  const runtime = detectRuntimeTarget();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section className="panel-card">
        <div className="chip-row">
          <span className="pill pill-accent">Running Now: {getRuntimeLabel(runtime)}</span>
        </div>
        <h2 className="section-heading">Works across Web, MacBook, and iPhone 13+</h2>
        <p className="section-lead">
          One clean codebase powers your desktop, browser, and iPhone—with zero ads and no
          hidden tracking.
        </p>

        <div className="two-col-grid" style={{ marginTop: 18 }}>
          <div className="history-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Smartphone size={22} color="var(--accent-primary)" />
              <h3 style={{ margin: 0 }}>Putting It on Mom&apos;s iPhone 13+</h3>
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>Easiest way (no cables):</strong> Host the built <code>dist/</code> folder on
              any free HTTPS site (such as Vercel, Netlify, or Cloudflare Pages), open that link
              in <strong>Safari</strong> on her iPhone, tap <strong>Share</strong> &rarr;{' '}
              <strong>Add to Home Screen</strong>. It installs like a regular app with full
              rear-camera scanning!
            </p>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>App-style USB install (Capacitor):</strong> Install <strong>Xcode</strong> on
              your Mac, plug her iPhone in, and run <code>npm run ios:init</code> &rarr;{' '}
              <code>npm run ios:open</code> (templates in <code>platform/ios/</code> already
              target iOS 16.0+ for iPhone 13 and newer).
            </p>
          </div>

          <div className="history-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Laptop size={22} color="var(--accent-primary)" />
              <h3 style={{ margin: 0 }}>MacBook &amp; Web Desktop</h3>
            </div>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              <strong>Mac Desktop (Electron):</strong> Supports MacBook webcam, drag-and-drop
              screenshots, and instant <code>Cmd+Shift+V</code> clipboard scanning. Ready for both
              Apple Silicon and Intel Macs.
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
            'Auto-focus QR, Data Matrix, Aztec, PDF417, EAN-13/8, UPC-A/E & Code 128 capture',
            'Pre-navigation Link Safety Check (detects IP links, @ tricks, punycode, HTTP & shorteners)',
            'Smart cards for Websites, Wi-Fi (show/copy password), Contacts, Maps, Email, Phone & Products',
            'Scan Multiple Items (Batch Mode) + Drag & Drop / Photo Library / Clipboard Paste',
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
