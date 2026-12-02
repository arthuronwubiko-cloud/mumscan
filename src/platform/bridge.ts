import { isQuietMode } from '../core/storage';

export type RuntimeTarget =
  | 'macos-desktop'
  | 'desktop'
  | 'ios-native'
  | 'ios-web'
  | 'web';

const SAFE_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:', 'sms:']);

export function detectRuntimeTarget(): RuntimeTarget {
  if (typeof window === 'undefined') return 'web';

  if (window.mumDesktop?.isElectron) {
    return window.mumDesktop.platform === 'darwin' ? 'macos-desktop' : 'desktop';
  }

  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.getPlatform?.() === 'ios') {
    return 'ios-native';
  }

  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'ios-web';
  }

  return 'web';
}

export function getRuntimeLabel(target: RuntimeTarget): string {
  switch (target) {
    case 'macos-desktop':
      return 'Mac Desktop App';
    case 'desktop':
      return 'Desktop App';
    case 'ios-native':
      return 'iPhone App (iOS)';
    case 'ios-web':
      return 'iPhone Safari / Web';
    default:
      return 'Web Browser';
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareContent(options: {
  title: string;
  text: string;
  url?: string;
}): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(options);
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'failed';
      }
    }
  }
  const copied = await copyText(options.url || options.text);
  return copied ? 'copied' : 'failed';
}

export function triggerHaptic(durationMs = 35): void {
  if (isQuietMode()) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Unsupported on iOS Safari / Desktop
    }
  }
}

export async function openExternalSafe(
  rawUrl: string,
): Promise<{ ok: boolean; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'That link does not appear to be a valid address.' };
  }

  if (!SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    return {
      ok: false,
      error: `Blocked unsafe link type (${parsed.protocol}).`,
    };
  }

  if (window.mumDesktop?.openExternal) {
    return window.mumDesktop.openExternal(parsed.toString());
  }

  window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
  return { ok: true };
}

export function downloadFile(
  filename: string,
  contentOrDataUrl: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const link = document.createElement('a');
  let objectUrl: string | null = null;

  if (contentOrDataUrl.startsWith('data:')) {
    link.href = contentOrDataUrl;
  } else {
    const blob = new Blob([contentOrDataUrl], { type: mimeType });
    objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
  }

  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl!), 1000);
  }
}
