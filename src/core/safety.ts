import type { SafetyLevel, SafetyReport } from '../types/scan';

const DANGEROUS_PROTOCOLS = ['javascript:', 'data:', 'vbscript:', 'file:'];

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
  'rebrand.ly',
  'tiny.cc',
]);

const LOW_TRUST_TLDS = new Set([
  'zip',
  'mov',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'top',
  'xyz',
]);

export function isShortenerHost(hostname: string): boolean {
  return SHORTENER_DOMAINS.has(hostname.toLowerCase().replace(/^www\./, ''));
}

function isIpLiteralHost(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, '');
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean)) {
    return true;
  }
  return clean.includes(':');
}

function elevateSeverity(current: SafetyLevel, next: SafetyLevel): SafetyLevel {
  const rank: Record<SafetyLevel, number> = { safe: 0, caution: 1, danger: 2 };
  return rank[next] > rank[current] ? next : current;
}

/**
 * Inspects a scanned URL locally for common phishing ("quishing") signals
 * before the user chooses to open it in a browser.
 */
export function analyzeUrlSafety(rawUrl: string): SafetyReport {
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  for (const proto of DANGEROUS_PROTOCOLS) {
    if (lower.startsWith(proto)) {
      return {
        level: 'danger',
        host: 'Blocked script or local link',
        protocol: proto.replace(':', ''),
        warnings: [
          `This code uses a "${proto}" link, which can run unwanted code or access local files.`,
        ],
        summary: 'Stop — this link is unsafe and has been blocked from opening.',
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      level: 'caution',
      host: trimmed,
      protocol: 'unknown',
      warnings: ['This web address could not be verified cleanly. Double-check the spelling.'],
      summary: 'Double-check this link before opening.',
    };
  }

  const warnings: string[] = [];
  let level: SafetyLevel = 'safe';
  const hostname = parsed.hostname.toLowerCase();
  const protocol = parsed.protocol.replace(':', '').toLowerCase();

  if (parsed.username || parsed.password) {
    level = elevateSeverity(level, 'danger');
    warnings.push(
      'Contains a hidden login or "@" trick that can disguise the real website name.',
    );
  }

  if (isIpLiteralHost(hostname)) {
    level = elevateSeverity(level, 'danger');
    warnings.push(
      'Points directly to a raw IP number instead of a named website — common in scam QR stickers.',
    );
  }

  if (hostname.split('.').some((label) => label.startsWith('xn--'))) {
    level = elevateSeverity(level, 'caution');
    warnings.push(
      'Uses an internationalized lookalike address (punycode). Verify the brand spelling carefully.',
    );
  }

  if (protocol === 'http') {
    level = elevateSeverity(level, 'caution');
    warnings.push('Uses unencrypted HTTP instead of secure HTTPS — avoid entering passwords here.');
  }

  const rootCandidate = hostname.replace(/^www\./, '');
  if (SHORTENER_DOMAINS.has(rootCandidate)) {
    level = elevateSeverity(level, 'caution');
    warnings.push(
      `Uses link shortener "${rootCandidate}", which hides the final destination website.`,
    );
  }

  const labels = hostname.split('.').filter(Boolean);
  if (labels.length >= 5) {
    level = elevateSeverity(level, 'caution');
    warnings.push('Has an unusually long chain of subdomains — check that the last part matches the real brand.');
  }

  const tld = labels.at(-1) ?? '';
  if (LOW_TRUST_TLDS.has(tld)) {
    level = elevateSeverity(level, 'caution');
    warnings.push(`Ends in ".${tld}", an extension frequently used by disposable or spam sites.`);
  }

  const summary =
    level === 'danger'
      ? 'Stop — this link has strong signs of being suspicious.'
      : level === 'caution'
        ? 'Double-check this website address before opening it.'
        : 'Looks clean — secure HTTPS address with no obvious red flags.';

  return {
    level,
    host: hostname || trimmed,
    protocol,
    warnings,
    summary,
  };
}
