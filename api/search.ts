const OPEN_FACTS_SEARCH_FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'serving_size',
  'image_front_small_url',
  'nutriscore_grade',
  'ecoscore_grade',
  'nova_group',
  'ingredients_text',
  'allergens_tags',
  'additives_tags',
  'categories_tags',
  'labels_tags',
  'stores',
  'nutriments',
].join(',');

const SEARCH_ENDPOINTS = [
  { origin: 'https://world.openfoodfacts.org', sourceName: 'Open Food Facts', pageSize: 8 },
  { origin: 'https://world.openbeautyfacts.org', sourceName: 'Open Beauty Facts', pageSize: 8 },
  { origin: 'https://world.openproductsfacts.org', sourceName: 'Open Products Facts', pageSize: 10 },
  { origin: 'https://world.openpetfoodfacts.org', sourceName: 'Open Pet Food Facts', pageSize: 4 },
] as const;

async function fetchJson(url: string, timeoutMs = 6500): Promise<unknown | null> {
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
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function pickFirstString(val: unknown): string | undefined {
  if (typeof val === 'string') return val.trim() || undefined;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim() || undefined;
  return undefined;
}

function buildFdaSearchQuery(cleanQuery: string): string {
  const words = cleanQuery
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2)
    .slice(0, 5);
  return words.join('+AND+');
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').trim();

    if (!q || q.length > 120) {
      return Response.json(
        { error: 'Expected a product search query between 1 and 120 characters.' },
        { status: 400 },
      );
    }

    const openFactsPromise = Promise.allSettled(
      SEARCH_ENDPOINTS.map(async (ep) => {
        const payload = (await fetchJson(
          `${ep.origin}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=${ep.pageSize}&fields=${OPEN_FACTS_SEARCH_FIELDS}`,
        )) as { products?: Array<Record<string, unknown>> } | null;

        return (payload?.products ?? [])
          .filter((item) => Boolean(item.product_name || item.brands))
          .map((item) => ({
            sourceName: ep.sourceName,
            product: item,
          }));
      }),
    );

    const upcSearchPromise = (async () => {
      const payload = (await fetchJson(
        `https://api.upcitemdb.com/prod/trial/search?s=${encodeURIComponent(q)}`,
      )) as { items?: Array<Record<string, unknown>> } | null;
      return (payload?.items ?? []).slice(0, 12);
    })();

    const fdaQuery = buildFdaSearchQuery(q);
    const fdaSearchPromise = fdaQuery
      ? (async () => {
          const payload = (await fetchJson(
            `https://api.fda.gov/drug/label.json?search=${fdaQuery}&limit=5`,
          )) as { results?: Array<Record<string, unknown>> } | null;

          return (payload?.results ?? []).map((label) => {
            const openfda = (label.openfda as Record<string, unknown> | undefined) ?? {};
            return {
              upc: pickFirstString(openfda.upc),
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
          });
        })()
      : Promise.resolve([]);

    const wikiSearchPromise = (async () => {
      const openSearch = (await fetchJson(
        `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=1&format=json`,
      )) as [string, string[], string[], string[]] | null;
      const topTitle = openSearch?.[1]?.[0];
      if (!topTitle) return null;

      const summary = (await fetchJson(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
      )) as { type?: string; title?: string; extract?: string; thumbnail?: { source?: string } } | null;

      if (!summary || summary.type === 'disambiguation' || !summary.extract) return null;
      return {
        title: summary.title || topTitle,
        extract: summary.extract,
        thumbnailUrl: summary.thumbnail?.source,
      };
    })();

    const wikidataPromise = (async () => {
      const data = (await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&limit=4&format=json`,
      )) as {
        search?: Array<{ id?: string; label?: string; description?: string; concepturi?: string }>;
      } | null;
      return (data?.search ?? [])
        .filter((item) => Boolean(item.label && item.description))
        .map((item) => ({
          id: item.id || '',
          label: item.label || '',
          description: item.description || '',
          url: item.concepturi || (item.id ? `https://www.wikidata.org/wiki/${item.id}` : ''),
        }));
    })();

    const ddgPromise = (async () => {
      const data = (await fetchJson(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
      )) as {
        Heading?: string;
        AbstractText?: string;
        AbstractURL?: string;
        Image?: string;
      } | null;
      if (!data?.AbstractText) return null;
      return {
        title: data.Heading || q,
        description: data.AbstractText,
        url: data.AbstractURL || '',
        imageUrl: data.Image ? (data.Image.startsWith('http') ? data.Image : `https://duckduckgo.com${data.Image}`) : undefined,
      };
    })();

    const [openFactsSettled, upcItems, fdaItems, wikiSummary, wikidataItems, webSummary] =
      await Promise.all([
        openFactsPromise,
        upcSearchPromise.catch(() => []),
        fdaSearchPromise.catch(() => []),
        wikiSearchPromise.catch(() => null),
        wikidataPromise.catch(() => []),
        ddgPromise.catch(() => null),
      ]);

    const openFactsItems = openFactsSettled.flatMap((res) =>
      res.status === 'fulfilled' ? res.value : [],
    );

    return Response.json(
      {
        query: q,
        openFactsItems,
        upcItems,
        fdaItems,
        wikiSummary,
        wikidataItems,
        webSummary,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      },
    );
  } catch (err) {
    console.error('Unhandled /api/search error:', err);
    return Response.json({ error: 'Global catalog search failed unexpectedly.' }, { status: 500 });
  }
}
