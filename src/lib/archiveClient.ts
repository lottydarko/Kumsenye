import type {
  ArchiveMp4Choice,
  ArchiveSearchResult,
  BehaviorCategoryId,
  LicenseClass,
} from '../types/danceBrain';

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';
const ARCHIVE_METADATA_URL = 'https://archive.org/metadata';
const ARCHIVE_DOWNLOAD_URL = 'https://archive.org/download';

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

interface ArchiveFileEntry {
  name?: string;
  format?: string;
  size?: string | number;
}

/**
 * Looks up item metadata on archive.org and selects the smallest adequate MP4
 * (preferring the archive's `.ia.mp4` derivative).
 */
export async function pickSmallestAdequateMp4(
  identifier: string,
  signal?: AbortSignal
): Promise<ArchiveMp4Choice> {
  const metaUrl = `${ARCHIVE_METADATA_URL}/${encodeURIComponent(identifier)}`;
  const res = await fetch(metaUrl, { signal });
  if (!res.ok) {
    throw new ArchiveHttpError(
      `Archive metadata returned HTTP ${res.status} for ${identifier}.`,
      res.status
    );
  }
  const meta = (await res.json()) as { files?: ArchiveFileEntry[] };
  const files = meta?.files ?? [];

  const mp4s: ArchiveMp4Choice[] = [];
  for (const f of files) {
    const name = typeof f.name === 'string' ? f.name : '';
    if (!name || !/\.mp4$/i.test(name)) continue;
    // Skip tiny preview thumbnails or non-video files
    const sizeBytes = Number(f.size ?? 0) || 0;
    if (sizeBytes > 0 && sizeBytes < 120_000) continue;
    const isIaMp4 = /\.ia\.mp4$/i.test(name);
    const encodedPath = name
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    mp4s.push({
      name,
      url: `${ARCHIVE_DOWNLOAD_URL}/${encodeURIComponent(identifier)}/${encodedPath}`,
      sizeBytes,
      format: String(f.format ?? 'MP4'),
      isIaMp4,
    });
  }

  if (mp4s.length === 0) {
    throw new Error('No playable MP4 derivative found in this Archive item.');
  }

  // Prefer .ia.mp4 derivatives; within each tier choose smallest adequate file
  mp4s.sort((a, b) => {
    if (a.isIaMp4 !== b.isIaMp4) return a.isIaMp4 ? -1 : 1;
    const sa = a.sizeBytes > 0 ? a.sizeBytes : Number.MAX_SAFE_INTEGER;
    const sb = b.sizeBytes > 0 ? b.sizeBytes : Number.MAX_SAFE_INTEGER;
    return sa - sb;
  });

  return mp4s[0];
}

// Module-level single-download lock so we NEVER parallel-hammer archive.org
let activeDownload = false;

export function isArchiveDownloadActive(): boolean {
  return activeDownload;
}

/**
 * Streams ONE Archive.org MP4 into a browser Blob with live byte progress.
 * Enforces a hard single-download mutex.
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
  try {
    const res = await fetch(choice.url, { signal, mode: 'cors' });
    if (!res.ok) {
      throw new ArchiveHttpError(`Download failed with HTTP ${res.status}.`, res.status);
    }
    const headerLen = Number(res.headers.get('content-length') ?? 0) || choice.sizeBytes || 0;
    if (!res.body) {
      const blob = await res.blob();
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
