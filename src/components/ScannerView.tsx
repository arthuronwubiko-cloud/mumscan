import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ClipboardPaste,
  Flashlight,
  ImagePlus,
  Layers,
  ShieldCheck,
} from 'lucide-react';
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
  onScanCaptured: (rawValue: string, format: ScanFormat, source: ScanSource, batchId?: string) => void;
  onToggleFavorite: (id: string) => void;
  onClearCurrent: () => void;
  onOpenLens?: () => void;
  onNotify: (message: string) => void;
}

export function ScannerView({
  appLanguage,
  activeRecord,
  onScanCaptured,
  onToggleFavorite,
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
            <strong>Tip:</strong> Drop a screenshot here or press <code>Cmd+V</code> to scan a
            copied image.
          </span>
        </div>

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
          onClearCurrent={onClearCurrent}
          onOpenLens={onOpenLens}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
