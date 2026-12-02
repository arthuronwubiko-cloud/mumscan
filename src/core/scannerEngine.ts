import type { IScannerControls } from '@zxing/browser';
import type { BarcodeFormat as ZxingBarcodeFormat } from '@zxing/library';
import type { ScanFormat } from '../types/scan';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export interface DecodedScanResult {
  rawValue: string;
  format: ScanFormat;
}

export interface ZoomRange {
  min: number;
  max: number;
  step: number;
  current: number;
}

export interface LiveScannerSession {
  stop: () => void;
  supportsTorch: () => boolean;
  setTorch: (enabled: boolean) => Promise<boolean>;
  getZoomRange: () => ZoomRange | null;
  setZoom: (value: number) => Promise<boolean>;
}

interface NativeDetectedCode {
  rawValue?: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLImageElement | HTMLCanvasElement) => Promise<NativeDetectedCode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

type ZxingBrowser = typeof import('@zxing/browser');
type ZxingLibrary = typeof import('@zxing/library');

let zxingPromise: Promise<{ browser: ZxingBrowser; lib: ZxingLibrary }> | null = null;

/** ZXing is large, so it is only downloaded the first time a scan is actually needed. */
function loadZxing() {
  zxingPromise =
    zxingPromise ??
    Promise.all([import('@zxing/browser'), import('@zxing/library')]).then(([browser, lib]) => ({
      browser,
      lib,
    }));
  return zxingPromise;
}

const LINEAR_1D_FORMATS = new Set<ScanFormat>([
  'EAN_13',
  'EAN_8',
  'UPC_A',
  'UPC_E',
  'CODE_128',
  'CODE_39',
  'CODE_93',
  'ITF',
]);

const GTIN_CHECKSUM_FORMATS = new Set<ScanFormat>(['EAN_13', 'EAN_8', 'UPC_A', 'ITF']);

/**
 * Validates standard GS1 Mod-10 check digits for 8, 12, 13, and 14-digit retail barcodes.
 * Returns true for non-GTIN digit lengths so Code-128 / serial barcodes are not rejected.
 */
export function isValidGtinCheckDigit(code: string): boolean {
  const digits = code.trim();
  if (!/^\d+$/.test(digits)) return false;
  if (![8, 12, 13, 14].includes(digits.length)) return true;

  const checkDigit = Number.parseInt(digits[digits.length - 1]!, 10);
  const body = digits.slice(0, -1);
  let sum = 0;

  for (let i = body.length - 1, posFromRight = 1; i >= 0; i -= 1, posFromRight += 1) {
    const d = Number.parseInt(body[i]!, 10);
    sum += posFromRight % 2 === 1 ? d * 3 : d;
  }

  const expected = (10 - (sum % 10)) % 10;
  return checkDigit === expected;
}

function isValidDecodedCandidate(rawValue: string, format: ScanFormat): boolean {
  if (!rawValue || !rawValue.trim()) return false;
  if (GTIN_CHECKSUM_FORMATS.has(format) && /^\d+$/.test(rawValue.trim())) {
    return isValidGtinCheckDigit(rawValue);
  }
  return true;
}

function createReader(zx: { browser: ZxingBrowser; lib: ZxingLibrary }) {
  const { BarcodeFormat, DecodeHintType } = zx.lib;
  const formats = [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.AZTEC,
    BarcodeFormat.PDF_417,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.RSS_14,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.CODE_93,
    BarcodeFormat.ITF,
  ];
  const hints = new Map<import('@zxing/library').DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
  return new zx.browser.BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 110,
    delayBetweenScanSuccess: 280,
  });
}

function mapZxingFormat(lib: ZxingLibrary, format: ZxingBarcodeFormat): ScanFormat {
  const F = lib.BarcodeFormat;
  switch (format) {
    case F.QR_CODE:
      return 'QR_CODE';
    case F.DATA_MATRIX:
      return 'DATA_MATRIX';
    case F.AZTEC:
      return 'AZTEC';
    case F.PDF_417:
      return 'PDF_417';
    case F.EAN_13:
      return 'EAN_13';
    case F.EAN_8:
      return 'EAN_8';
    case F.UPC_A:
      return 'UPC_A';
    case F.UPC_E:
      return 'UPC_E';
    case F.CODE_128:
      return 'CODE_128';
    case F.CODE_39:
      return 'CODE_39';
    case F.CODE_93:
      return 'CODE_93';
    case F.ITF:
      return 'ITF';
    default:
      return 'UNKNOWN';
  }
}

