export interface BinaryAsset {
  name: string;
  buffer: ArrayBuffer;
}

const DB_NAME = 'kumsenye_stage_assets_v1';
const VSPLAT_STORE = 'vsplats';
const IDLE_STORE = 'idle';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VSPLAT_STORE)) {
        db.createObjectStore(VSPLAT_STORE);
      }
      if (!db.objectStoreNames.contains(IDLE_STORE)) {
        db.createObjectStore(IDLE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open stage asset storage'));
  });
}

export async function saveStageVSplat(castId: string, asset: BinaryAsset): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VSPLAT_STORE, 'readwrite');
      tx.objectStore(VSPLAT_STORE).put({ name: asset.name, buffer: asset.buffer.slice(0) }, castId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save vsplat'));
    });
    db.close();
  } catch {
    // Keep session usable if quota is restricted
  }
}

export async function saveStageIdle(asset: BinaryAsset): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDLE_STORE, 'readwrite');
      tx.objectStore(IDLE_STORE).put({ name: asset.name, buffer: asset.buffer.slice(0) }, 'standing-idle');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save idle clip'));
    });
    db.close();
  } catch {
    // ignore quota issues
  }
}

export async function loadAllStageAssets(): Promise<{
  vsplats: Record<string, BinaryAsset>;
  idle: BinaryAsset | null;
}> {
  try {
    const db = await openDb();
    const vsplats: Record<string, BinaryAsset> = {};
    await new Promise<void>((resolve) => {
      const tx = db.transaction(VSPLAT_STORE, 'readonly');
      const store = tx.objectStore(VSPLAT_STORE);
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();
      tx.oncomplete = () => {
        const keys = (keysReq.result ?? []) as string[];
        const vals = (valsReq.result ?? []) as BinaryAsset[];
        keys.forEach((k, i) => {
          const val = vals[i];
          if (val && val.buffer instanceof ArrayBuffer) {
            vsplats[String(k)] = val;
          }
        });
        resolve();
      };
      tx.onerror = () => resolve();
    });

    const idle = await new Promise<BinaryAsset | null>((resolve) => {
      const tx = db.transaction(IDLE_STORE, 'readonly');
      const req = tx.objectStore(IDLE_STORE).get('standing-idle');
      req.onsuccess = () => {
        const val = req.result as BinaryAsset | undefined;
        resolve(val && val.buffer instanceof ArrayBuffer ? val : null);
      };
      req.onerror = () => resolve(null);
    });

    db.close();
    return { vsplats, idle };
  } catch {
    return { vsplats: {}, idle: null };
  }
}
