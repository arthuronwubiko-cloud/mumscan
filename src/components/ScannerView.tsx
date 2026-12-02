import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckSquare,
  ClipboardPaste,
  Copy,
  Flashlight,
  ImagePlus,
  Keyboard,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { validateBarcodeInput } from '../core/barcode';
import { buildBatchShoppingList, safeFileName } from '../core/exports';
import { copyText, downloadFile } from '../platform/bridge';
import { getStrings } from '../core/i18n';
import { getLabels } from '../core/uiLabels';
import {
  decodeImageSource,
  listVideoCameras,
  startLiveScanner,
  type CameraDeviceOption,
  type LiveScannerSession,
  type ZoomRange,
} from '../core/scannerEngine';
import type { AppLanguage, ScanFormat, ScanRecord, ScanSource } from '../types/scan';
import { ResultSheet } from './ResultSheet';

interface ScannerViewProps {
  appLanguage: AppLanguage;
  activeRecord: ScanRecord | null;
  recentRecords?: ScanRecord[];
  onSelectRecord?: (record: ScanRecord) => void;
  onScanCaptured: (rawValue: string, format: ScanFormat, source: ScanSource, batchId?: string) => void;
  onToggleFavorite: (id: string) => void;
  onUpdateNote?: (id: string, note: string) => void;
  onMakeQr?: (rawValue: string) => void;
  onClearCurrent: () => void;
  onOpenLens?: () => void;
  onNotify: (message: string) => void;
}

