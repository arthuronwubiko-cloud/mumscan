const OPEN_FACTS_FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'image_front_small_url',
  'nutriscore_grade',
  'nova_group',
  'ingredients_text',
  'allergens_tags',
  'categories_tags',
  'labels_tags',
  'nutriments',
].join(',');

interface OpenFactsTarget {
  origin: string;
  sourceName: 'Open Food Facts' | 'Open Beauty Facts' | 'Open Products Facts';
}

const OPEN_FACTS_ENDPOINTS: OpenFactsTarget[] = [
  { origin: 'https://world.openfoodfacts.org', sourceName: 'Open Food Facts' },
  { origin: 'https://world.openbeautyfacts.org', sourceName: 'Open Beauty Facts' },
  { origin: 'https://world.openproductsfacts.org', sourceName: 'Open Products Facts' },
];

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MumScan/1.0 (+https://mumscan.vercel.app)',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Upstream lookup fetch error:', url, err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const rawCode = (url.searchParams.get('code') || '').trim();

    if (!/^\d{8,14}$/.test(rawCode)) {
      return Response.json(
        { error: 'Expected an 8 to 14 digit product barcode.' },
        { status: 400 },
      );
    }

    const codeVariants = [rawCode];
    if (rawCode.length === 12) {
      codeVariants.push(`0${rawCode}`);
    } else if (rawCode.length === 13 && rawCode.startsWith('0')) {
      codeVariants.push(rawCode.slice(1));
    }

    const primaryOpenFactsCode = rawCode.length === 12 ? `0${rawCode}` : rawCode;
    const upcCandidate =
      rawCode.length === 13 && rawCode.startsWith('0') ? rawCode.slice(1) : rawCode;

    const openFactsRequests = OPEN_FACTS_ENDPOINTS.map(async (ep) => {
      const payload = (await fetchJsonWithTimeout(
        `${ep.origin}/api/v2/product/${encodeURIComponent(primaryOpenFactsCode)}.json?fields=${OPEN_FACTS_FIELDS}`,
      )) as { status?: number; product?: Record<string, unknown> } | null;

      if (payload?.status === 1 && payload.product) {
        return { sourceName: ep.sourceName, product: payload.product };
      }

      if (primaryOpenFactsCode !== rawCode) {
        const fallbackPayload = (await fetchJsonWithTimeout(
          `${ep.origin}/api/v2/product/${encodeURIComponent(rawCode)}.json?fields=${OPEN_FACTS_FIELDS}`,
        )) as { status?: number; product?: Record<string, unknown> } | null;

        if (fallbackPayload?.status === 1 && fallbackPayload.product) {
          return { sourceName: ep.sourceName, product: fallbackPayload.product };
        }
      }
      return null;
    });

    const upcRequest = (async () => {
      for (const candidate of Array.from(new Set([upcCandidate, ...codeVariants]))) {
        const upcPayload = (await fetchJsonWithTimeout(
          `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(candidate)}`,
        )) as { items?: Array<Record<string, unknown>> } | null;

        if (upcPayload?.items && upcPayload.items.length > 0) {
          return upcPayload.items[0];
        }
      }
      return null;
    })();

    const [openFactsSettled, upcSettled] = await Promise.all([
      Promise.allSettled(openFactsRequests),
      Promise.resolve(upcRequest).catch((err) => {
        console.error('UPCitemdb lookup failed:', err);
        return null;
      }),
    ]);

    let openFactsMatch: {
      sourceName: OpenFactsTarget['sourceName'];
      product: Record<string, unknown>;
    } | null = null;

    for (const outcome of openFactsSettled) {
      if (outcome.status === 'fulfilled' && outcome.value) {
        openFactsMatch = outcome.value;
        break;
      }
    }

    return Response.json(
      {
        code: rawCode,
        openFactsSource: openFactsMatch?.sourceName ?? null,
        openFactsProduct: openFactsMatch?.product ?? null,
        upcItem: upcSettled ?? null,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      },
    );
  } catch (err) {
    console.error('Unhandled /api/product error:', err);
    return Response.json({ error: 'Product lookup failed unexpectedly.' }, { status: 500 });
  }
}
