const OPEN_FACTS_FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'serving_size',
  'image_front_small_url',
  'image_front_url',
  'nutriscore_grade',
  'ecoscore_grade',
  'nova_group',
  'ingredients_text',
  'allergens_tags',
  'additives_tags',
  'categories_tags',
  'labels_tags',
  'stores',
  'countries_tags',
  'nutriments',
].join(',');

type OpenFactsSourceName =
  | 'Open Food Facts'
  | 'Open Beauty Facts'
  | 'Open Products Facts'
  | 'Open Pet Food Facts';

interface OpenFactsTarget {
  origin: string;
  sourceName: OpenFactsSourceName;
}

const OPEN_FACTS_ENDPOINTS: OpenFactsTarget[] = [
  { origin: 'https://world.openfoodfacts.org', sourceName: 'Open Food Facts' },
  { origin: 'https://world.openbeautyfacts.org', sourceName: 'Open Beauty Facts' },
  { origin: 'https://world.openproductsfacts.org', sourceName: 'Open Products Facts' },
  { origin: 'https://world.openpetfoodfacts.org', sourceName: 'Open Pet Food Facts' },
];

export interface NormalizedFdaDrug {
  brandName?: string;
  genericName?: string;
  manufacturer?: string;
  productType?: string;
  route?: string;
  purpose?: string;
  activeIngredients?: string;
  inactiveIngredients?: string;
  indications?: string;
  warnings?: string;
}

