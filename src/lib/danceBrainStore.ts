import type {
  ActionSequenceEntry,
  BehaviorLibraryExportFile,
  LongVideoChunkRecord,
  SavedDanceEntry,
  TrainingRoundLog,
  WorkingSegmentMeta,
} from '../types/danceBrain';

const DB_NAME = 'kumsenye_dance_brain_v1';
const DANCES_STORE = 'dances';
const LOGS_STORE = 'logs';
const SEGMENT_STORE = 'working_segment';
const SEQUENCES_STORE = 'sequences';
const LONG_CHUNKS_STORE = 'long_video_chunks';
const DB_VERSION = 3;

interface StoredSegmentRecord {
  meta: WorkingSegmentMeta;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DANCES_STORE)) {
        db.createObjectStore(DANCES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(LOGS_STORE)) {
        db.createObjectStore(LOGS_STORE, { autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(SEGMENT_STORE)) {
        db.createObjectStore(SEGMENT_STORE);
      }
      if (!db.objectStoreNames.contains(SEQUENCES_STORE)) {
        db.createObjectStore(SEQUENCES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(LONG_CHUNKS_STORE)) {
        db.createObjectStore(LONG_CHUNKS_STORE, { keyPath: ['clipId', 'chunkIndex'] });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open Dance Brain storage'));
  });
}

export async function listSavedDances(): Promise<SavedDanceEntry[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<SavedDanceEntry[]>((resolve, reject) => {
      const tx = db.transaction(DANCES_STORE, 'readonly');
      const req = tx.objectStore(DANCES_STORE).getAll();
      req.onsuccess = () => resolve((req.result as SavedDanceEntry[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to load saved dances'));
    });
    db.close();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveDanceEntry(entry: SavedDanceEntry): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DANCES_STORE, 'readwrite');
      tx.objectStore(DANCES_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save dance'));
    });
    db.close();
  } catch {
    // Keep usable if quota blocks writes
  }
}

export async function deleteDanceEntry(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DANCES_STORE, 'readwrite');
      tx.objectStore(DANCES_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete dance'));
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function appendTrainingLog(log: TrainingRoundLog): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LOGS_STORE, 'readwrite');
      tx.objectStore(LOGS_STORE).add(log);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to append training log'));
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function listTrainingLogs(): Promise<TrainingRoundLog[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<TrainingRoundLog[]>((resolve, reject) => {
      const tx = db.transaction(LOGS_STORE, 'readonly');
      const req = tx.objectStore(LOGS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as TrainingRoundLog[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read training logs'));
    });
    db.close();
    return rows.sort((a, b) => b.timestamp - a.timestamp).slice(0, 120);
  } catch {
    return [];
  }
}

/** Single working-segment slot — overwritten on new grab, discarded on Clear Segment. */
export async function saveWorkingSegment(meta: WorkingSegmentMeta, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SEGMENT_STORE, 'readwrite');
      const rec: StoredSegmentRecord = { meta, blob };
      tx.objectStore(SEGMENT_STORE).put(rec, 'current');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to cache working segment'));
    });
    db.close();
  } catch {
    // ignore quota issues
  }
}

export async function loadWorkingSegment(): Promise<StoredSegmentRecord | null> {
  try {
    const db = await openDb();
    const rec = await new Promise<StoredSegmentRecord | null>((resolve) => {
      const tx = db.transaction(SEGMENT_STORE, 'readonly');
      const req = tx.objectStore(SEGMENT_STORE).get('current');
      req.onsuccess = () => resolve((req.result as StoredSegmentRecord) ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return rec;
  } catch {
    return null;
  }
}

export async function clearWorkingSegment(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SEGMENT_STORE, 'readwrite');
      tx.objectStore(SEGMENT_STORE).delete('current');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function listSavedSequences(): Promise<ActionSequenceEntry[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<ActionSequenceEntry[]>((resolve, reject) => {
      const tx = db.transaction(SEQUENCES_STORE, 'readonly');
      const req = tx.objectStore(SEQUENCES_STORE).getAll();
      req.onsuccess = () => resolve((req.result as ActionSequenceEntry[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to load sequences'));
    });
    db.close();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveSequenceEntry(entry: ActionSequenceEntry): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SEQUENCES_STORE, 'readwrite');
      tx.objectStore(SEQUENCES_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save sequence'));
    });
    db.close();
  } catch {
    // ignore quota issues
  }
}

export async function deleteSequenceEntry(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SEQUENCES_STORE, 'readwrite');
      tx.objectStore(SEQUENCES_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete sequence'));
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function replaceAllDances(entries: SavedDanceEntry[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DANCES_STORE, 'readwrite');
    const store = tx.objectStore(DANCES_STORE);
    store.clear();
    for (const entry of entries) store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to restore library clips'));
  });
  db.close();
}

export async function replaceAllSequences(entries: ActionSequenceEntry[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SEQUENCES_STORE, 'readwrite');
    const store = tx.objectStore(SEQUENCES_STORE);
    store.clear();
    for (const entry of entries) store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to restore sequences'));
  });
  db.close();
}

export async function replaceAllLogs(entries: TrainingRoundLog[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(LOGS_STORE, 'readwrite');
    const store = tx.objectStore(LOGS_STORE);
    store.clear();
    for (const entry of entries) store.add(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to restore training logs'));
  });
  db.close();
}

/** Exports the entire Behavior Brain database (rigs, sequences, scores, logs — NO video blobs). */
export async function exportLibraryBundle(): Promise<BehaviorLibraryExportFile> {
  const [dances, sequences, logs] = await Promise.all([
    listSavedDances(),
    listSavedSequences(),
    listTrainingLogs(),
  ]);
  return {
    app: 'kumsenye-behavior-library',
    version: 1,
    exportedAt: Date.now(),
    dances,
    sequences,
    logs,
  };
}

export async function saveLongVideoChunk(chunk: LongVideoChunkRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LONG_CHUNKS_STORE, 'readwrite');
      tx.objectStore(LONG_CHUNKS_STORE).put(chunk);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save long-video chunk'));
    });
    db.close();
  } catch {
    // ignore quota limits
  }
}

export async function listLongVideoChunks(clipId: string): Promise<LongVideoChunkRecord[]> {
  try {
    const db = await openDb();
    const all = await new Promise<LongVideoChunkRecord[]>((resolve, reject) => {
      const tx = db.transaction(LONG_CHUNKS_STORE, 'readonly');
      const req = tx.objectStore(LONG_CHUNKS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as LongVideoChunkRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read chunks'));
    });
    db.close();
    return all.filter((c) => c.clipId === clipId).sort((a, b) => a.chunkIndex - b.chunkIndex);
  } catch {
    return [];
  }
}

export async function clearLongVideoChunks(clipId: string): Promise<void> {
  try {
    const chunks = await listLongVideoChunks(clipId);
    if (chunks.length === 0) return;
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(LONG_CHUNKS_STORE, 'readwrite');
      const store = tx.objectStore(LONG_CHUNKS_STORE);
      for (const c of chunks) store.delete([c.clipId, c.chunkIndex]);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

