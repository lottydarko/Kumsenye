import JSZip from 'jszip';
import type {
  RigLibraryEntry,
  StageCameraShot,
  StudioAssetCategory,
  StudioLightingPreset,
  StudioSetId,
  TimelineScene,
  UploadedModelRecord,
} from '../types/kumsenye';

const DB_NAME = 'kumsenye_project_uploads_v1';
const DB_VERSION = 1;
const META_STORE = 'meta';
const BIN_STORE = 'binaries';
const EXTRA_STORE = 'extras'; // optional .bin / texture maps from unzipped .gltf

export interface AuxiliaryFileEntry {
  relPath: string;
  mimeType: string;
  buffer: ArrayBuffer;
}

export interface ProjectZipState {
  scene: TimelineScene;
  rigs: RigLibraryEntry[];
  shots: StageCameraShot[];
  activeSet: StudioSetId;
  activeLighting: StudioLightingPreset;
  landmarkOverrides?: Record<string, unknown>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(BIN_STORE)) db.createObjectStore(BIN_STORE);
      if (!db.objectStoreNames.contains(EXTRA_STORE)) db.createObjectStore(EXTRA_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open IndexedDB upload store.'));
  });
}

function makeUploadId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'model';
  const rand = Math.random().toString(36).slice(2, 7);
  return `${slug}-${Date.now().toString(36)}-${rand}`;
}

export function guessAssetCategory(fileName: string): StudioAssetCategory {
  const lower = fileName.toLowerCase();
  if (
    lower.includes('city') ||
    lower.includes('building') ||
    lower.includes('street') ||
    lower.includes('road') ||
    lower.includes('block') ||
    lower.includes('alley') ||
    lower.includes('hydrant') ||
    lower.includes('barrier')
  ) {
    return 'city';
  }
  if (
    lower.includes('set') ||
    lower.includes('room') ||
    lower.includes('dome') ||
    lower.includes('terrarium') ||
    lower.includes('house') ||
    lower.includes('tunnel') ||
    lower.includes('koala') ||
    lower.includes('interior') ||
    lower.includes('diner')
  ) {
    return 'sets';
  }
  if (
    lower.includes('char') ||
    lower.includes('face') ||
    lower.includes('head') ||
    lower.includes('rig') ||
    lower.includes('body') ||
    lower.includes('person') ||
    lower.includes('human') ||
    lower.includes('joe') ||
    lower.includes('mary') ||
    lower.includes('precilia') ||
    lower.includes('beggar') ||
    lower.includes('cashier') ||
    lower.includes('effel') ||
    lower.includes('andelise') ||
    lower.includes('salem') ||
    lower.includes('kid') ||
    lower.includes('woman') ||
    lower.includes('child') ||
    lower.includes('puppet')
  ) {
    return 'characters';
  }
  return 'props';
}

function encodeMetaHeader(obj: Record<string, unknown>): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function inferMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  return 'application/octet-stream';
}

async function idbPutRecord(
  record: UploadedModelRecord,
  buffer: ArrayBuffer,
  extras?: AuxiliaryFileEntry[]
): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, BIN_STORE, EXTRA_STORE], 'readwrite');
      tx.objectStore(META_STORE).put(record);
      tx.objectStore(BIN_STORE).put(buffer.slice(0), record.id);
      if (extras && extras.length > 0) {
        tx.objectStore(EXTRA_STORE).put(extras, record.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to write model to IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

async function idbPatchMeta(id: string, patch: Partial<UploadedModelRecord>): Promise<UploadedModelRecord | null> {
  const db = await openDb();
  try {
    return await new Promise<UploadedModelRecord | null>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      const store = tx.objectStore(META_STORE);
      const getReq = store.get(id);
      let updated: UploadedModelRecord | null = null;
      getReq.onsuccess = () => {
        const cur = getReq.result as UploadedModelRecord | undefined;
        if (!cur) return;
        updated = { ...cur, ...patch, id };
        store.put(updated);
      };
      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => reject(tx.error ?? new Error('Failed to update metadata in IndexedDB.'));
    });
  } finally {
    db.close();
  }
}

async function idbDeleteRecord(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([META_STORE, BIN_STORE, EXTRA_STORE], 'readwrite');
      tx.objectStore(META_STORE).delete(id);
      tx.objectStore(BIN_STORE).delete(id);
      tx.objectStore(EXTRA_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

async function idbGetAllMeta(): Promise<UploadedModelRecord[]> {
  const db = await openDb();
  try {
    return await new Promise<UploadedModelRecord[]>((resolve) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as UploadedModelRecord[]) : []);
      req.onerror = () => resolve([]);
    });
  } finally {
    db.close();
  }
}