export function ScannerView({
  appLanguage,
  activeRecord,
  recentRecords = [],
  onSelectRecord,
  onScanCaptured,
  onToggleFavorite,
  onUpdateNote,
  onMakeQr,
  onClearCurrent,
  onOpenLens,
  onNotify,
}: ScannerViewProps) {
  const strings = getStrings(appLanguage);
  const labels = getLabels(appLanguage);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultAnchorRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<LiveScannerSession | null>(null);
  const cameraAttemptRef = useRef(0);

  const scrollToResult = useCallback(() => {
    window.setTimeout(() => {
      resultAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<CameraDeviceOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchCount, setBatchCount] = useState(0);
  const [batchId, setBatchId] = useState<string | undefined>(undefined);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [zoomValue, setZoomValue] = useState(1);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    sessionRef.current?.stop();
    sessionRef.current = null;
    setIsScanning(false);
    setTorchSupported(false);
    setTorchOn(false);
    setZoomRange(null);
  }, []);

  useEffect(() => {
    return () => {
      cameraAttemptRef.current += 1;
      sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      if (!videoRef.current) return;
      stopCamera();
      const attemptId = ++cameraAttemptRef.current;
      setCameraError(null);

      try {
        const targetId = overrideDeviceId ?? (selectedCameraId || undefined);
        const session = await startLiveScanner(videoRef.current, targetId, {
          cooldownMs: batchMode ? 1600 : 1200,
          onDecode: (decoded) => {
            onScanCaptured(decoded.rawValue, decoded.format, 'camera', batchMode ? batchId : undefined);
            if (batchMode) {
              setBatchCount((c) => c + 1);
            } else {
              stopCamera();
              scrollToResult();
            }
          },
          onError: (msg) => {
            setCameraError(msg);
            stopCamera();
          },
        });

        if (cameraAttemptRef.current !== attemptId) {
          session.stop();
          return;
        }

        sessionRef.current = session;
        setIsScanning(true);
        setTorchSupported(session.supportsTorch());
        const range = session.getZoomRange();
        setZoomRange(range);
        setZoomValue(range?.current ?? 1);

        const available = await listVideoCameras();
        if (cameraAttemptRef.current === attemptId) {
          setCameras(available);
        }
      } catch (err) {
        if (cameraAttemptRef.current !== attemptId) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Camera could not start. Check camera permission in browser settings.';
        setCameraError(msg);
        stopCamera();
      }
    },
    [batchId, batchMode, onScanCaptured, scrollToResult, selectedCameraId, stopCamera],
  );

  const handleToggleTorch = async () => {
    if (!sessionRef.current) return;
    const next = !torchOn;
    const ok = await sessionRef.current.setTorch(next);
    if (ok) {
      setTorchOn(next);
    } else {
      onNotify('Flashlight is not available on this camera.');
    }
  };

  const handleToggleBatchMode = () => {
    const next = !batchMode;
    setBatchMode(next);
    if (next) {
      setBatchCount(0);
      setBatchId(`batch-${Date.now()}`);
      onNotify('Batch scanning is on. Point at codes one after another.');
    } else {
      setBatchId(undefined);
    }
  };

  const handleImageFile = async (file: File) => {
    try {
      const decoded = await decodeImageSource(file);
      onScanCaptured(decoded.rawValue, decoded.format, 'image');
      scrollToResult();
      onNotify('Found a code in your photo.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not find a code in that photo.');
    }
  };

  const handlePasteButton = async () => {
    if (window.mumDesktop?.readClipboardImage) {
      const dataUrl = await window.mumDesktop.readClipboardImage();
      if (dataUrl) {
        try {
          const decoded = await decodeImageSource(dataUrl);
          onScanCaptured(decoded.rawValue, decoded.format, 'clipboard');
          onNotify('Scanned the image from your clipboard.');
          return;
        } catch (err) {
          onNotify(err instanceof Error ? err.message : 'No code found in clipboard image.');
          return;
        }
      }
      onNotify('Copy a screenshot or QR image first, then press Paste Image.');
      return;
    }

    if (navigator.clipboard?.read) {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((t) => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            const decoded = await decodeImageSource(blob);
            onScanCaptured(decoded.rawValue, decoded.format, 'clipboard');
            onNotify('Scanned the image from your clipboard.');
            return;
          }
        }
        onNotify('No image found in clipboard. You can also press Cmd+V anywhere.');
      } catch {
        onNotify('Press Cmd+V anywhere in the window or choose Scan from Photos.');
      }
    } else {
      onNotify('Use Scan from Photos on this browser to pick a saved image.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateBarcodeInput(manualCode);
    if (!res.valid) {
      setManualError(res.reason ?? 'Invalid barcode.');
      return;
    }
    setManualError(null);
    onScanCaptured(res.clean, res.format, 'manual', batchMode ? batchId : undefined);
    if (batchMode) setBatchCount((c) => c + 1);
    setManualCode('');
    scrollToResult();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (isScanning) stopCamera();
        else void startCamera();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        void handlePasteButton();
      } else if ((e.key === 'f' || e.key === 'F') && torchSupported) {
        e.preventDefault();
        void handleToggleTorch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="two-col-grid">
      <section className="panel-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 className="section-heading">{strings.scanHeading}</h2>
            <p className="section-lead">{strings.scanLead}</p>
          </div>
          {batchMode && (
            <span className="pill pill-accent">
              <Layers size={15} />
              Batch: {batchCount} scanned
            </span>
          )}
        </div>

        <div className="viewfinder-box">
          <video ref={videoRef} className="viewfinder-video" autoPlay playsInline muted />

          {!isScanning && (
            <div className="viewfinder-idle">
              <ShieldCheck size={42} color="#6EE7B7" />
              <h3 className="viewfinder-idle-title">Camera is ready</h3>
              <p className="viewfinder-idle-sub">
                Tap <strong>{strings.startCamera}</strong> below, or choose a photo from your
                library anytime.
              </p>
            </div>
          )}

          {isScanning && (
            <div className="reticle-overlay" aria-hidden="true">
              <div className="reticle-frame">
                <span className="reticle-corner tl" />
                <span className="reticle-corner tr" />
                <span className="reticle-corner bl" />
                <span className="reticle-corner br" />
                <span className="reticle-laser" />
              </div>
            </div>
          )}
        </div>

        <p style={{ margin: '8px 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          Center any barcode or QR code inside the frame.
        </p>

        {cameraError && (
          <div className="safety-banner is-caution" role="alert" style={{ marginBottom: 0 }}>
            <strong>Camera Note:</strong> {cameraError}
          </div>
        )}

        {isScanning && zoomRange && (
          <div className="zoom-row">
            <label htmlFor="zoom-slider" className="field-label">
              {labels.zoom}
            </label>
            <input
              id="zoom-slider"
              type="range"
              min={zoomRange.min}
              max={zoomRange.max}
              step={zoomRange.step}
              value={zoomValue}
              onChange={(e) => {
                const next = Number(e.target.value);
                setZoomValue(next);
                void sessionRef.current?.setZoom(next);
              }}
            />
            <span className="pill">{zoomValue.toFixed(1)}x</span>
          </div>
        )}

        <div className="btn-row" style={{ marginTop: 14 }}>
          {!isScanning ? (
            <button type="button" className="btn btn-primary" onClick={() => void startCamera()}>
              <Camera size={19} />
              {strings.startCamera}
            </button>
          ) : (
            <button type="button" className="btn btn-warm" onClick={stopCamera}>
              <CameraOff size={19} />
              {strings.pauseCamera}
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={19} />
            {strings.scanPhotos}
          </button>

          <button type="button" className="btn btn-outline" onClick={() => void handlePasteButton()}>
            <ClipboardPaste size={19} />
            {strings.pasteImage}
          </button>

          <button
            type="button"
            className={`btn ${batchMode ? 'btn-warm' : 'btn-outline'}`}
            onClick={handleToggleBatchMode}
          >
            <Layers size={18} />
            {batchMode ? strings.batchOn : strings.batchOff}
          </button>

          {torchSupported && (
            <button
              type="button"
              className={`btn ${torchOn ? 'btn-warm' : 'btn-outline'}`}
              onClick={() => void handleToggleTorch()}
            >
              <Flashlight size={18} />
              {torchOn ? 'Flashlight On' : 'Flashlight'}
            </button>
          )}
        </div>

        {batchMode && batchCount > 0 && (
          <div className="toggle-row" style={{ marginTop: 12 }}>
            <span>
              <strong>Batch session:</strong> {batchCount} item{batchCount === 1 ? '' : 's'} scanned
            </span>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-outline"
                style={{ minHeight: 38, padding: '6px 12px' }}
                onClick={async () => {
                  const batchItems = recentRecords.filter((r) => !batchId || r.batchId === batchId);
                  const md = buildBatchShoppingList(batchItems.length > 0 ? batchItems : recentRecords.slice(0, batchCount));
                  const ok = await copyText(md);
                  onNotify(ok ? 'Batch checklist copied!' : 'Could not copy batch checklist.');
                }}
              >
                <Copy size={16} />
                Copy Batch
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 38, padding: '6px 12px' }}
                onClick={() => {
                  const batchItems = recentRecords.filter((r) => !batchId || r.batchId === batchId);
                  const md = buildBatchShoppingList(batchItems.length > 0 ? batchItems : recentRecords.slice(0, batchCount));
                  downloadFile(safeFileName('mumscan-batch', 'md'), md, 'text/markdown;charset=utf-8');
                  onNotify('Exported batch shopping list.');
                }}
              >
                <CheckSquare size={16} />
                Export Batch
              </button>
            </div>
          </div>
        )}

        {cameras.length > 1 && (
          <div className="field-group" style={{ marginTop: 14, marginBottom: 0 }}>
            <label htmlFor="camera-select" className="field-label">
              Choose Camera
            </label>
            <select
              id="camera-select"
              className="select"
              value={selectedCameraId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCameraId(nextId);
                if (isScanning) {
                  void startCamera(nextId);
                }
              }}
            >
              <option value="">Automatic (Rear Camera on Phone)</option>
              {cameras.map((cam) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Choose an image containing a QR code or barcode"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void handleImageFile(file);
            }
            e.target.value = '';
          }}
        />

        <div
          className={`dropzone desktop-dropzone ${isDragOver ? 'is-dragover' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) {
              void handleImageFile(file);
            }
          }}
        >
          <span>
            <strong>Tip:</strong> Drop a screenshot, press <code>Cmd+V</code>, or use shortcuts{' '}
            <code>Space</code> (camera), <code>V</code> (paste), <code>F</code> (light).
          </span>
        </div>

        <form onSubmit={handleManualSubmit} style={{ marginTop: 14 }}>
          <label htmlFor="manual-barcode-input" className="field-label">
            Damaged label? Type barcode number
          </label>
          <div className="btn-row" style={{ alignItems: 'stretch', gap: 8 }}>
            <input
              id="manual-barcode-input"
              className="input"
              style={{ flex: '1 1 200px' }}
              inputMode="numeric"
              placeholder="e.g., 3017620422003 (EAN-13 / UPC)"
              value={manualCode}
              onChange={(e) => {
                setManualCode(e.target.value);
                if (manualError) setManualError(null);
              }}
            />
            <button type="submit" className="btn btn-outline" style={{ minHeight: 44 }}>
              <Keyboard size={17} />
              Check &amp; Lookup
            </button>
          </div>
          {manualError && (
            <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--danger)' }} role="alert">
              {manualError}
            </p>
          )}
        </form>

        {recentRecords.length > 0 && onSelectRecord && (
          <div className="sample-strip" style={{ marginTop: 14 }}>
            <p className="field-label" style={{ margin: '0 0 8px' }}>
              Recent scans:
            </p>
            <div className="chip-row">
              {recentRecords.slice(0, 4).map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  className={`pill ${activeRecord?.id === rec.id ? 'pill-accent' : ''}`}
                  style={{ cursor: 'pointer', minHeight: 36 }}
                  onClick={() => {
                    onSelectRecord(rec);
                    scrollToResult();
                  }}
                >
                  {rec.parsed.title.slice(0, 28)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="sample-strip">
          <p className="field-label" style={{ margin: '0 0 8px' }}>
            Try an example scan:
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 42, padding: '6px 12px' }}
              onClick={() => {
                onScanCaptured('https://www.apple.com/iphone/', 'QR_CODE', 'sample');
                scrollToResult();
              }}
            >
              Safe Website
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 42, padding: '6px 12px' }}
              onClick={() => {
                onScanCaptured('http://198.51.100.24/verify-card', 'QR_CODE', 'sample');
                scrollToResult();
              }}
            >
              Suspicious Link Demo
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 42, padding: '6px 12px' }}
              onClick={() => {
                onScanCaptured('WIFI:T:WPA;S:FamilyGuestWiFi;P:GardenTea2026;;', 'QR_CODE', 'sample');
                scrollToResult();
              }}
            >
              Guest Wi-Fi Card
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 42, padding: '6px 12px' }}
              onClick={() => {
                onScanCaptured('3017620422003', 'EAN_13', 'sample');
                scrollToResult();
              }}
            >
              Nutella Jar (EAN-13)
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 42, padding: '6px 12px' }}
              onClick={() => {
                onScanCaptured('082184090466', 'UPC_A', 'sample');
                scrollToResult();
              }}
            >
              Jack Daniel&apos;s (UPC)
            </button>
          </div>
        </div>
      </section>

      <div ref={resultAnchorRef}>
        <ResultSheet
          appLanguage={appLanguage}
          record={activeRecord}
          onToggleFavorite={onToggleFavorite}
          onUpdateNote={onUpdateNote}
          onMakeQr={onMakeQr}
          onClearCurrent={onClearCurrent}
          onOpenLens={onOpenLens}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
