import { buildDefaultPosedLibrary, buildProofActionSequence } from './actionProofSequence';
import type { ActionSequenceSceneFile, AuthoredPoseBeat } from '../types/actionSequence';

const DB_NAME = 'kumsenye_action_sequences_v1';
const SEQ_STORE = 'sequences';
const POSE_STORE = 'posed_beats';
const DB_VERSION = 1;

export const ACTION_SEQUENCES_CHANGED_EVENT = 'kumsenye:action-sequences-changed';

function openActionDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SEQ_STORE)) {
        db.createObjectStore(SEQ_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(POSE_STORE)) {
        db.createObjectStore(POSE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open Action Sequence store'));
  });
}

export async function listActionSequences(): Promise<ActionSequenceSceneFile[]> {
  try {
    const db = await openActionDb();
    const rows = await new Promise<ActionSequenceSceneFile[]>((resolve) => {
      const tx = db.transaction(SEQ_STORE, 'readonly');
      const req = tx.objectStore(SEQ_STORE).getAll();
      req.onsuccess = () => resolve((req.result as ActionSequenceSceneFile[]) ?? []);
      req.onerror = () => resolve([]);
    });
    db.close();

    if (rows.length === 0) {
      const proof = buildProofActionSequence();
      await saveActionSequence(proof);
      return [proof];
    }

    // Upgrade stale Turn-1 Proof posedLibrary entries whose right-elbow sign predated Am37 Anatomy Gate alignment
    const freshProof = buildProofActionSequence();
    const migrated = await Promise.all(
      rows.map(async (row) => {
        if (row.id !== freshProof.id) return row;
        const reach = row.posedLibrary?.find((p) => p.id === 'pose-bradley-reach');
        const needsSignFix = Boolean(reach?.bodyPose?.lowerarm_r && reach.bodyPose.lowerarm_r[0] < 0);
        if (!needsSignFix) return row;
        const upgraded: ActionSequenceSceneFile = {
          ...row,
          posedLibrary: freshProof.posedLibrary,
        };
        await saveActionSequence(upgraded);
        return upgraded;
      })
    );

    return migrated.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [buildProofActionSequence()];
  }
}

export async function saveActionSequence(seq: ActionSequenceSceneFile): Promise<ActionSequenceSceneFile> {
  const stamped: ActionSequenceSceneFile = {
    ...seq,
    app: 'kumsenye-scene',
    version: 1,
    archetype: 'action',
    updatedAt: Date.now(),
  };
  try {
    const db = await openActionDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SEQ_STORE, 'readwrite');
      tx.objectStore(SEQ_STORE).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Save failed'));
    });
    db.close();
  } catch {
    // Allow in-memory usage if IndexedDB quota is unavailable
  }
  window.dispatchEvent(new CustomEvent(ACTION_SEQUENCES_CHANGED_EVENT, { detail: { id: stamped.id } }));
  return stamped;
}

export async function deleteActionSequence(id: string): Promise<void> {
  try {
    const db = await openActionDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SEQ_STORE, 'readwrite');
      tx.objectStore(SEQ_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(ACTION_SEQUENCES_CHANGED_EVENT, { detail: { id } }));
}

export async function listSavedPosedBeats(): Promise<AuthoredPoseBeat[]> {
  try {
    const db = await openActionDb();
    const rows = await new Promise<AuthoredPoseBeat[]>((resolve) => {
      const tx = db.transaction(POSE_STORE, 'readonly');
      const req = tx.objectStore(POSE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as AuthoredPoseBeat[]) ?? []);
      req.onerror = () => resolve([]);
    });
    db.close();
    if (rows.length === 0) {
      const defaults = buildDefaultPosedLibrary();
      for (const p of defaults) await savePosedBeat(p);
      return defaults;
    }
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return buildDefaultPosedLibrary();
  }
}

export async function savePosedBeat(pose: AuthoredPoseBeat): Promise<AuthoredPoseBeat> {
  const stamped = { ...pose, updatedAt: Date.now() };
  try {
    const db = await openActionDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(POSE_STORE, 'readwrite');
      tx.objectStore(POSE_STORE).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
  return stamped;
}

export function downloadActionSceneJson(seq: ActionSequenceSceneFile): void {
  const blob = new Blob([JSON.stringify(seq, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = seq.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'action-scene';
  a.href = url;
  a.download = `${slug}.action-scene.json`;
  a.click();
  URL.revokeObjectURL(url);
}