export async function getStoredModelBinary(
  id: string
): Promise<{ buffer: ArrayBuffer; extras: AuxiliaryFileEntry[]; format?: string } | null> {
  // Check IndexedDB first (instant, works offline)
  try {
    const db = await openDb();
    const res = await new Promise<{ buffer: ArrayBuffer | null; extras: AuxiliaryFileEntry[]; meta?: UploadedModelRecord }>((resolve) => {
      const tx = db.transaction([BIN_STORE, EXTRA_STORE, META_STORE], 'readonly');
      const binReq = tx.objectStore(BIN_STORE).get(id);
      const extReq = tx.objectStore(EXTRA_STORE).get(id);
      const metaReq = tx.objectStore(META_STORE).get(id);
      tx.oncomplete = () => {
        resolve({
          buffer: binReq.result instanceof ArrayBuffer ? binReq.result : null,
          extras: Array.isArray(extReq.result) ? (extReq.result as AuxiliaryFileEntry[]) : [],
          meta: metaReq.result as UploadedModelRecord | undefined,
        });
      };
      tx.onerror = () => resolve({ buffer: null, extras: [] });
    });
    db.close();
    if (res.buffer && res.buffer.byteLength > 0) {
      return { buffer: res.buffer, extras: res.extras, format: res.meta?.format };
    }
  } catch {
    // Fall through to server copy
  }

  // Fallback to permanent server storage copy
  try {
    const resp = await fetch(`/api/uploads/${encodeURIComponent(id)}/file`);
    if (!resp.ok) return null;
    const buffer = await resp.arrayBuffer();
    if (buffer.byteLength === 0) return null;
    // Cache back into IndexedDB
    try {
      const db = await openDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(BIN_STORE, 'readwrite');
        tx.objectStore(BIN_STORE).put(buffer.slice(0), id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      // ignore cache write issue
    }
    return { buffer, extras: [] };
  } catch {
    return null;
  }
}

async function pushToServer(record: UploadedModelRecord, buffer: ArrayBuffer): Promise<boolean> {
  try {
    const resp = await fetch('/api/uploads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-upload-meta': encodeMetaHeader({
          id: record.id,
          name: record.name,
          originalFileName: record.originalFileName,
          category: record.category,
          format: record.format,
          fileExt: record.format,
          uploadedAt: record.uploadedAt,
          thumbnailDataUrl: record.thumbnailDataUrl ?? null,
          boneCount: record.boneCount,
          morphCount: record.morphCount,
          animationNames: record.animationNames,
          notes: record.notes,
          hasMissingTextures: record.hasMissingTextures,
        }),
      },
      body: buffer,
    });
    return resp.ok;
  } catch {
    return false;
  }
}

/**
 * Loads ONLY lightweight metadata & thumbnails (never downloads GLB binaries until user taps).
 * Merges server disk storage and IndexedDB so uploads are never lost.
 */
