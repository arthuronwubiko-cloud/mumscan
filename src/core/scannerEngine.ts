import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import type { ScanFormat } from '../types/scan';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export interface DecodedScanResult {
  rawValue: string;
  format: ScanFormat;
}

export interface LiveScannerSession {
  stop: () => void;
  supportsTorch: () => boolean;
  setTorch: (enabled: boolean) => Promise<boolean>;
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

const SUPPORTED_ZXING_FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.AZTEC,
  BarcodeFormat.PDF_417,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.UPC_EAN_EXTENSION,
  BarcodeFormat.RSS_14,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.ITF,
];

function createReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_ZXING_FORMATS);
  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 120,
    delayBetweenScanSuccess: 300,
  });
}

function mapZxingFormat(format: BarcodeFormat): ScanFormat {
  switch (format) {
    case BarcodeFormat.QR_CODE:
      return 'QR_CODE';
    case BarcodeFormat.DATA_MATRIX:
      return 'DATA_MATRIX';
    case BarcodeFormat.AZTEC:
      return 'AZTEC';
    case BarcodeFormat.PDF_417:
      return 'PDF_417';
    case BarcodeFormat.EAN_13:
      return 'EAN_13';
    case BarcodeFormat.EAN_8:
      return 'EAN_8';
    case BarcodeFormat.UPC_A:
      return 'UPC_A';
    case BarcodeFormat.UPC_E:
      return 'UPC_E';
    case BarcodeFormat.CODE_128:
      return 'CODE_128';
    case BarcodeFormat.CODE_39:
      return 'CODE_39';
    case BarcodeFormat.CODE_93:
      return 'CODE_93';
    case BarcodeFormat.ITF:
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
 * Starts continuous camera scanning, preferring the rear camera on iPhone 13+ when no deviceId is chosen.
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

  const reader = createReader();
  let controls: IScannerControls | null = null;
  let lastText = '';
  let lastReadAt = 0;
  const cooldownMs = callbacks.cooldownMs ?? 1500;

  const constraints: MediaStreamConstraints = {
    audio: false,
    video: deviceId
      ? {
          deviceId: { exact: deviceId },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        }
      : {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
  };

  controls = await reader.decodeFromConstraints(constraints, videoElement, (result, err) => {
    if (result) {
      const text = result.getText();
      const now = Date.now();
      if (text === lastText && now - lastReadAt < cooldownMs) {
        return;
      }
      lastText = text;
      lastReadAt = now;
      callbacks.onDecode({
        rawValue: text,
        format: mapZxingFormat(result.getBarcodeFormat()),
      });
      return;
    }

    if (err && err.name !== 'NotFoundException') {
      // Ignore transient frame decode noise; surface fatal stream errors only
      if (err.name === 'NotAllowedError' || err.name === 'NotReadableError') {
        callbacks.onError('Camera access was interrupted or denied.');
      }
    }
  });

  const getVideoTrack = (): MediaStreamTrack | null => {
    const stream = videoElement.srcObject;
    if (stream instanceof MediaStream) {
      return stream.getVideoTracks()[0] ?? null;
    }
    return null;
  };

  return {
    stop: () => {
      try {
        controls?.stop();
      } catch {
        // Ignore cleanup errors
      }
      const stream = videoElement.srcObject;
      if (stream instanceof MediaStream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      videoElement.srcObject = null;
    },
    supportsTorch: () => {
      const track = getVideoTrack();
      if (!track || typeof track.getCapabilities !== 'function') return false;
      const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
      return Boolean(caps.torch);
    },
    setTorch: async (enabled: boolean) => {
      const track = getVideoTrack();
      if (!track) return false;
      try {
        await track.applyConstraints({
          advanced: [{ torch: enabled } as unknown as MediaTrackConstraintSet],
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
    data[i] = 255 - data[i];
    data[i + 1] = 255 - data[i + 1];
    data[i + 2] = 255 - data[i + 2];
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Decodes QR codes and barcodes from an uploaded file, pasted Blob, or data URL.
 * Includes an automatic inverted-contrast pass for dark-background QR codes.
 */
export async function decodeImageSource(
  source: File | Blob | string,
): Promise<DecodedScanResult> {
  let objectUrl: string | null = null;
  const imageSrc =
    typeof source === 'string'
      ? source
      : (objectUrl = URL.createObjectURL(source));

  try {
    const img = await loadImageElement(imageSrc);

    const Detector = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (Detector) {
      try {
        const detector = new Detector();
        const found = await detector.detect(img);
        if (found[0]?.rawValue) {
          return {
            rawValue: found[0].rawValue,
            format: mapNativeFormat(found[0].format),
          };
        }
      } catch {
        // Fall through cleanly to ZXing
      }
    }

    const reader = createReader();
    try {
      const zxingResult = await reader.decodeFromImageElement(img);
      return {
        rawValue: zxingResult.getText(),
        format: mapZxingFormat(zxingResult.getBarcodeFormat()),
      };
    } catch {
      const inverted = createInvertedCanvas(img);
      const retryResult = reader.decodeFromCanvas(inverted);
      return {
        rawValue: retryResult.getText(),
        format: mapZxingFormat(retryResult.getBarcodeFormat()),
      };
    }
  } catch {
    throw new Error('No QR code or barcode was found in that image. Try cropping closer or brighter lighting.');
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
