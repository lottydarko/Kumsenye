import { listSavedDances } from './danceBrainStore';
import type { ActionLearnedMove, LearnedMoveSegmentPreset } from '../types/actionSequence';
import type { BodyBoneEulerMap, BodyBoneName } from '../types/kumsenye';

const V2_ASSET_FILES: readonly { url: string; packLabel: string }[] = [
  { url: '/assets/aistudio/kumsenye-MOVES-V2-03__1__4609ac24.json', packLabel: 'MOVES-V2-03' },
  { url: '/assets/aistudio/kumsenye-MOVES-V2-01__1__c3ed4157.json', packLabel: 'MOVES-V2-01' },
  { url: '/assets/aistudio/kumsenye-MOVES-V2-02__1__86a59423.json', packLabel: 'MOVES-V2-02' },
];

const CURATED_SEGMENTS: Record<string, LearnedMoveSegmentPreset[]> = {
  ShootingForSurvival__weapons__346s_V2: [
    {
      id: 'quick-draw-raise',
      label: 'Quick-Draw & Raise (f10–f45)',
      startFrame: 10,
      endFrame: 45,
      recommendedKind: 'draw',
    },
    {
      id: 'aim-follow-through',
      label: 'Aim & Follow-Through (f45–f85)',
      startFrame: 45,
      endFrame: 85,
      recommendedKind: 'strike',
    },
    {
      id: 'recover-holster',
      label: 'Recover Stance (f82–f118)',
      startFrame: 82,
      endFrame: 118,
      recommendedKind: 'pose',
    },
  ],
  BayonetTraining__action__160s_V2: [
    {
      id: 'bayonet-guard-advance',
      label: 'Bayonet Guard Advance (f0–f28)',
      startFrame: 0,
      endFrame: 28,
      recommendedKind: 'move',
    },
    {
      id: 'bayonet-lunge-thrust',
      label: 'Bayonet Lunge Thrust (f28–f62)',
      startFrame: 28,
      endFrame: 62,
      recommendedKind: 'strike',
    },
    {
      id: 'bayonet-slash-recover',
      label: 'High Slash & Recover (f62–f102)',
      startFrame: 62,
      endFrame: 102,
      recommendedKind: 'throw',
    },
  ],
  SMA_267__sport__80s_V2: [
    {
      id: 'footwork-close',
      label: 'Athletic Close-In (f0–f36)',
      startFrame: 0,
      endFrame: 36,
      recommendedKind: 'move',
    },
  ],
  SMA_267__sport__100s_V2: [
    {
      id: 'evade-pivot',
      label: 'Lateral Pivot & Slip (f0–f40)',
      startFrame: 0,
      endFrame: 40,
      recommendedKind: 'cover',
    },
  ],
  HealthYo1953__walking__590s_V2: [
    {
      id: 'walk-approach',
      label: 'Approach Walk (f0–f36)',
      startFrame: 0,
      endFrame: 36,
      recommendedKind: 'move',
    },
  ],
  abcs_of_walking_wisely__walking__419s_V2: [
    {
      id: 'stride-approach',
      label: 'Measured Stride (f0–f32)',
      startFrame: 0,
      endFrame: 32,
      recommendedKind: 'move',
    },
  ],
};

let cachedCatalogPromise: Promise<ActionLearnedMove[]> | null = null;

function isNum3Prefix(v: unknown): v is number[] {
  return (
    Array.isArray(v) &&
    v.length >= 3 &&
    typeof v[0] === 'number' &&
    Number.isFinite(v[0]) &&
    typeof v[1] === 'number' &&
    Number.isFinite(v[1]) &&
    typeof v[2] === 'number' &&
    Number.isFinite(v[2])
  );
}

