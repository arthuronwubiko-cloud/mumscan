const SHORTENERS = new Set([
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

const MAX_HOPS = 5;

function isShortener(hostname: string): boolean {
  return SHORTENERS.has(hostname.toLowerCase().replace(/^www\./, ''));
}

/**
 * Reveals where a short link points WITHOUT visiting the final website.
 * Only known shortener hosts are ever contacted (never arbitrary URLs), which prevents SSRF abuse.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const raw = (new URL(request.url).searchParams.get('url') || '').trim();
    let current: URL;
    try {
      current = new URL(raw);
    } catch {
      return Response.json({ error: 'Invalid link.' }, { status: 400 });
    }

    if (!/^https?:$/.test(current.protocol) || !isShortener(current.hostname)) {
      return Response.json({ error: 'Only known link shorteners can be previewed.' }, { status: 400 });
    }

    const chain: string[] = [current.toString()];

    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      let res: Response;
      try {
        res = await fetch(current.toString(), {
          method: 'HEAD',
          redirect: 'manual',
          signal: controller.signal,
          headers: { 'User-Agent': 'MumScan-LinkPreview/1.0' },
        });
      } catch {
        return Response.json({ finalUrl: current.toString(), chain, complete: false });
      } finally {
        clearTimeout(timer);
      }

      const location = res.headers.get('location');
      if (res.status < 300 || res.status >= 400 || !location) {
        return Response.json({ finalUrl: current.toString(), chain, complete: true });
      }

      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        return Response.json({ finalUrl: current.toString(), chain, complete: false });
      }

      chain.push(next.toString());
      if (!/^https?:$/.test(next.protocol) || !isShortener(next.hostname)) {
        // Destination is NOT a shortener: report it, but never fetch it.
        return Response.json(
          { finalUrl: next.toString(), chain, complete: /^https?:$/.test(next.protocol) },
          { headers: { 'Cache-Control': 'public, s-maxage=600' } },
        );
      }
      current = next;
    }

    return Response.json({ finalUrl: current.toString(), chain, complete: false });
  } catch (err) {
    console.error('Unhandled /api/unshorten error:', err);
    return Response.json({ error: 'Link preview failed.' }, { status: 500 });
  }
}