export interface NormalizedBookItem {
  title?: string;
  authors?: string[];
  publishers?: string[];
  publishDate?: string;
  numberOfPages?: number;
  subjects?: string[];
  coverUrl?: string;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<unknown | null> {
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

function scoreOpenFactsCompleteness(product: Record<string, unknown>): number {
  let score = 0;
  if (typeof product.product_name === 'string' && product.product_name.trim()) score += 4;
  if (typeof product.ingredients_text === 'string' && product.ingredients_text.trim()) score += 4;
  if (product.nutriments && typeof product.nutriments === 'object') score += 2;
  if (typeof product.image_front_small_url === 'string' && product.image_front_small_url.trim()) {
    score += 2;
  }
  if (typeof product.brands === 'string' && product.brands.trim()) score += 1;
  if (typeof product.quantity === 'string' && product.quantity.trim()) score += 1;
  return score;
}

function mergeOpenFactsHits(
  hits: Array<{ sourceName: OpenFactsSourceName; product: Record<string, unknown> }>,
): { sourceName: OpenFactsSourceName; product: Record<string, unknown> } | null {
  if (hits.length === 0) return null;
  const sorted = [...hits].sort(
    (a, b) => scoreOpenFactsCompleteness(b.product) - scoreOpenFactsCompleteness(a.product),
  );
  const mergedProduct: Record<string, unknown> = { ...sorted[0].product };
  for (const hit of sorted.slice(1)) {
    for (const [key, value] of Object.entries(hit.product)) {
      const existing = mergedProduct[key];
      const existingEmpty =
        existing === undefined ||
        existing === null ||
        existing === '' ||
        (Array.isArray(existing) && existing.length === 0);
      const incomingNonEmpty =
        value !== undefined &&
        value !== null &&
        value !== '' &&
        (!Array.isArray(value) || value.length > 0);
      if (existingEmpty && incomingNonEmpty) {
        mergedProduct[key] = value;
      }
    }
  }
  return {
    sourceName: sorted[0].sourceName,
    product: mergedProduct,
  };
}

function pickFirstString(val: unknown): string | undefined {
  if (typeof val === 'string') return val.trim() || undefined;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim() || undefined;
  return undefined;
}

async function lookupOpenFdaByUpc(variants: string[]): Promise<NormalizedFdaDrug | null> {
  for (const code of variants) {
    const labelPayload = (await fetchJsonWithTimeout(
      `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(`openfda.upc:"${code}"`)}&limit=1`,
      5500,
    )) as { results?: Array<Record<string, unknown>> } | null;

    const label = labelPayload?.results?.[0];
    if (label) {
      const openfda = (label.openfda as Record<string, unknown> | undefined) ?? {};
      return {
        brandName: pickFirstString(openfda.brand_name),
        genericName: pickFirstString(openfda.generic_name),
        manufacturer: pickFirstString(openfda.manufacturer_name),
        productType: pickFirstString(openfda.product_type),
        route: pickFirstString(openfda.route),
        purpose: pickFirstString(label.purpose),
        activeIngredients: pickFirstString(label.active_ingredient),
        inactiveIngredients: pickFirstString(label.inactive_ingredient),
        indications: pickFirstString(label.indications_and_usage),
        warnings: pickFirstString(label.warnings),
      };
    }

    const ndcPayload = (await fetchJsonWithTimeout(
      `https://api.fda.gov/drug/ndc.json?search=${encodeURIComponent(`openfda.upc:"${code}"`)}&limit=1`,
      5500,
    )) as { results?: Array<Record<string, unknown>> } | null;

    const ndc = ndcPayload?.results?.[0];
    if (ndc) {
      const activeList = Array.isArray(ndc.active_ingredients)
        ? (ndc.active_ingredients as Array<{ name?: string; strength?: string }>)
            .map((a) => (a.name && a.strength ? `${a.name} (${a.strength})` : a.name))
            .filter(Boolean)
            .join(', ')
        : undefined;
      return {
        brandName: pickFirstString(ndc.brand_name),
        genericName: pickFirstString(ndc.generic_name),
        manufacturer: pickFirstString(ndc.labeler_name),
        productType: pickFirstString(ndc.product_type),
        route: pickFirstString(ndc.route),
        activeIngredients: activeList || undefined,
      };
    }
  }
  return null;
}

export interface NormalizedWikidataItem {
  label?: string;
  description?: string;
  qid?: string;
}

/** Last-resort lookup: Wikidata items that carry this GTIN (property P3962). */
async function lookupWikidataGtin(variants: string[]): Promise<NormalizedWikidataItem | null> {
  for (const code of variants) {
    const search = (await fetchJsonWithTimeout(
      `https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`haswbstatement:P3962=${code}`)}&format=json&srlimit=1`,
      4500,
    )) as { query?: { search?: Array<{ title?: string }> } } | null;
    const qid = search?.query?.search?.[0]?.title;
    if (!qid) continue;

    const entity = (await fetchJsonWithTimeout(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=labels|descriptions&languages=en&format=json`,
      4500,
    )) as {
      entities?: Record<
        string,
        { labels?: { en?: { value?: string } }; descriptions?: { en?: { value?: string } } }
      >;
    } | null;
    const item = entity?.entities?.[qid];
    const label = item?.labels?.en?.value;
    if (label) {
      return { qid, label, description: item?.descriptions?.en?.value };
    }
  }
  return null;
}

async function lookupOpenLibraryIsbn(isbnCode: string): Promise<NormalizedBookItem | null> {
  if (!/^97[89]\d{10}$/.test(isbnCode)) return null;
  const payload = (await fetchJsonWithTimeout(
    `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(`ISBN:${isbnCode}`)}&format=json&jscmd=data`,
    5500,
  )) as Record<string, Record<string, unknown>> | null;

  const entry = payload?.[`ISBN:${isbnCode}`];
  if (!entry) return null;

  const authors = Array.isArray(entry.authors)
    ? (entry.authors as Array<{ name?: string }>).map((a) => a.name).filter((n): n is string => Boolean(n))
    : undefined;
  const publishers = Array.isArray(entry.publishers)
    ? (entry.publishers as Array<{ name?: string }>)
        .map((p) => p.name)
        .filter((n): n is string => Boolean(n))
    : undefined;
  const subjects = Array.isArray(entry.subjects)
    ? (entry.subjects as Array<{ name?: string }>)
        .slice(0, 6)
        .map((s) => s.name)
        .filter((n): n is string => Boolean(n))
    : undefined;
  const cover = entry.cover as { medium?: string; small?: string; large?: string } | undefined;

  return {
    title: typeof entry.title === 'string' ? entry.title : undefined,
    authors,
    publishers,
    publishDate: typeof entry.publish_date === 'string' ? entry.publish_date : undefined,
    numberOfPages: typeof entry.number_of_pages === 'number' ? entry.number_of_pages : undefined,
    subjects,
    coverUrl: cover?.medium || cover?.small || cover?.large,
  };
}

async function lookupBarcodeOnWeb(code: string): Promise<NormalizedWikidataItem | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`"${code}"`)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MumScan/1.0; +https://mumscan.vercel.app)',
        Accept: 'text/html',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const titleMatch = html.match(/<a[^>]+class="result__a"[^>]*>([\s\S]*?)<\/a>/i);
    const snippetMatch = html.match(/<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);
    const stripTags = (s: string) =>
      s
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

    const rawTitle = titleMatch ? stripTags(titleMatch[1] ?? '') : '';
    const snippet = snippetMatch ? stripTags(snippetMatch[1] ?? '') : '';
    if (!rawTitle) return null;

    // Clean common store/site suffixes like " - FreshShop" or " | Amazon"
    const cleanTitle = rawTitle.split(/\s+[-–|]\s+/)[0]?.trim() || rawTitle;
    if (!cleanTitle || cleanTitle === code) return null;
    return {
      label: cleanTitle,
      description: snippet || `Found online for barcode ${code}`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeUpcItem(raw: Record<string, unknown>): Record<string, unknown> {
  const offers = Array.isArray(raw.offers)
    ? (raw.offers as Array<Record<string, unknown>>)
        .filter((o) => typeof o.merchant === 'string' && o.merchant.trim().length > 0)
        .slice(0, 10)
        .map((o) => ({
          merchant: String(o.merchant).trim(),
          title: typeof o.title === 'string' ? o.title.trim() : undefined,
          price: o.price,
          currency: typeof o.currency === 'string' ? o.currency.trim() : undefined,
          condition: typeof o.condition === 'string' ? o.condition.trim() : undefined,
          availability: typeof o.availability === 'string' ? o.availability.trim() : undefined,
          domain: typeof o.domain === 'string' ? o.domain.trim() : undefined,
        }))
    : undefined;

  return {
    ...raw,
    offers,
  };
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
    const uniqueVariants = Array.from(new Set([upcCandidate, ...codeVariants]));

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
      for (const candidate of uniqueVariants) {
        const upcPayload = (await fetchJsonWithTimeout(
          `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(candidate)}`,
        )) as { items?: Array<Record<string, unknown>> } | null;

        if (upcPayload?.items && upcPayload.items.length > 0) {
          return normalizeUpcItem(upcPayload.items[0]);
        }
      }
      return null;
    })();

    const fdaRequest = lookupOpenFdaByUpc(uniqueVariants).catch(() => null);
    const bookRequest = lookupOpenLibraryIsbn(primaryOpenFactsCode).catch(() => null);

    const [openFactsSettled, upcSettled, fdaDrug, bookItem] = await Promise.all([
      Promise.allSettled(openFactsRequests),
      Promise.resolve(upcRequest).catch((err) => {
        console.error('UPCitemdb lookup failed:', err);
        return null;
      }),
      fdaRequest,
      bookRequest,
    ]);

    const openFactsHits: Array<{
      sourceName: OpenFactsSourceName;
      product: Record<string, unknown>;
    }> = [];

    for (const outcome of openFactsSettled) {
      if (outcome.status === 'fulfilled' && outcome.value) {
        openFactsHits.push(outcome.value);
      }
    }

    let openFactsMatch = mergeOpenFactsHits(openFactsHits);

    let wikidataItem: NormalizedWikidataItem | null = null;
    if (!openFactsMatch && !upcSettled && !fdaDrug && !bookItem) {
      wikidataItem = await lookupWikidataGtin(uniqueVariants).catch(() => null);
      if (!wikidataItem) {
        wikidataItem = await lookupBarcodeOnWeb(rawCode).catch(() => null);
      }
    }

    // If we found a product name (e.g. from UPCitemdb or Wikidata) but have no ingredients yet,
    // search Open Beauty / Open Food / Open Products by name to pull its formula & benefits.
    const discoveredName =
      (typeof upcSettled?.title === 'string' ? upcSettled.title.trim() : '') ||
      wikidataItem?.label?.trim() ||
      '';
    const hasIngredients =
      typeof openFactsMatch?.product?.ingredients_text === 'string' &&
      openFactsMatch.product.ingredients_text.trim().length > 0;

    if (!hasIngredients && discoveredName) {
      const cleanName = discoveredName.split(/[-–|,]/)[0]?.trim() || discoveredName;
      const nameMatches = await Promise.allSettled(
        OPEN_FACTS_ENDPOINTS.slice(0, 3).map(async (ep) => {
          const res = (await fetchJsonWithTimeout(
            `${ep.origin}/cgi/search.pl?search_terms=${encodeURIComponent(cleanName)}&search_simple=1&action=process&json=1&page_size=2&fields=${OPEN_FACTS_FIELDS}`,
            4500,
          )) as { products?: Array<Record<string, unknown>> } | null;
          const hit = (res?.products ?? []).find(
            (p) => typeof p.ingredients_text === 'string' && p.ingredients_text.trim().length > 0,
          );
          return hit ? { sourceName: ep.sourceName, product: hit } : null;
        }),
      );
      const enrichedHits = nameMatches
        .filter(
          (r): r is PromiseFulfilledResult<{ sourceName: OpenFactsSourceName; product: Record<string, unknown> } | null> =>
            r.status === 'fulfilled',
        )
        .map((r) => r.value)
        .filter((v): v is { sourceName: OpenFactsSourceName; product: Record<string, unknown> } => Boolean(v));
      if (enrichedHits.length > 0) {
        openFactsMatch = mergeOpenFactsHits([
          ...(openFactsMatch ? [openFactsMatch] : []),
          ...enrichedHits,
        ]);
      }
    }

    return Response.json(
      {
        code: rawCode,
        openFactsSource: openFactsMatch?.sourceName ?? null,
        openFactsProduct: openFactsMatch?.product ?? null,
        upcItem: upcSettled ?? null,
        fdaDrug: fdaDrug ?? null,
        bookItem: bookItem ?? null,
        wikidataItem,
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