function parseV2Move(raw: Record<string, unknown>, packLabel: string): ActionLearnedMove | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
  const rawFrames = Array.isArray(raw.frames) ? raw.frames : null;
  if (!id || !rawFrames || rawFrames.length === 0) return null;

  const frames: ActionLearnedMove['frames'] = [];
  for (let i = 0; i < rawFrames.length; i += 1) {
    const rec = rawFrames[i] as Record<string, unknown>;
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;

    const pelvisT = isNum3Prefix(rec.__pelvisT)
      ? ([rec.__pelvisT[0], rec.__pelvisT[1], rec.__pelvisT[2]] as [number, number, number])
      : isNum3Prefix(rec.pelvisT)
        ? ([rec.pelvisT[0], rec.pelvisT[1], rec.pelvisT[2]] as [number, number, number])
        : undefined;

    let body: BodyBoneEulerMap = {};
    if (rec.body && typeof rec.body === 'object' && !Array.isArray(rec.body)) {
      body = { ...(rec.body as BodyBoneEulerMap) };
    } else {
      for (const [k, v] of Object.entries(rec)) {
        if (k === '__pelvisT' || k === 'pelvisT' || k === 't') continue;
        if (isNum3Prefix(v)) {
          body[k as BodyBoneName] = [v[0], v[1], v[2]];
        }
      }
    }
    frames.push({
      t: typeof rec.t === 'number' && Number.isFinite(rec.t) ? rec.t : i,
      body,
      ...(pelvisT ? { __pelvisT: pelvisT } : {}),
    });
  }

  if (frames.length === 0) return null;

  const fps = typeof raw.fps === 'number' && raw.fps > 0 ? raw.fps : 12;
  const detectionPct =
    typeof raw.detectionPct === 'number' && Number.isFinite(raw.detectionPct) ? raw.detectionPct : 95;
  const measuredObj = (raw.measured && typeof raw.measured === 'object' ? raw.measured : {}) as Record<
    string,
    unknown
  >;
  const pelvisTravelM =
    typeof measuredObj.pelvisTravelM === 'number' && Number.isFinite(measuredObj.pelvisTravelM)
      ? measuredObj.pelvisTravelM
      : computeTravel(frames);

  const presetSegs = CURATED_SEGMENTS[id] ?? [
    {
      id: 'full-clip',
      label: `Full Move (f0–f${frames.length - 1})`,
      startFrame: 0,
      endFrame: frames.length - 1,
      recommendedKind: raw.category === 'weapons' ? 'draw' : raw.category === 'action' ? 'strike' : 'move',
    },
  ];

  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : humanizeMoveId(id),
    sourcePack: packLabel,
    category: typeof raw.category === 'string' ? raw.category : 'action',
    fps,
    detectionPct,
    pelvisTravelM,
    frames,
    segments: presetSegs,
  };
}

function computeTravel(frames: { __pelvisT?: [number, number, number] }[]): number {
  let total = 0;
  for (let i = 1; i < frames.length; i += 1) {
    const a = frames[i - 1].__pelvisT;
    const b = frames[i].__pelvisT;
    if (a && b) total += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return Math.round(total * 100) / 100;
}

function humanizeMoveId(id: string): string {
  return id
    .replace(/_V2$/, '')
    .replace(/__+/g, ' · ')
    .replace(/_/g, ' ');
}

export async function loadActionMovesCatalog(forceReload = false): Promise<ActionLearnedMove[]> {
  if (cachedCatalogPromise && !forceReload) {
    return cachedCatalogPromise;
  }

  cachedCatalogPromise = (async () => {
    const byId = new Map<string, ActionLearnedMove>();

    // 1. Read V2 MOVES packs directly (read-only fetch; importer & JSON files remain untouched)
    await Promise.all(
      V2_ASSET_FILES.map(async (file) => {
        try {
          const resp = await fetch(file.url);
          if (!resp.ok) return;
          const json = (await resp.json()) as { moves?: unknown[] };
          if (!Array.isArray(json.moves)) return;
          for (const raw of json.moves) {
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
            const parsed = parseV2Move(raw as Record<string, unknown>, file.packLabel);
            if (parsed) byId.set(parsed.id, parsed);
          }
        } catch {
          // Skip unavailable asset silently without altering files
        }
      })
    );

    // 2. Merge learned clips from danceBrainStore (01R, 02R, user-captured behaviors)
    try {
      const saved = await listSavedDances();
      for (const entry of saved) {
        if (!entry.rig?.frames || entry.rig.frames.length === 0) continue;
        const cleanId = entry.id.replace(/^move-/, '');
        if (byId.has(entry.id) || byId.has(cleanId)) continue;
        const frames = entry.rig.frames.map((f, idx) => ({
          t: typeof f.t === 'number' ? f.t : idx,
          body: { ...f.body },
          ...(Array.isArray(f.__pelvisT) && f.__pelvisT.length >= 3
            ? { __pelvisT: [f.__pelvisT[0], f.__pelvisT[1], f.__pelvisT[2]] as [number, number, number] }
            : {}),
        }));
        byId.set(entry.id, {
          id: entry.id,
          name: entry.name,
          sourcePack: 'Brain Library',
          category: entry.category ?? 'dance',
          fps: entry.rig.fps > 0 ? entry.rig.fps : 24,
          detectionPct: entry.detectionPct ?? 95,
          pelvisTravelM: entry.pelvisTravelMeters ?? computeTravel(frames),
          frames,
          segments: [
            {
              id: 'full-clip',
              label: `Full Move (f0–f${frames.length - 1})`,
              startFrame: 0,
              endFrame: frames.length - 1,
              recommendedKind:
                entry.category === 'weapons'
                  ? 'draw'
                  : entry.category === 'action'
                    ? 'strike'
                    : entry.category === 'falls'
                      ? 'fall'
                      : 'move',
            },
          ],
        });
      }
    } catch {
      // IndexedDB unavailable in non-DOM tests
    }

    // Order combat / weapons / action first-citizens at top
    const priority = (m: ActionLearnedMove): number => {
      if (m.id.includes('ShootingForSurvival')) return 0;
      if (m.id.includes('BayonetTraining')) return 1;
      if (m.category === 'weapons' || m.category === 'action') return 2;
      if (m.category === 'sport' || m.category === 'locomotion') return 3;
      return 4;
    };

    return Array.from(byId.values()).sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name));
  })();

  return cachedCatalogPromise;
}