function mapNativeFormat(nativeFormat?: string): ScanFormat {
  switch ((nativeFormat ?? '').toLowerCase()) {
    case 'qr_code':
      return 'QR_CODE';
    case 'data_matrix':
      return 'DATA_MATRIX';
    case 'aztec':
      return 'AZTEC';
    case 'pdf417':
      return 'PDF_417';
    case 'ean_13':
      return 'EAN_13';
    case 'ean_8':
      return 'EAN_8';
    case 'upc_a':
      return 'UPC_A';
    case 'upc_e':
      return 'UPC_E';
    case 'code_128':
      return 'CODE_128';
    case 'code_39':
      return 'CODE_39';
    case 'code_93':
      return 'CODE_93';
    case 'itf':
      return 'ITF';
    default:
      return 'UNKNOWN';
  }
}

export async function listVideoCameras(): Promise<CameraDeviceOption[]> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'videoinput')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Camera ${index + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Starts continuous camera scanning across Safari, Chrome, Brave, Edge, Firefox, and Electron.
 * Enforces GS1 Mod-10 checksum verification and 2-frame consensus confirmation on 1D barcodes.
 */
export async function startLiveScanner(
  videoElement: HTMLVideoElement,
  deviceId: string | undefined,
  callbacks: {
    onDecode: (result: DecodedScanResult) => void;
    onError: (message: string) => void;
    cooldownMs?: number;
  },
): Promise<LiveScannerSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      'Live camera requires a secure HTTPS connection (or Mac Desktop). You can still scan saved photos right now.',
    );
  }

  const zx = await loadZxing();

  videoElement.playsInline = true;
  videoElement.muted = true;
  videoElement.autoplay = true;
  videoElement.setAttribute('webkit-playsinline', 'true');

  const reader = createReader(zx);
  let controls: IScannerControls | null = null;
  let lastText = '';
  let lastReadAt = 0;
  let pendingLinear: { text: string; format: ScanFormat; seenAt: number } | null = null;
  const cooldownMs = callbacks.cooldownMs ?? 1500;

  const constraintTiers: MediaStreamConstraints[] = deviceId
    ? [
        {
          audio: false,
          video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
        },
        { audio: false, video: { deviceId: { exact: deviceId } } },
        { audio: false, video: { facingMode: { ideal: 'environment' } } },
      ]
    : [
        {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        { audio: false, video: { facingMode: { ideal: 'environment' } } },
        { audio: false, video: true },
      ];

  const handleDecodeCallback = (
    result: { getText: () => string; getBarcodeFormat: () => ZxingBarcodeFormat } | undefined | null,
    err: { name?: string } | undefined | null,
  ) => {
    if (result) {
      const text = result.getText();
      const format = mapZxingFormat(zx.lib, result.getBarcodeFormat());
      if (!isValidDecodedCandidate(text, format)) {
        return;
      }

      const now = Date.now();
      if (LINEAR_1D_FORMATS.has(format)) {
        const isConfirmed =
          pendingLinear && pendingLinear.text === text && now - pendingLinear.seenAt <= 1000;
        if (!isConfirmed) {
          pendingLinear = { text, format, seenAt: now };
          return;
        }
        pendingLinear = null;
      }

      if (text === lastText && now - lastReadAt < cooldownMs) {
        return;
      }
      lastText = text;
      lastReadAt = now;
      callbacks.onDecode({ rawValue: text, format });
      return;
    }

    if (err && err.name !== 'NotFoundException') {
      if (err.name === 'NotAllowedError' || err.name === 'NotReadableError') {
        callbacks.onError('Camera access was interrupted or denied.');
      }
    }
  };

  let lastConstraintError: unknown = null;
  for (let i = 0; i < constraintTiers.length; i += 1) {
    try {
      controls = await reader.decodeFromConstraints(
        constraintTiers[i]!,
        videoElement,
        handleDecodeCallback,
      );
      lastConstraintError = null;
      break;
    } catch (err) {
      lastConstraintError = err;
      const name = err instanceof Error ? err.name : '';
      const isRetryable =
        name === 'OverconstrainedError' ||
        name === 'ConstraintNotSatisfiedError' ||
        name === 'NotFoundError';
      if (!isRetryable || i === constraintTiers.length - 1) {
        throw err;
      }
    }
  }

  if (lastConstraintError) {
    throw lastConstraintError;
  }

  void videoElement.play().catch(() => {
    // Ignore autoplay promise rejection when browser handles playback automatically
  });

  const getVideoTrack = (): MediaStreamTrack | null => {
    const stream = videoElement.srcObject;
    if (stream instanceof MediaStream) {
      return stream.getVideoTracks()[0] ?? null;
    }
    return null;
  };

  const track = getVideoTrack();
  if (track && typeof track.getCapabilities === 'function') {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { focusMode?: string[] };
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
      void track
        .applyConstraints({
          advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet],
        })
        .catch(() => {
          // Ignore focus constraint failure on unsupported drivers
        });
    }
  }

  return {
    stop: () => {
      try {
        controls?.stop();
      } catch {
        // Ignore cleanup errors
      }
      const stream = videoElement.srcObject;
      if (stream instanceof MediaStream) {
        for (const t of stream.getTracks()) {
          t.stop();
        }
      }
      videoElement.srcObject = null;
    },
    supportsTorch: () => {
      const activeTrack = getVideoTrack();
      if (!activeTrack || typeof activeTrack.getCapabilities !== 'function') return false;
      const caps = activeTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
      return Boolean(caps.torch);
    },
    setTorch: async (enabled: boolean) => {
      const activeTrack = getVideoTrack();
      if (!activeTrack) return false;
      try {
        await activeTrack.applyConstraints({
          advanced: [{ torch: enabled } as unknown as MediaTrackConstraintSet],
        });
        return true;
      } catch {
        return false;
      }
    },
    getZoomRange: () => {
      const activeTrack = getVideoTrack();
      if (!activeTrack || typeof activeTrack.getCapabilities !== 'function') return null;
      const caps = activeTrack.getCapabilities() as MediaTrackCapabilities & {
        zoom?: { min: number; max: number; step?: number };
      };
      if (!caps.zoom || caps.zoom.max <= caps.zoom.min) return null;
      const settings = activeTrack.getSettings() as MediaTrackSettings & { zoom?: number };
      return {
        min: caps.zoom.min,
        max: Math.min(caps.zoom.max, caps.zoom.min + 8),
        step: caps.zoom.step || 0.1,
        current: settings.zoom ?? caps.zoom.min,
      };
    },
    setZoom: async (value: number) => {
      const activeTrack = getVideoTrack();
      if (!activeTrack) return false;
      try {
        await activeTrack.applyConstraints({
          advanced: [{ zoom: value } as unknown as MediaTrackConstraintSet],
        });
        return true;
      } catch {
        return false;
      }
    },
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not open that image file.'));
    img.src = src;
  });
}

function createInvertedCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i]!;
    data[i + 1] = 255 - data[i + 1]!;
    data[i + 2] = 255 - data[i + 2]!;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Decodes QR codes and barcodes from an uploaded file, pasted Blob, or data URL.
 * Includes GTIN checksum verification and an inverted-contrast pass for dark-background codes.
 */
export async function decodeImageSource(
  source: File | Blob | string,
): Promise<DecodedScanResult> {
  let objectUrl: string | null = null;
  const imageSrc =
    typeof source === 'string' ? source : (objectUrl = URL.createObjectURL(source));

  try {
    const img = await loadImageElement(imageSrc);

    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;

    if (Detector) {
      try {
        const detector = new Detector();
        const found = await detector.detect(img);
        for (const item of found) {
          if (!item?.rawValue) continue;
          const format = mapNativeFormat(item.format);
          if (isValidDecodedCandidate(item.rawValue, format)) {
            return { rawValue: item.rawValue, format };
          }
        }
      } catch {
        // Fall through cleanly to ZXing
      }
    }

    const zx = await loadZxing();
    const reader = createReader(zx);
    try {
      const zxingResult = await reader.decodeFromImageElement(img);
      const format = mapZxingFormat(zx.lib, zxingResult.getBarcodeFormat());
      const rawValue = zxingResult.getText();
      if (isValidDecodedCandidate(rawValue, format)) {
        return { rawValue, format };
      }
    } catch {
      // Try inverted canvas pass below
    }

    const inverted = createInvertedCanvas(img);
    try {
      const retryResult = reader.decodeFromCanvas(inverted);
      const retryFormat = mapZxingFormat(zx.lib, retryResult.getBarcodeFormat());
      const retryText = retryResult.getText();
      if (isValidDecodedCandidate(retryText, retryFormat)) {
        return { rawValue: retryText, format: retryFormat };
      }
    } catch {
      // Try rotated / downscaled passes below for vertical bottle & high-res phone photos
    }

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w > 0 && h > 0) {
      const scale = Math.min(1, 1400 / Math.max(w, h));
      const sw = Math.max(1, Math.round(w * scale));
      const sh = Math.max(1, Math.round(h * scale));
      const rotated = document.createElement('canvas');
      rotated.width = sh;
      rotated.height = sw;
      const rCtx = rotated.getContext('2d');
      if (rCtx) {
        rCtx.translate(sh / 2, sw / 2);
        rCtx.rotate(Math.PI / 2);
        rCtx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
        const rotResult = reader.decodeFromCanvas(rotated);
        const rotFormat = mapZxingFormat(zx.lib, rotResult.getBarcodeFormat());
        const rotText = rotResult.getText();
        if (isValidDecodedCandidate(rotText, rotFormat)) {
          return { rawValue: rotText, format: rotFormat };
        }
      }
    }
    throw new Error('No readable barcode found.');
  } catch {
    throw new Error(
      'No QR code or barcode was found in that image. Try cropping closer or brighter lighting.',
    );
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
