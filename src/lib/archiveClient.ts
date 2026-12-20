import type {
  ArchiveMp4Choice,
  ArchiveSearchResult,
  BehaviorCategoryId,
  LicenseClass,
} from '../types/danceBrain';

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';

export const DEFAULT_CRAWL_KEYWORDS = 'dance, aerobics, dance instruction, workout';

/** HTTP error carrying status & throttle hint so autonomous runs can back off politely. */
export class ArchiveHttpError extends Error {
  readonly status: number;
  readonly isThrottle: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ArchiveHttpError';
    this.status = status;
    this.isThrottle = status === 429 || status === 503 || status === 502 || status === 504;
  }
}

/** Known open / public-domain Internet Archive collections. */
const OPEN_COLLECTIONS = new Set([
  'prelinger',
  'prelinger_educational',
  'fedflix',
  'nationalarchives',
  'publicdomain',
  'opensource_movies',
  'community_media',
  'classic_tv',
]);

function parseDurationToSec(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
  if (typeof v === 'string' && v.trim()) return [v.trim()];
  return [];
}

function firstString(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'string' && v[0].trim()) {
    return v[0].trim();
  }
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/**
 * Strict public-domain / open-license gate.
 * Items with unclear, NC/ND-restricted, or absent license proof are listed but cannot be grabbed.
 */
export function classifyArchiveLicense(doc: {
  licenseurl?: unknown;
  rights?: unknown;
  collection?: unknown;
  subject?: unknown;
}): { licenseClass: LicenseClass; licenseNote: string; licenseRaw: string | null } {
  const licenseUrl = firstString(doc.licenseurl) ?? '';
  const rights = firstString(doc.rights) ?? '';
  const combined = `${licenseUrl} ${rights}`.toLowerCase();
  const collections = asStringArray(doc.collection).map((c) => c.toLowerCase());
  const rawDisplay = licenseUrl || rights || null;

  // Explicit restrictive / all-rights-reserved signals override collection hints
  if (
    /all rights reserved|copyrighted|no derivatives|cc-by-nc-nd|\bnc-nd\b|by-nd|not public domain|in copyright|non-?commercial only/.test(
      combined
    )
  ) {
    return {
      licenseClass: 'restricted',
      licenseNote: 'Restricted / non-open rights',
      licenseRaw: rawDisplay,
    };
  }

  // Explicit Public Domain / CC0
  if (
    /publicdomain\/zero|publicdomain\/mark|creativecommons\.org\/publicdomain|\bcc0\b|\bpublic domain\b|\bno known copyright\b/.test(
      combined
    )
  ) {
    const label = /cc0|publicdomain\/zero/.test(combined)
      ? 'CC0 Public Domain'
      : /publicdomain\/mark/.test(combined)
        ? 'Public Domain Mark'
        : 'Public Domain';
    return {
      licenseClass: 'open',
      licenseNote: label,
      licenseRaw: rawDisplay,
    };
  }

  // Explicit open Creative Commons BY / BY-SA (allow non-NC/ND or clear BY)
  if (/creativecommons\.org\/licenses\/by(-sa)?\/|cc[- ]by(-sa)?\b/.test(combined) && !/\bnc\b|\bnd\b/.test(combined)) {
    const isSa = /by-sa/.test(combined);
    return {
      licenseClass: 'open',
      licenseNote: isSa ? 'CC BY-SA (open)' : 'CC BY (open)',
      licenseRaw: rawDisplay,
    };
  }

  // Prelinger Archives is explicitly public domain / open educational stock
  if (collections.some((c) => c === 'prelinger' || c === 'prelinger_educational')) {
    return {
      licenseClass: 'open',
      licenseNote: 'Prelinger Archives (Public Domain)',
      licenseRaw: rawDisplay ?? 'Prelinger Archives',
    };
  }

  // Clearly marked federal / US gov public domain collections
  if (collections.some((c) => c === 'fedflix' || c === 'nationalarchives')) {
    return {
      licenseClass: 'open',
      licenseNote: 'US Gov / Public Domain collection',
      licenseRaw: rawDisplay ?? collections.find((c) => OPEN_COLLECTIONS.has(c)) ?? null,
    };
  }

  // Unclear license — list it honestly, do NOT offer Grab
  if (combined.includes('creativecommons.org/licenses/')) {
    return {
      licenseClass: 'unclear',
      licenseNote: 'CC license with NC/ND restriction — unclear for reuse',
      licenseRaw: rawDisplay,
    };
  }

  return {
    licenseClass: 'unclear',
    licenseNote: 'License unclear — cannot grab',
    licenseRaw: rawDisplay,
  };
}

