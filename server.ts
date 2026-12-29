import express from 'express';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ARCHIVE_HOST_RE = /^([a-z0-9-]+\.)*archive\.org$/i;
const MAX_REDIRECT_HOPS = 3;

function validateArchiveMediaUrl(raw: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '443') return null;
  if (!ARCHIVE_HOST_RE.test(parsed.hostname)) return null;
  // Only proxy actual MP4 media derivatives
  if (!/\.mp4$/i.test(parsed.pathname)) return null;
  return parsed;
}

async function fetchArchiveWithSafeRedirects(
  initialUrl: URL,
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const headers: Record<string, string> = {
      'User-Agent': 'KumsenyeStudio/1.0 (+public-domain-archive-loader)',
    };
    if (rangeHeader) headers.Range = rangeHeader;

    const upstream = await fetch(currentUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    });

    if (
      upstream.status >= 300 &&
      upstream.status < 400 &&
      upstream.headers.has('location')
    ) {
      const loc = upstream.headers.get('location') ?? '';
      let nextUrl: URL;
      try {
        nextUrl = new URL(loc, currentUrl);
      } catch {
        throw new Error('Archive mirror returned an invalid redirect location.');
      }
      const validated = validateArchiveMediaUrl(nextUrl.toString());
      if (!validated) {
        throw new Error(`Blocked redirect to disallowed host: ${nextUrl.hostname}`);
      }
      currentUrl = validated;
      continue;
    }

    return upstream;
  }
  throw new Error('Too many redirects from Archive mirror.');
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  // Serve installed @mediapipe/tasks-vision WASM files locally (matches package.json version exactly)
  const mediapipeWasmDir = path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  if (fs.existsSync(mediapipeWasmDir)) {
    app.use(
      '/mediapipe/wasm',
      express.static(mediapipeWasmDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          }
        },
      })
    );
  }

  // Same-origin streaming proxy for public-domain Archive.org MP4 media bytes.
  // Bypasses mirror hosts that omit Access-Control-Allow-Origin while strictly
  // confining fetches to HTTPS *.archive.org/*.mp4 URLs.
  const handleIaMedia = async (req: express.Request, res: express.Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const validated = validateArchiveMediaUrl(rawUrl);
    if (!validated) {
      res.status(400).json({
        error: 'Only HTTPS *.archive.org *.mp4 media URLs are permitted.',
      });
      return;
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    req.on('close', onClose);

    try {
      const rangeHeader =
        typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const upstream = await fetchArchiveWithSafeRedirects(
        validated,
        rangeHeader,
        controller.signal
      );

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `Archive mirror returned HTTP ${upstream.status}${upstream.statusText ? ` ${upstream.statusText}` : ''}.`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        res.status(502).json({
          error: `Archive mirror returned unexpected ${contentType.split(';')[0]} instead of video bytes.`,
        });
        return;
      }

      if (req.method === 'GET' && (!upstream.body || upstream.headers.get('content-length') === '0')) {
        controller.abort();
        res.status(502).json({
          error: 'Archive mirror returned an empty 0-byte response.',
        });
        return;
      }

      const rawCt = upstream.headers.get('content-type') ?? '';
      const resolvedCt =
        !rawCt || /octet-stream/i.test(rawCt) ? 'video/mp4' : rawCt;
      res.status(upstream.status);
      res.setHeader('Content-Type', resolvedCt);
      res.setHeader('Cache-Control', 'no-store');
      // Always advertise byte-range support so Chrome HTMLMediaElement seeks cleanly
      res.setHeader('Accept-Ranges', 'bytes');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (req.method === 'HEAD' || !upstream.body) {
        controller.abort();
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as Parameters<typeof Readable.fromWeb>[0]
      );
      nodeStream.on('error', (err) => {
        if (!res.headersSent) {
          res.status(502).json({ error: `Archive stream failed: ${err.message}` });
        } else {
          res.destroy(err);
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Upstream Archive mirror error.';
      if (!res.headersSent) {
        res.status(502).json({ error: msg });
      } else {
        res.end();
      }
    } finally {
      req.off('close', onClose);
    }
  };
  app.get('/api/ia-media', handleIaMedia);
  app.head('/api/ia-media', handleIaMedia);

  const IA_IDENTIFIER_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

  interface IaMetadataFile {
    name?: string;
    format?: string;
    size?: string | number;
  }

  interface IaResolvedChoice {
    identifier: string;
    name: string;
    url: string;
    sizeBytes: number;
    format: string;
    isIaMp4: boolean;
  }

  async function resolveArchiveMp4Choices(
    identifier: string,
    signal: AbortSignal
  ): Promise<{ choices: IaResolvedChoice[] }> {
    const metaUrl = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
    const metaRes = await fetch(metaUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'KumsenyeStudio/1.0 (+public-domain-archive-loader)',
      },
      signal,
    });
    if (!metaRes.ok) {
      const err = new Error(
        `Archive metadata returned HTTP ${metaRes.status} for ${identifier}.`
      ) as Error & { status?: number };
      err.status = metaRes.status;
      throw err;
    }
    const metaCt = (metaRes.headers.get('content-type') ?? '').toLowerCase();
    if (metaCt.includes('text/html')) {
      const err = new Error(
        `Archive metadata temporarily returned HTML instead of JSON for ${identifier} (rate limit or maintenance).`
      ) as Error & { status?: number };
      err.status = 503;
      throw err;
    }
    const meta = (await metaRes.json()) as {
      server?: string;
      dir?: string;
      workable_servers?: string[];
      files?: IaMetadataFile[];
    };
    const files = Array.isArray(meta?.files) ? meta.files : [];
    const serverRaw =
      (typeof meta?.server === 'string' && meta.server.trim()) ||
      (Array.isArray(meta?.workable_servers) &&
      typeof meta.workable_servers[0] === 'string'
        ? meta.workable_servers[0].trim()
        : '');
    const server = serverRaw.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const dirRaw = typeof meta?.dir === 'string' ? meta.dir.trim() : '';
    const dir = dirRaw ? `/${dirRaw.replace(/^\/+|\/+$/g, '')}` : '';
    const mirrorBase = server && dir ? `https://${server}${dir}` : null;

    const choices: IaResolvedChoice[] = [];
    for (const f of files) {
      const name = typeof f?.name === 'string' ? f.name : '';
      if (!name || !/\.mp4$/i.test(name)) continue;
      if (name.includes('..') || name.startsWith('/') || name.includes('\\')) continue;
      const sizeBytes = Number(f.size ?? 0) || 0;
      if (sizeBytes > 0 && sizeBytes < 120_000) continue;
      const isIaMp4 = /\.ia\.mp4$/i.test(name);
      const encodedPath = name
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      const candidateUrl = mirrorBase
        ? `${mirrorBase}/${encodedPath}`
        : `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`;
      if (!validateArchiveMediaUrl(candidateUrl)) continue;
      choices.push({
        identifier,
        name,
        url: candidateUrl,
        sizeBytes,
        format: String(f.format ?? 'MP4'),
        isIaMp4,
      });
    }

    const exactIaName = `${identifier.toLowerCase()}.ia.mp4`;
    choices.sort((a, b) => {
      const aExact = a.name.toLowerCase() === exactIaName;
      const bExact = b.name.toLowerCase() === exactIaName;
      if (aExact !== bExact) return aExact ? -1 : 1;
      if (a.isIaMp4 !== b.isIaMp4) return a.isIaMp4 ? -1 : 1;
      const sa = a.sizeBytes > 0 ? a.sizeBytes : Number.MAX_SAFE_INTEGER;
      const sb = b.sizeBytes > 0 ? b.sizeBytes : Number.MAX_SAFE_INTEGER;
      return sa - sb;
    });

    return { choices };
  }

  // Server-side Archive metadata resolver so the grab path never fetches archive.org directly.
  app.get('/api/ia-meta/:identifier', async (req, res) => {
    const identifier = String(req.params.identifier ?? '').trim();
    if (!IA_IDENTIFIER_RE.test(identifier)) {
      res.status(400).json({ error: 'Invalid Archive.org identifier.' });
      return;
    }
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    req.on('close', onClose);
    try {
      const { choices } = await resolveArchiveMp4Choices(identifier, controller.signal);
      if (choices.length === 0) {
        res.status(404).json({
          error: `No playable MP4 derivative found in Archive item ${identifier}.`,
        });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ choice: choices[0], choices });
    } catch (err) {
      if (controller.signal.aborted) return;
      const status = (err as { status?: number })?.status;
      const httpStatus = status && status >= 400 && status < 600 ? status : 502;
      const msg = err instanceof Error ? err.message : 'Archive metadata lookup failed.';
      res.status(httpStatus).json({ error: msg });
    } finally {
      req.off('close', onClose);
    }
  });

  // Track active full (non-Range) GET downloads per client so only one runs at a time per client.
  // HTTP Range requests and HEAD probes are exempt so HTMLMediaElement seeking never self-blocks.
  const activeClientDownloads = new Set<string>();
  const getClientKey = (req: express.Request): string => {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
    return req.ip || req.socket.remoteAddress || 'local';
  };

  // Grab Fix Amendment endpoint: GET/HEAD /api/ia/<identifier>/<filename>
  // Resolves metadata server-side, prefers <identifier>.ia.mp4 else smallest .mp4,
  // follows redirects server-side, supports HTTP Range, and returns JSON errors.
  const handleIaByIdentifier = async (req: express.Request, res: express.Response) => {
    const match = /^\/api\/ia\/([^/]+)\/(.+)$/.exec(req.path);
    if (!match) {
      res.status(400).json({ error: 'Expected /api/ia/<identifier>/<filename>.' });
      return;
    }
    let identifier: string;
    let requestedFile: string;
    try {
      identifier = decodeURIComponent(match[1]).trim();
      requestedFile = decodeURIComponent(match[2]).trim();
    } catch {
      res.status(400).json({ error: 'Malformed URL encoding in Archive path.' });
      return;
    }
    if (!IA_IDENTIFIER_RE.test(identifier)) {
      res.status(400).json({ error: 'Invalid Archive.org identifier.' });
      return;
    }
    if (
      !requestedFile ||
      requestedFile.includes('..') ||
      requestedFile.startsWith('/') ||
      requestedFile.includes('\\') ||
      !/\.mp4$/i.test(requestedFile)
    ) {
      res.status(400).json({ error: 'Only safe .mp4 filenames are permitted.' });
      return;
    }

    const rangeHeader =
      typeof req.headers.range === 'string' ? req.headers.range : undefined;
    const shouldLockClient = req.method === 'GET' && !rangeHeader;
    const clientKey = getClientKey(req);
    if (shouldLockClient) {
      if (activeClientDownloads.has(clientKey)) {
        res.status(429).json({
          error: 'One Archive download at a time per client — wait for the current /api/ia download to finish.',
        });
        return;
      }
      activeClientDownloads.add(clientKey);
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    req.on('close', onClose);

    try {
      const { choices } = await resolveArchiveMp4Choices(identifier, controller.signal);
      if (choices.length === 0) {
        res.status(404).json({
          error: `No playable MP4 derivative found in Archive item ${identifier}.`,
        });
        return;
      }
      const exact = choices.find((c) => c.name === requestedFile);
      const preferred =
        choices.find((c) => c.name.toLowerCase() === `${identifier.toLowerCase()}.ia.mp4`) ??
        choices[0];
      const chosen = exact ?? preferred;
      const validated = validateArchiveMediaUrl(chosen.url);
      if (!validated) {
        res.status(502).json({ error: 'Resolved Archive mirror URL failed validation.' });
        return;
      }

      const upstream = await fetchArchiveWithSafeRedirects(
        validated,
        rangeHeader,
        controller.signal
      );

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `Archive mirror returned HTTP ${upstream.status}${upstream.statusText ? ` ${upstream.statusText}` : ''} for ${identifier}/${chosen.name}.`,
        });
        return;
      }

      const contentType = (upstream.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        res.status(502).json({
          error: `Archive mirror returned unexpected ${contentType.split(';')[0]} instead of video bytes.`,
        });
        return;
      }

      if (req.method === 'GET' && (!upstream.body || upstream.headers.get('content-length') === '0')) {
        controller.abort();
        res.status(502).json({
          error: `Archive mirror returned an empty 0-byte response for ${identifier}/${chosen.name}.`,
        });
        return;
      }

      const rawCt = upstream.headers.get('content-type') ?? '';
      const resolvedCt =
        !rawCt || /octet-stream/i.test(rawCt) ? 'video/mp4' : rawCt;
      res.status(upstream.status);
      res.setHeader('Content-Type', resolvedCt);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Accept-Ranges', 'bytes');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (req.method === 'HEAD' || !upstream.body) {
        controller.abort();
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as Parameters<typeof Readable.fromWeb>[0]
      );
      await new Promise<void>((resolve) => {
        const cleanup = () => {
          resolve();
        };
        nodeStream.on('end', cleanup);
        nodeStream.on('error', (err) => {
          if (!res.headersSent) {
            res.status(502).json({ error: `Archive stream failed: ${err.message}` });
          } else {
            res.destroy(err);
          }
          cleanup();
        });
        res.on('close', cleanup);
        nodeStream.pipe(res);
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const status = (err as { status?: number })?.status;
      const httpStatus = status && status >= 400 && status < 600 ? status : 502;
      const msg = err instanceof Error ? err.message : 'Upstream Archive mirror error.';
      if (!res.headersSent) {
        res.status(httpStatus).json({ error: msg });
      } else {
        res.end();
      }
    } finally {
      req.off('close', onClose);
      if (shouldLockClient) {
        activeClientDownloads.delete(clientKey);
      }
    }
  };
  app.get(/^\/api\/ia\/[^/]+\/.+$/, handleIaByIdentifier);
  app.head(/^\/api\/ia\/[^/]+\/.+$/, handleIaByIdentifier);

  // Serve real studio assets from /engine/ (read-only, skips missing files cleanly)
  const engineDir = path.resolve(__dirname, 'engine');
  app.use('/engine', express.static(engineDir));

  interface StudioAssetEntry {
    id: string;
    name: string;
    category: 'characters' | 'props' | 'sets' | 'city';
    format: 'glb' | 'gltf' | 'fbx' | 'vsplat';
    url: string;
    downloadUrl: string;
    sizeBytes: number;
    relPath: string;
    hasMissingTextures: boolean;
    sourceNote: string;
  }

  function classifyEngineAsset(relPath: string): {
    category: 'characters' | 'props' | 'sets' | 'city';
    sourceNote: string;
  } {
    const lower = relPath.toLowerCase();
    if (
      lower.includes('road_barrier') ||
      lower.includes('fire_hydrant') ||
      lower.includes('street_seating') ||
      lower.includes('covered_car')
    ) {
      return { category: 'city', sourceNote: 'CC0 City street kit asset' };
    }
    if (
      lower.includes('lotty') ||
      lower.includes('pack-arkit') ||
      lower.includes('formation-') ||
      lower.includes('heads/')
    ) {
      return { category: 'characters', sourceNote: 'Studio character / head asset' };
    }
    if (lower.includes('set') || lower.includes('room') || lower.includes('dome') || lower.includes('house')) {
      return { category: 'sets', sourceNote: 'Studio stage set' };
    }
    return { category: 'props', sourceNote: 'CC0 / Studio prop asset' };
  }

  function detectMissingGltfTextures(absPath: string): boolean {
    if (!/\.gltf$/i.test(absPath)) return false;
    try {
      const raw = fs.readFileSync(absPath, 'utf-8');
      const parsed = JSON.parse(raw) as { images?: { uri?: string }[] };
      const dir = path.dirname(absPath);
      for (const img of parsed.images ?? []) {
        if (!img?.uri || /^data:|^https?:\/\//i.test(img.uri)) continue;
        const target = path.resolve(dir, img.uri);
        if (!fs.existsSync(target)) return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function scanEngineAssets(dir: string, acc: StudioAssetEntry[] = []): StudioAssetEntry[] {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return acc;
    }
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === 'vendor') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        scanEngineAssets(full, acc);
      } else if (/\.(glb|gltf|fbx|vsplat)$/i.test(ent.name)) {
        const relPath = path.relative(engineDir, full).split(path.sep).join('/');
        const ext = path.extname(ent.name).slice(1).toLowerCase() as StudioAssetEntry['format'];
        let sizeBytes = 0;
        try {
          sizeBytes = fs.statSync(full).size;
        } catch {
          sizeBytes = 0;
        }
        const { category, sourceNote } = classifyEngineAsset(relPath);
        const rawBase = path.basename(ent.name, path.extname(ent.name)).replace(/_1k$/i, '');
        const cleanName = rawBase
          .replace(/^formation-/, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (m) => m.toUpperCase());
        const encodedRel = relPath
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        acc.push({
          id: `engine:${relPath}`,
          name: cleanName,
          category,
          format: ext,
          url: `/engine/${encodedRel}`,
          downloadUrl: `/api/download-asset?path=${encodeURIComponent(relPath)}`,
          sizeBytes,
          relPath,
          hasMissingTextures: detectMissingGltfTextures(full),
          sourceNote,
        });
      }
    }
    return acc;
  }

  app.get('/api/assets', (_req, res) => {
    try {
      const assets = scanEngineAssets(engineDir).sort((a, b) =>
        a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({ assets, count: assets.length });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to scan engine assets.',
      });
    }
  });

  app.get('/api/download-asset', (req, res) => {
    const raw = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!raw || raw.includes('..') || raw.startsWith('/') || raw.includes('\\')) {
      res.status(400).json({ error: 'Invalid asset path.' });
      return;
    }
    const target = path.resolve(engineDir, raw);
    if (!target.startsWith(engineDir + path.sep) || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }
    if (!/\.(glb|gltf|fbx|vsplat)$/i.test(target)) {
      res.status(400).json({ error: 'Unsupported download type.' });
      return;
    }
    res.download(target, path.basename(target));
  });

  // Permanent project upload storage (storage/uploads/) — no stock models returned
  const uploadsDir = path.resolve(__dirname, 'storage', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const UPLOAD_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/;
  const ALLOWED_UPLOAD_EXT_RE = /^(glb|gltf|fbx|zip)$/i;

  interface StoredUploadMeta {
    id: string;
    name: string;
    originalFileName: string;
    category: 'characters' | 'props' | 'sets' | 'city';
    format: 'glb' | 'gltf' | 'fbx';
    sizeBytes: number;
    uploadedAt: string;
    thumbnailDataUrl?: string | null;
    boneCount?: number;
    morphCount?: number;
    animationNames?: string[];
    notes?: string;
    hasMissingTextures?: boolean;
    fileExt: string;
  }

  function safeMetaPath(id: string): string | null {
    if (!UPLOAD_ID_RE.test(id)) return null;
    const p = path.resolve(uploadsDir, `${id}.meta.json`);
    return p.startsWith(uploadsDir + path.sep) ? p : null;
  }

  function safeDataPath(id: string, ext: string): string | null {
    if (!UPLOAD_ID_RE.test(id) || !ALLOWED_UPLOAD_EXT_RE.test(ext)) return null;
    const p = path.resolve(uploadsDir, `${id}.${ext.toLowerCase()}`);
    return p.startsWith(uploadsDir + path.sep) ? p : null;
  }

  app.get('/api/uploads', (_req, res) => {
    try {
      const files = fs.readdirSync(uploadsDir).filter((f) => f.endsWith('.meta.json'));
      const items: StoredUploadMeta[] = [];
      for (const f of files) {
        try {
          const raw = fs.readFileSync(path.join(uploadsDir, f), 'utf-8');
          const parsed = JSON.parse(raw) as StoredUploadMeta;
          if (!parsed?.id || !UPLOAD_ID_RE.test(parsed.id)) continue;
          const dataPath = safeDataPath(parsed.id, parsed.fileExt || parsed.format);
          if (!dataPath || !fs.existsSync(dataPath)) continue;
          items.push(parsed);
        } catch {
          // Skip corrupt metadata record
        }
      }
      items.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ uploads: items });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list uploads.',
      });
    }
  });

  app.post(
    '/api/uploads',
    express.raw({ type: ['application/octet-stream', 'model/*', 'application/zip'], limit: '200mb' }),
    (req, res) => {
      try {
        const metaHeader = req.headers['x-upload-meta'];
        if (typeof metaHeader !== 'string' || !metaHeader) {
          res.status(400).json({ error: 'Missing x-upload-meta header.' });
          return;
        }
        const meta = JSON.parse(Buffer.from(metaHeader, 'base64').toString('utf-8')) as Partial<StoredUploadMeta>;
        const id = typeof meta.id === 'string' ? meta.id.trim() : '';
        const ext = (meta.fileExt || meta.format || '').toLowerCase().replace(/^\./, '');
        if (!UPLOAD_ID_RE.test(id) || !ALLOWED_UPLOAD_EXT_RE.test(ext)) {
          res.status(400).json({ error: 'Invalid upload id or unsupported file format.' });
          return;
        }
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Empty upload body.' });
          return;
        }
        const dataPath = safeDataPath(id, ext);
        const metaPath = safeMetaPath(id);
        if (!dataPath || !metaPath) {
          res.status(400).json({ error: 'Invalid storage path.' });
          return;
        }
        const cat =
          meta.category === 'characters' ||
          meta.category === 'props' ||
          meta.category === 'sets' ||
          meta.category === 'city'
            ? meta.category
            : 'props';
        const fmt = ext === 'fbx' ? 'fbx' : ext === 'gltf' ? 'gltf' : 'glb';
        const record: StoredUploadMeta = {
          id,
          name: String(meta.name || id).slice(0, 140),
          originalFileName: path.basename(String(meta.originalFileName || `${id}.${ext}`)).slice(0, 200),
          category: cat,
          format: fmt,
          sizeBytes: body.length,
          uploadedAt: typeof meta.uploadedAt === 'string' ? meta.uploadedAt : new Date().toISOString(),
          thumbnailDataUrl:
            typeof meta.thumbnailDataUrl === 'string' && meta.thumbnailDataUrl.startsWith('data:image/')
              ? meta.thumbnailDataUrl
              : null,
          boneCount: typeof meta.boneCount === 'number' ? meta.boneCount : undefined,
          morphCount: typeof meta.morphCount === 'number' ? meta.morphCount : undefined,
          animationNames: Array.isArray(meta.animationNames)
            ? meta.animationNames.map((n) => String(n).slice(0, 100)).slice(0, 64)
            : undefined,
          notes: typeof meta.notes === 'string' ? meta.notes.slice(0, 400) : undefined,
          hasMissingTextures: Boolean(meta.hasMissingTextures),
          fileExt: ext,
        };
        const tmpData = `${dataPath}.tmp`;
        const tmpMeta = `${metaPath}.tmp`;
        fs.writeFileSync(tmpData, body);
        fs.renameSync(tmpData, dataPath);
        fs.writeFileSync(tmpMeta, JSON.stringify(record, null, 2), 'utf-8');
        fs.renameSync(tmpMeta, metaPath);
        res.status(201).json({ upload: record });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to save upload.',
        });
      }
    }
  );

  app.get('/api/uploads/:id/file', (req, res) => {
    const id = String(req.params.id || '').trim();
    const metaPath = safeMetaPath(id);
    if (!metaPath || !fs.existsSync(metaPath)) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as StoredUploadMeta;
      const dataPath = safeDataPath(id, meta.fileExt || meta.format);
      if (!dataPath || !fs.existsSync(dataPath)) {
        res.status(404).json({ error: 'Upload binary missing.' });
        return;
      }
      if (req.query.download === '1') {
        res.download(dataPath, meta.originalFileName || `${meta.name}.${meta.format}`);
        return;
      }
      const mime =
        meta.format === 'glb'
          ? 'model/gltf-binary'
          : meta.format === 'gltf'
            ? 'model/gltf+json'
            : 'application/octet-stream';
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
      res.sendFile(dataPath);
    } catch {
      res.status(500).json({ error: 'Failed to serve upload.' });
    }
  });

  app.patch('/api/uploads/:id', express.json({ limit: '2mb' }), (req, res) => {
    const id = String(req.params.id || '').trim();
    const metaPath = safeMetaPath(id);
    if (!metaPath || !fs.existsSync(metaPath)) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }
    try {
      const existing = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as StoredUploadMeta;
      const patch = (req.body || {}) as Partial<StoredUploadMeta>;
      const updated: StoredUploadMeta = {
        ...existing,
        ...(typeof patch.name === 'string' && patch.name.trim() ? { name: patch.name.trim().slice(0, 140) } : {}),
        ...(patch.category === 'characters' ||
        patch.category === 'props' ||
        patch.category === 'sets' ||
        patch.category === 'city'
          ? { category: patch.category }
          : {}),
        ...(patch.thumbnailDataUrl === null ||
        (typeof patch.thumbnailDataUrl === 'string' && patch.thumbnailDataUrl.startsWith('data:image/'))
          ? { thumbnailDataUrl: patch.thumbnailDataUrl }
          : {}),
        ...(typeof patch.boneCount === 'number' ? { boneCount: patch.boneCount } : {}),
        ...(typeof patch.morphCount === 'number' ? { morphCount: patch.morphCount } : {}),
        ...(Array.isArray(patch.animationNames)
          ? { animationNames: patch.animationNames.map((n) => String(n).slice(0, 100)).slice(0, 64) }
          : {}),
        ...(typeof patch.notes === 'string' ? { notes: patch.notes.slice(0, 400) } : {}),
        ...(typeof patch.hasMissingTextures === 'boolean'
          ? { hasMissingTextures: patch.hasMissingTextures }
          : {}),
      };
      const tmpMeta = `${metaPath}.tmp`;
      fs.writeFileSync(tmpMeta, JSON.stringify(updated, null, 2), 'utf-8');
      fs.renameSync(tmpMeta, metaPath);
      res.json({ upload: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update upload metadata.' });
    }
  });

  app.delete('/api/uploads/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const metaPath = safeMetaPath(id);
    if (!metaPath || !fs.existsSync(metaPath)) {
      res.status(404).json({ error: 'Upload not found.' });
      return;
    }
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as StoredUploadMeta;
      const dataPath = safeDataPath(id, meta.fileExt || meta.format);
      if (dataPath && fs.existsSync(dataPath)) fs.unlinkSync(dataPath);
      fs.unlinkSync(metaPath);
      res.json({ deleted: true, id });
    } catch {
      res.status(500).json({ error: 'Failed to delete upload.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kumsenye server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