export async function listUploadedModels(): Promise<UploadedModelRecord[]> {
  const byId = new Map<string, UploadedModelRecord>();

  let localList: UploadedModelRecord[] = [];
  try {
    localList = await idbGetAllMeta();
    for (const item of localList) byId.set(item.id, item);
  } catch {
    // ignore
  }

  let serverList: UploadedModelRecord[] = [];
  try {
    const resp = await fetch('/api/uploads');
    if (resp.ok) {
      const json = (await resp.json()) as { uploads?: UploadedModelRecord[] };
      serverList = Array.isArray(json.uploads) ? json.uploads : [];
      for (const s of serverList) {
        const existing = byId.get(s.id);
        if (existing) {
          byId.set(s.id, {
            ...existing,
            ...s,
            thumbnailDataUrl: existing.thumbnailDataUrl || s.thumbnailDataUrl || null,
            hasServerCopy: true,
          });
        } else {
          byId.set(s.id, { ...s, hasServerCopy: true });
          // Mirror metadata to IndexedDB (binary stays lazy until tapped!)
          try {
            const db = await openDb();
            await new Promise<void>((resolve) => {
              const tx = db.transaction(META_STORE, 'readwrite');
              tx.objectStore(META_STORE).put({ ...s, hasServerCopy: true });
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
            });
            db.close();
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // Server offline — IndexedDB list still works
  }

  return Array.from(byId.values()).sort((a, b) =>
    (b.uploadedAt || '').localeCompare(a.uploadedAt || '')
  );
}

/**
 * Saves a single .glb / .gltf / .fbx or unpacks a .zip archive into permanent project storage.
 */
export async function ingestUploadedFiles(
  files: File[],
  forcedCategory?: StudioAssetCategory
): Promise<{ added: UploadedModelRecord[]; skipped: string[] }> {
  const added: UploadedModelRecord[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.zip')) {
      try {
        const zipBuf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(zipBuf);
        const entries = Object.values(zip.files).filter((e) => !e.dir && !e.name.startsWith('__MACOSX/'));

        const modelEntries = entries.filter((e) => /\.(glb|gltf|fbx)$/i.test(e.name));
        if (modelEntries.length === 0) {
          skipped.push(`${file.name} (no .glb, .gltf, or .fbx inside zip)`);
          continue;
        }

        // Check if this is an exported Kumsenye project zip
        const projJson = zip.file('kumsenye-project.json');
        if (projJson && zip.folder('models')) {
          skipped.push(`${file.name} (use Import ZIP in top bar for full project archives)`);
          continue;
        }

        for (const entry of modelEntries) {
          const baseName = entry.name.split('/').pop() || entry.name;
          const extMatch = baseName.match(/\.(glb|gltf|fbx)$/i);
          const format = (extMatch?.[1].toLowerCase() || 'glb') as 'glb' | 'gltf' | 'fbx';
          const buffer = await entry.async('arraybuffer');

          // Bundle sibling textures / .bin for .gltf inside the same zip
          let extras: AuxiliaryFileEntry[] = [];
          if (format === 'gltf') {
            const dirPrefix = entry.name.includes('/')
              ? entry.name.slice(0, entry.name.lastIndexOf('/') + 1)
              : '';
            const sibs = entries.filter(
              (s) =>
                s.name !== entry.name &&
                (!dirPrefix || s.name.startsWith(dirPrefix)) &&
                /\.(bin|png|jpe?g|webp)$/i.test(s.name)
            );
            extras = await Promise.all(
              sibs.map(async (s) => ({
                relPath: dirPrefix ? s.name.slice(dirPrefix.length) : s.name,
                mimeType: inferMimeFromName(s.name),
                buffer: await s.async('arraybuffer'),
              }))
            );
          }

          const record: UploadedModelRecord = {
            id: makeUploadId(baseName),
            name: baseName.replace(/\.(glb|gltf|fbx)$/i, '').replace(/[-_]+/g, ' ').trim() || baseName,
            originalFileName: baseName,
            category: forcedCategory ?? guessAssetCategory(`${file.name} ${entry.name}`),
            format,
            sizeBytes: buffer.byteLength,
            uploadedAt: new Date().toISOString(),
            thumbnailDataUrl: null,
            hasMissingTextures: format === 'gltf' && extras.length === 0,
            extraFilesCount: extras.length,
          };

          await idbPutRecord(record, buffer, extras);
          const synced = await pushToServer(record, buffer);
          if (synced) {
            record.hasServerCopy = true;
            await idbPatchMeta(record.id, { hasServerCopy: true });
          }
          added.push(record);
        }
      } catch {
        skipped.push(`${file.name} (invalid zip archive)`);
      }
      continue;
    }

    const match = file.name.match(/\.(glb|gltf|fbx)$/i);
    if (!match) {
      skipped.push(`${file.name} (expected .glb, .gltf, .fbx, or .zip)`);
      continue;
    }

    const format = match[1].toLowerCase() as 'glb' | 'gltf' | 'fbx';
    const buffer = await file.arrayBuffer();
    const record: UploadedModelRecord = {
      id: makeUploadId(file.name),
      name: file.name.replace(/\.(glb|gltf|fbx)$/i, '').replace(/[-_]+/g, ' ').trim() || file.name,
      originalFileName: file.name,
      category: forcedCategory ?? guessAssetCategory(file.name),
      format,
      sizeBytes: buffer.byteLength,
      uploadedAt: new Date().toISOString(),
      thumbnailDataUrl: null,
      hasMissingTextures: format === 'gltf',
    };

    await idbPutRecord(record, buffer);
    const synced = await pushToServer(record, buffer);
    if (synced) {
      record.hasServerCopy = true;
      await idbPatchMeta(record.id, { hasServerCopy: true });
    }
    added.push(record);
  }

  return { added, skipped };
}

export async function updateUploadedModelMeta(
  id: string,
  patch: Partial<UploadedModelRecord>
): Promise<UploadedModelRecord | null> {
  const local = await idbPatchMeta(id, patch).catch(() => null);
  try {
    const resp = await fetch(`/api/uploads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { upload?: UploadedModelRecord };
      if (json.upload) return { ...local, ...json.upload, hasServerCopy: true };
    }
  } catch {
    // offline okay
  }
  return local;
}

export async function deleteUploadedModel(id: string): Promise<void> {
  await idbDeleteRecord(id);
  try {
    await fetch(`/api/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // offline okay
  }
}

export async function downloadUploadedModel(record: UploadedModelRecord): Promise<void> {
  const data = await getStoredModelBinary(record.id);
  if (!data) {
    throw new Error(`Binary for "${record.name}" is unavailable.`);
  }
  const blob = new Blob([data.buffer], { type: inferMimeFromName(record.originalFileName) });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.originalFileName || `${record.name}.${record.format}`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports ALL uploaded models, thumbnails, and timeline/stage project state as one portable .zip.
 */
export async function exportProjectZip(
  uploads: UploadedModelRecord[],
  state: ProjectZipState
): Promise<{ fileName: string; modelCount: number }> {
  const zip = new JSZip();
  const modelsFolder = zip.folder('models')!;
  const thumbsFolder = zip.folder('thumbnails')!;
  const extrasFolder = zip.folder('extras')!;

  const manifest: UploadedModelRecord[] = [];
  for (const u of uploads) {
    const bin = await getStoredModelBinary(u.id);
    if (!bin) continue;
    modelsFolder.file(`${u.id}.${u.format}`, bin.buffer);
    if (u.thumbnailDataUrl && u.thumbnailDataUrl.startsWith('data:image/')) {
      const base64 = u.thumbnailDataUrl.split(',')[1];
      if (base64) thumbsFolder.file(`${u.id}.png`, base64, { base64: true });
    }
    if (bin.extras.length > 0) {
      const mf = extrasFolder.folder(u.id)!;
      for (const ex of bin.extras) {
        mf.file(ex.relPath, ex.buffer);
      }
    }
    manifest.push({ ...u });
  }

  zip.file(
    'kumsenye-project.json',
    JSON.stringify(
      {
        app: 'kumsenye-project-archive',
        version: 1,
        exportedAt: new Date().toISOString(),
        state,
        models: manifest,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } });
  const slug = state.scene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kumsenye-project';
  const fileName = `${slug}.kumsenye.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return { fileName, modelCount: manifest.length };
}

/**
 * Restores a complete .kumsenye.zip project archive permanently into IndexedDB + server disk storage.
 */
export async function importProjectZip(file: File): Promise<{
  modelsRestored: UploadedModelRecord[];
  state: ProjectZipState | null;
}> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const projEntry = zip.file('kumsenye-project.json');
  if (!projEntry) {
    // Treat as regular model zip upload!
    const { added } = await ingestUploadedFiles([file]);
    return { modelsRestored: added, state: null };
  }

  const parsed = JSON.parse(await projEntry.async('string')) as {
    app?: string;
    state?: ProjectZipState;
    models?: UploadedModelRecord[];
  };
  const models = Array.isArray(parsed.models) ? parsed.models : [];
  const restored: UploadedModelRecord[] = [];

  for (const m of models) {
    const modelFile = zip.file(`models/${m.id}.${m.format}`);
    if (!modelFile) continue;
    const buffer = await modelFile.async('arraybuffer');

    const thumbFile = zip.file(`thumbnails/${m.id}.png`);
    let thumbUrl = m.thumbnailDataUrl ?? null;
    if (thumbFile) {
      const b64 = await thumbFile.async('base64');
      thumbUrl = `data:image/png;base64,${b64}`;
    }

    const prefix = `extras/${m.id}/`;
    const extraEntries = Object.values(zip.files).filter((e) => !e.dir && e.name.startsWith(prefix));
    const extras: AuxiliaryFileEntry[] = await Promise.all(
      extraEntries.map(async (e) => ({
        relPath: e.name.slice(prefix.length),
        mimeType: inferMimeFromName(e.name),
        buffer: await e.async('arraybuffer'),
      }))
    );

    const rec: UploadedModelRecord = {
      ...m,
      sizeBytes: buffer.byteLength,
      thumbnailDataUrl: thumbUrl,
      extraFilesCount: extras.length,
    };
    await idbPutRecord(rec, buffer, extras);
    const synced = await pushToServer(rec, buffer);
    if (synced) {
      rec.hasServerCopy = true;
      await idbPatchMeta(rec.id, { hasServerCopy: true });
    }
    restored.push(rec);
  }

  return { modelsRestored: restored, state: parsed.state ?? null };
}