function buildArchiveQuery(keywords: string): string {
  const parts = keywords
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const terms = parts.length > 0 ? parts : ['dance', 'aerobics'];
  const orClause = terms
    .map((t) => {
      const safe = t.replace(/["\\()]/g, '').trim();
      if (!safe) return '';
      return safe.includes(' ') ? `"${safe}"` : safe;
    })
    .filter(Boolean)
    .join(' OR ');
  return `mediatype:(movies) AND (${orClause})`;
}

export async function searchInternetArchive(
  keywords: string,
  rows = 30,
  signal?: AbortSignal,
  category?: BehaviorCategoryId
): Promise<ArchiveSearchResult[]> {
  const q = buildArchiveQuery(keywords);
  const params = new URLSearchParams();
  params.set('q', q);
  params.set('rows', String(Math.min(50, Math.max(5, rows))));
  params.set('page', '1');
  params.set('output', 'json');
  const fields = [
    'identifier',
    'title',
    'year',
    'publicdate',
    'length',
    'runtime',
    'licenseurl',
    'rights',
    'collection',
    'creator',
    'description',
  ];
  for (const f of fields) params.append('fl[]', f);
  params.append('sort[]', 'downloads desc');

  const url = `${ARCHIVE_SEARCH_URL}?${params.toString()}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new ArchiveHttpError(`Internet Archive search returned HTTP ${res.status}.`, res.status);
  }
  const json = (await res.json()) as {
    response?: { docs?: Record<string, unknown>[] };
  };
  const docs = json?.response?.docs ?? [];

  const results: ArchiveSearchResult[] = [];
  for (const doc of docs) {
    const identifier = firstString(doc.identifier);
    if (!identifier) continue;
    const title = firstString(doc.title) ?? identifier;
    const yearRaw = firstString(doc.year) ?? firstString(doc.publicdate)?.slice(0, 4) ?? null;
    const durationSec = parseDurationToSec(doc.length ?? doc.runtime);
    const { licenseClass, licenseNote, licenseRaw } = classifyArchiveLicense(doc);
    results.push({
      identifier,
      title,
      year: yearRaw,
      durationSec,
      licenseRaw,
      licenseClass,
      licenseNote,
      collections: asStringArray(doc.collection),
      creator: firstString(doc.creator),
      description: firstString(doc.description)?.slice(0, 260) ?? null,
      archiveUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
      category,
    });
  }

  // Sort open/public-domain items first so grabbable tapes are easy to scan
  results.sort((a, b) => {
    const rank = (c: LicenseClass) => (c === 'open' ? 0 : c === 'unclear' ? 1 : 2);
    return rank(a.licenseClass) - rank(b.licenseClass);
  });
  return results;
}

const SAME_ORIGIN_MEDIA_PROXY = '/api/ia-media?url=';
const SAME_ORIGIN_META_PROXY = '/api/ia-meta';
const SAME_ORIGIN_IA_ROUTE = '/api/ia';

function buildIaRoutePath(choice: ArchiveMp4Choice): string | null {
  if (!choice.identifier || !choice.name) return null;
  const encodedFile = choice.name
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${SAME_ORIGIN_IA_ROUTE}/${encodeURIComponent(choice.identifier)}/${encodedFile}`;
}

/**
 * Returns the same-origin HTTP byte-range streaming URL for an Archive.org MP4.
 * Prefers `/api/ia/<identifier>/<filename>` per the Grab Fix Amendment so no direct
 * browser fetch to archive.org occurs in the grab path.
 */
export function buildArchiveStreamUrl(choice: ArchiveMp4Choice): string {
  const iaPath = buildIaRoutePath(choice);
  if (iaPath) return iaPath;
  return `${SAME_ORIGIN_MEDIA_PROXY}${encodeURIComponent(choice.url)}`;
}

function formatRelayNetworkError(relayName: string, err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (!raw || /^failed to fetch$/i.test(raw.trim())) {
    return `${relayName} network error (relay unreachable or blocked)`;
  }
  return raw;
}

async function readBackendError(res: Response, fallback: string): Promise<string> {
  try {
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (ct.includes('application/json')) {
      const data = (await res.json()) as { error?: unknown };
      if (typeof data?.error === 'string' && data.error.trim()) {
        return data.error.trim();
      }
    }
  } catch {
    // ignore parse failure and fall back to status text
  }
  return fallback;
}

/**
 * Looks up item metadata through the Studio backend (`/api/ia-meta/:identifier`) and
 * selects the smallest adequate MP4 (preferring `<identifier>.ia.mp4` / `.ia.mp4`),
 * keeping the grab path completely free of direct browser fetches to archive.org.
 */
export async function pickSmallestAdequateMp4(
  identifier: string,
  signal?: AbortSignal
): Promise<ArchiveMp4Choice> {
  const metaUrl = `${SAME_ORIGIN_META_PROXY}/${encodeURIComponent(identifier)}`;
  let res: Response;
  try {
    res = await fetch(metaUrl, { signal });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError' || signal?.aborted) throw err;
    const raw = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Studio backend unreachable at /api/ia-meta/${identifier}${raw ? ` (${raw})` : ''}.`
    );
  }
  if (!res.ok) {
    const detail = await readBackendError(
      res,
      `Archive metadata returned HTTP ${res.status} for ${identifier}.`
    );
    throw new ArchiveHttpError(detail, res.status);
  }
  const data = (await res.json()) as { choice?: ArchiveMp4Choice };
  if (!data?.choice?.url || !data?.choice?.name) {
    throw new Error(`No playable MP4 derivative found in Archive item ${identifier}.`);
  }
  return {
    ...data.choice,
    identifier: data.choice.identifier ?? identifier,
  };
}

// Module-level single-download lock so we NEVER parallel-hammer archive.org
let activeDownload = false;

export function isArchiveDownloadActive(): boolean {
  return activeDownload;
}

/**
 * Streams ONE public-domain Archive.org MP4 into a browser Blob with live byte progress.
 * Routes strictly through this app's backend server (`/api/ia/<identifier>/<filename>`,
 * falling back to `/api/ia-media?url=...` if identifier is absent) — no direct browser
 * fetch to archive.org or third-party relays remains in the grab path.
 */
export async function downloadArchiveMp4Single(
  choice: ArchiveMp4Choice,
  onProgress: (loadedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<Blob> {
  if (activeDownload) {
    throw new Error('A download is already in progress. Wait or cancel before grabbing another tape.');
  }
  activeDownload = true;

  const targetUrl = buildArchiveStreamUrl(choice);
  const routeLabel = buildIaRoutePath(choice) ?? '/api/ia-media';

  try {
    let res: Response;
    try {
      res = await fetch(targetUrl, { signal });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || signal?.aborted) throw err;
      const detail = formatRelayNetworkError('Studio backend', err);
      throw new Error(`Studio backend unreachable at ${routeLabel}: ${detail}.`);
    }

    if (!res.ok) {
      const msg = await readBackendError(
        res,
        `${routeLabel} returned HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}.`
      );
      throw new ArchiveHttpError(msg, res.status);
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      throw new ArchiveHttpError(
        `${routeLabel} returned unexpected ${contentType.split(';')[0]} instead of video bytes.`,
        502
      );
    }

    const headerLen = Number(res.headers.get('content-length') ?? 0) || choice.sizeBytes || 0;
    if (!res.body) {
      const blob = await res.blob();
      if (blob.size === 0) {
        throw new ArchiveHttpError(`${routeLabel} returned an empty 0-byte body.`, 502);
      }
      onProgress(blob.size, blob.size);
      return blob;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress(loaded, headerLen);
      }
    }
    if (loaded === 0) {
      throw new ArchiveHttpError(`${routeLabel} returned an empty 0-byte stream.`, 502);
    }
    onProgress(loaded, headerLen || loaded);
    return new Blob(chunks as BlobPart[], { type: 'video/mp4' });
  } finally {
    activeDownload = false;
  }
}

export function formatDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return '—';
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 100) return `${mb.toFixed(0)} MB`;
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  return `${mb.toFixed(2)} MB`;
}
