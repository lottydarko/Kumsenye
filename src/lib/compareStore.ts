import type { FaceFrame, FullLipFrame } from '../types/kumsenye';
import type { RawLipSample } from './faceTracker';
import type { CalibrationPassRecord, TruthLabel } from './lipCalibration';

export interface CompareSession {
  id: string;
  name: string;
  createdAt: number;
  fps: number;
  durationSec: number;
  source: 'camera' | 'video';
  mimeType: string;
  videoBlob: Blob | null;
  frames: FaceFrame[];
  fullLipFrames: FullLipFrame[];
  rawSamples: (RawLipSample | null)[];
  truthLabels: TruthLabel[];
  prevFrames: FaceFrame[] | null;
  prevFullLipFrames: FullLipFrame[] | null;
  accuracyHistory: CalibrationPassRecord[];
  calibrationRevision: number;
}

const DB_NAME = 'kumsenye_compare_sessions_v1';
const STORE_NAME = 'sessions';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'));
  });
}

export async function saveCompareSession(session: CompareSession): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(session);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save session'));
    });
    db.close();
  } catch {
    // Keep app usable even if storage quota is blocked in private mode
  }
}

export async function listCompareSessions(): Promise<CompareSession[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<CompareSession[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CompareSession[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read sessions'));
    });
    db.close();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteCompareSession(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete session'));
    });
    db.close();
  } catch {
    // ignore
  }
}
