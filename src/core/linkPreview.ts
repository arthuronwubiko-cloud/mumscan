export interface ShortLinkPreview {
  finalUrl: string;
  chain: string[];
  complete: boolean;
}

export async function previewShortLink(url: string, signal?: AbortSignal): Promise<ShortLinkPreview> {
  const res = await fetch(`/api/unshorten?url=${encodeURIComponent(url)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Could not check where this short link goes right now.');
  }
  return (await res.json()) as ShortLinkPreview;
}
