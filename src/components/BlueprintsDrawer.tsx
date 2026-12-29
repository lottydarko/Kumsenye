import { useState } from 'react';
import { X, Compass, Layers, ShieldCheck, Scale, Play } from 'lucide-react';
import { BODY_TRACKED_BONES } from '../types/kumsenye';
import { CANON_LOTTY_SEAT_Z_MM } from '../types/oralRig';
import {
  computeCastSegmentMasses,
  evaluateClipPhysics,
  evaluateClipWithLiveRapierWorld,
  simulateFallWithRapier,
  SKELETON_MODEL_OF_RECORD,
  verifyPhysicsNonOverrideGuard,
} from '../lib/rapierPhysics';

interface BlueprintsDrawerProps {
  open: boolean;
  onClose: () => void;
}

type SheetId = 'sheet-01' | 'sheet-02' | 'sheet-03' | 'sheet-04';

/**
 * Amendment 19 — Blueprint Reference Plates (Collapsible Edge Drawer).
 * Never clutters center stage; gives Studio users crisp engineering plates on click.
 */
export function BlueprintsDrawer({ open, onClose }: BlueprintsDrawerProps) {
  const [activeSheet, setActiveSheet] = useState<SheetId>('sheet-01');
  const [runningProofs, setRunningProofs] = useState(false);
  const [proofOutput, setProofOutput] = useState<string[] | null>(null);
  if (!open) return null;

  const castMasses = computeCastSegmentMasses(SKELETON_MODEL_OF_RECORD.personAnchorHeightM);

  const runLiveRapierProofs = async () => {
    setRunningProofs(true);
    try {
      // Proof 1: Synthetic walking clip with foot-skate -> root-only correction
      const walkFrames = Array.from({ length: 24 }, (_, t) => ({
        t,
        body: {
          thigh_l: [Math.sin(t * 0.35) * 14, 0, 0] as [number, number, number],
          calf_l: [Math.max(0, Math.sin(t * 0.35) * 18), 0, 0] as [number, number, number],
          thigh_r: [-Math.sin(t * 0.35) * 14, 0, 0] as [number, number, number],
          calf_r: [Math.max(0, -Math.sin(t * 0.35) * 18), 0, 0] as [number, number, number],
        },
        __pelvisT: [t * 0.015, 0.02, t * 0.03] as [number, number, number],
      }));
      const walkPhysics = evaluateClipPhysics({
        rigFrames: walkFrames,
        category: 'locomotion',
        heightM: SKELETON_MODEL_OF_RECORD.personAnchorHeightM,
      });

      // Proof 2: Real Rapier WASM fall settle onto y = 0
      const fallRes = await simulateFallWithRapier(SKELETON_MODEL_OF_RECORD.personAnchorHeightM, 0.95, 1.25);

      // Proof 3: Hard Law guard catching forced joint-angle override
      const tamperedFrames = walkFrames.map((f, idx) =>
        idx === 10
          ? { ...f, body: { ...f.body, thigh_l: [42, 0, 0] as [number, number, number] } }
          : f
      );
      const guardFail = verifyPhysicsNonOverrideGuard({
        beforeFrames: walkFrames,
        afterFrames: tamperedFrames,
        beforePelvis: walkFrames.map((w) => w.__pelvisT),
        afterPelvis: walkPhysics.correctedPelvisPath,
      });

      const walkLive = await evaluateClipWithLiveRapierWorld({
        rigFrames: walkFrames,
        category: 'locomotion',
        heightM: SKELETON_MODEL_OF_RECORD.personAnchorHeightM,
      });

      setProofOutput([
        `1. Walk Ground Contact: skate ${walkPhysics.footSkateBeforeMm} mm -> ${walkPhysics.footSkateAfterMm} mm (root-only pelvisT)`,
        `2. Rapier Fall Settle: ${fallRes.note}`,
        `3. COM Balance Report: ${walkPhysics.balanceNote} (${castMasses.totalMassKg} kg @ ${castMasses.heightM}m)`,
        `4. Hard Law Non-Override Guard: ${guardFail.passed ? 'UNEXPECTED PASS' : guardFail.reason}`,
        walkLive.source === 'physics-offline'
          ? `5. Live vs Estimate (Am 30): PHYSICS OFFLINE — ${walkLive.offlineError}`
          : `5. Live vs Estimate (Am 30): Rapier ${walkLive.footSkateAfterMm} mm / ${walkLive.balanceMinMarginMm} mm vs JS est ${walkPhysics.footSkateAfterMm} mm / ${walkPhysics.balanceMinMarginMm} mm (Δskate ${((walkLive.footSkateAfterMm ?? 0) - walkPhysics.footSkateAfterMm).toFixed(1)} mm)`,
      ]);
    } catch (err) {
      setProofOutput([`Rapier proof failed: ${err instanceof Error ? err.message : String(err)}`]);
    } finally {
      setRunningProofs(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
      <div className="w-[560px] max-w-[95vw] h-full bg-[#14161a] border-l border-white/10 flex flex-col shadow-2xl">
        <header className="h-14 px-5 border-b border-white/8 flex items-center justify-between shrink-0">
          <div>
            <div className="font-display text-sm font-semibold text-[#eceef0]">
              Kumsenye Engineering Blueprints &amp; Info Deck
            </div>
            <div className="text-[10px] text-[#7f8694]">
              Pipeline · Mouth Pocket · 24-Bone Contract · Rapier Physics &amp; Skeleton Record
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-[#8d94a0] hover:bg-white/[0.08] hover:text-[#eceef0] cursor-pointer"
            aria-label="Close Blueprints"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <nav className="flex flex-wrap border-b border-white/8 px-4 pt-2 gap-1 bg-[#111214] shrink-0">
          {[
            { id: 'sheet-01' as const, label: '01 · Pipeline', icon: Layers },
            { id: 'sheet-02' as const, label: '02 · Mouth Pocket', icon: Compass },
            { id: 'sheet-03' as const, label: '03 · 24-Bone Contract', icon: ShieldCheck },
            { id: 'sheet-04' as const, label: '04 · Rapier & Record', icon: Scale },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSheet(id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium border-b-2 transition-colors cursor-pointer ${
                activeSheet === id
                  ? 'border-[#e09f3e] text-[#f3cb89]'
                  : 'border-transparent text-[#7f8694] hover:text-[#eceef0]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-[#d4d8df]">
          {activeSheet === 'sheet-01' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-white/8 bg-[#111214] p-4 space-y-3">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#e09f3e]">
                  SHEET 01 — FIVE-ROOM STUDIO PRODUCTION PIPELINE
                </div>
                <svg viewBox="0 0 460 175" className="w-full h-40 rounded bg-[#0c0d0f] border border-white/6">
                  {[
                    { x: 12, label: '1. Gallery', sub: 'GLB / GLTF / FBX' },
                    { x: 102, label: '2. Rigging', sub: '24-Bone + Morphs' },
                    { x: 192, label: '3. Mocap', sub: 'MediaPipe 12fps' },
                    { x: 282, label: '4. Stage', sub: 'Sets + Rapier Props' },
                    { x: 372, label: '5. Timeline', sub: 'Shots + VO + Export' },
                  ].map((box, idx) => (
                    <g key={box.label}>
                      <rect
                        x={box.x}
                        y={28}
                        width={76}
                        height={62}
                        rx={4}
                        fill="#181a1e"
                        stroke={idx === 4 ? '#6ec382' : '#e09f3e'}
                        strokeOpacity={0.65}
                      />
                      <text x={box.x + 38} y={53} textAnchor="middle" fill="#eceef0" fontSize="9.5" fontWeight="600">
                        {box.label}
                      </text>
                      <text x={box.x + 38} y={69} textAnchor="middle" fill="#8d94a0" fontSize="7.2">
                        {box.sub}
                      </text>
                      {idx < 4 && (
                        <line x1={box.x + 76} y1={59} x2={box.x + 90} y2={59} stroke="#7f8694" strokeWidth="1.5" />
                      )}
                    </g>
                  ))}
                  <rect x={12} y={114} width={436} height={44} rx={4} fill="#14161a" stroke="#ffffff1a" />
                  <text x={24} y={132} fill="#6ec382" fontSize="8.5" fontWeight="600">
                    STUDIO INVARIANTS
                  </text>
                  <text x={24} y={147} fill="#a1a7b3" fontSize="7.6">
                    Real Mocap + Manual Acting Presets -&gt; 24-Bone Contract -&gt; Oral Containment -&gt; On-Twos 12fps Export
                  </text>
                </svg>
                <div className="space-y-1.5 text-[11px] text-[#9ea5b1]">
                  <div>· Project Upload Storage: Uploaded GLB/GLTF/FBX/ZIP files persist permanently in IndexedDB and <span className="font-mono-tabular">/api/uploads</span>.</div>
                  <div>· Lazy Gallery Loading: Lightweight thumbnails only; 3D binaries load strictly on tap. Export/Import Project ZIP backs up everything.</div>
                  <div>· Face Control &amp; Rigging: Drive uploaded faces via morph targets, bone fallbacks, audio/text lip-sync, acting presets, and live MediaPipe webcam tracking.</div>
                  <div>· Stage &amp; Timeline: <span className="font-mono-tabular">THE COLD</span>, <span className="font-mono-tabular">THE ROOM</span>, <span className="font-mono-tabular">THE SIGNAL</span> lighting, Rapier physics props, and 12 fps animatic export.</div>
                </div>
              </div>
            </div>
          )}

          {activeSheet === 'sheet-02' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-white/8 bg-[#111214] p-4 space-y-3">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#e09f3e]">
                  SHEET 02 — MOUTH POCKET &amp; DUAL-SPACE CONTAINMENT (AM 16 / 20 / 23)
                </div>
                <svg viewBox="0 0 460 190" className="w-full h-44 rounded bg-[#0c0d0f] border border-white/6">
                  {/* Profile cutaway skull */}
                  <path
                    d="M 110 22 C 210 15, 290 50, 298 110 C 304 148, 272 175, 200 176 L 140 176 C 118 148, 102 100, 110 22 Z"
                    fill="#181a1e"
                    stroke="#5eb8e0"
                    strokeOpacity={0.5}
                    strokeWidth="1.5"
                  />
                  {/* Pocket interior cage */}
                  <rect x={165} y={78} width={105} height={54} rx={8} fill="#1f2c22" stroke="#6ec382" strokeWidth="1.5" />
                  <text x={217} y={95} textAnchor="middle" fill="#6ec382" fontSize="8">
                    MOUTH POCKET
                  </text>
                  <text x={217} y={108} textAnchor="middle" fill="#cfd4dc" fontSize="7">
                    Walls · Palate · Floor
                  </text>
                  {/* Teeth canon */}
                  <rect x={235} y={90} width={22} height={12} rx={2} fill="#f4efe4" />
                  <rect x={235} y={110} width={22} height={10} rx={2} fill="#e8dfd2" />
                  {/* Lips */}
                  <path d="M 288 86 Q 305 104 288 122" fill="none" stroke="#e09f3e" strokeWidth="3" />
                  <text x={320} y={90} fill="#e09f3e" fontSize="8.5">Lip Seal (+Z)</text>
                  <text x={320} y={106} fill="#9ed0f5" fontSize="8">Seat Z = {CANON_LOTTY_SEAT_Z_MM} mm</text>
                  <text x={320} y={120} fill="#a1a7b3" fontSize="7.5">Max Jaw: -15 deg</text>
                </svg>
                <div className="space-y-1.5 text-[11px] text-[#9ea5b1]">
                  <div>
                    · Lotty Tooth Canon (Frozen): 28 sculpted teeth · Natural · Natural Ivory · Healthy Coral · 58.0×42.0 mm · +1.4 mm Spee · 2.2 mm overbite · Seat {CANON_LOTTY_SEAT_Z_MM} mm
                  </div>
                  <div>· POSE-SPACE vs RENDER-SPACE: Containment only passes when world-space vertex projection inside anatomical face basis stays inside cavity floor/ceiling/walls/lip plane across jaw open &amp; yaw extremes.</div>
                  <div>· Generalized Sockets (Am 21): Eye globes and limb ball joints stay inside anatomically bounded sockets (visible in X-Ray Check).</div>
                </div>
              </div>
            </div>
          )}

          {activeSheet === 'sheet-03' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-white/8 bg-[#111214] p-4 space-y-3">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#e09f3e]">
                  SHEET 03 — 24-BONE BODY CONTRACT &amp; FRAME LAB GATES
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono-tabular text-[10px]">
                  {BODY_TRACKED_BONES.map((bone) => (
                    <div
                      key={bone}
                      className="flex items-center justify-between rounded border border-white/6 bg-[#181a1e] px-2 py-1"
                    >
                      <span className="text-[#eceef0]">{bone}</span>
                      <span className="text-[#707784]">
                        {bone.startsWith('lowerarm') || bone.startsWith('calf') ? 'hinge-X [0..150°]' : '3-axis Euler'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-white/8 pt-2.5 text-[11px] text-[#9ea5b1] space-y-1">
                  <div>· Bend Rule (Am §3 / §4): Fixed anatomical hinge planes ([0°, 150°] elbows/knees); twist &le; ±50° distributed 10/15/20/25/30% up spine.</div>
                  <div>· Physical Thresholds: Max vel 6.0 SW/s · Max accel 60.0 SW/s² · Max bone var 3.0% · Min pelvis travel 0.10 m.</div>
                </div>
              </div>
            </div>
          )}
          {activeSheet === 'sheet-04' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-white/8 bg-[#111214] p-4 space-y-3">
                <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#e09f3e]">
                  SHEET 04 — RAPIER PHYSICS LAYER &amp; SKELETON MODEL OF RECORD (AM 27)
                </div>

                <div className="rounded border border-white/8 bg-[#181a1e] p-3 space-y-1.5 text-[11px]">
                  <div className="font-semibold text-[#eceef0]">Skeleton Model of Record (Frozen)</div>
                  <div className="flex justify-between text-[#9ea5b1]">
                    <span>Tracked Contract</span>
                    <span className="font-mono-tabular text-[#6ec382]">{SKELETON_MODEL_OF_RECORD.name} ({SKELETON_MODEL_OF_RECORD.contractBoneCount} bones)</span>
                  </div>
                  <div className="flex justify-between text-[#9ea5b1]">
                    <span>Embodied Cast</span>
                    <span className="font-mono-tabular text-[#eceef0]">{SKELETON_MODEL_OF_RECORD.embodimentBoneCount}-bone {SKELETON_MODEL_OF_RECORD.embodimentFormat}</span>
                  </div>
                  <div className="flex justify-between text-[#9ea5b1]">
                    <span>Active Estimator</span>
                    <span className="font-mono-tabular text-[#eceef0]">{SKELETON_MODEL_OF_RECORD.estimator}</span>
                  </div>
                  <div className="flex justify-between text-[#9ea5b1]">
                    <span>SMPL / SMPL-X Status</span>
                    <span className="font-mono-tabular text-[#e09f3e]">REFERENCE ONLY (non-commercial, not adopted)</span>
                  </div>
                </div>

                <div className="rounded border border-white/8 bg-[#181a1e] p-3 space-y-1.5 text-[11px]">
                  <div className="font-semibold text-[#eceef0]">
                    Rapier Rigid-Body Floor &amp; Anthropometric Scale (Apache-2.0)
                  </div>
                  <div className="text-[#9ea5b1]">
                    Gravity <span className="font-mono-tabular text-[#eceef0]">{SKELETON_MODEL_OF_RECORD.gravityMps2} m/s²</span> · Stage floor <span className="font-mono-tabular text-[#eceef0]">y = 0.00 m</span> · Anchor <span className="font-mono-tabular text-[#eceef0]">{castMasses.heightM.toFixed(2)} m / {castMasses.totalMassKg.toFixed(1)} kg</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono-tabular text-[10px]">
                    <div className="rounded bg-[#111214] px-2 py-1">Pelvis {castMasses.kg.pelvis} kg</div>
                    <div className="rounded bg-[#111214] px-2 py-1">Torso {castMasses.kg.torso} kg</div>
                    <div className="rounded bg-[#111214] px-2 py-1">Head {castMasses.kg.headNeck} kg</div>
                    <div className="rounded bg-[#111214] px-2 py-1">Thigh ×2 {(castMasses.kg.thighEach * 2).toFixed(1)} kg</div>
                    <div className="rounded bg-[#111214] px-2 py-1">Calf ×2 {(castMasses.kg.calfEach * 2).toFixed(1)} kg</div>
                    <div className="rounded bg-[#111214] px-2 py-1">Arm ×2 {((castMasses.kg.upperArmEach + castMasses.kg.forearmEach + castMasses.kg.handEach) * 2).toFixed(1)} kg</div>
                  </div>
                  <div className="pt-1 text-[#9be8ac]">
                    Hard Law: Physics is a floor and a scale, not a choreographer. Captured joint angles are never overridden.
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/8 pt-3">
                  <button
                    type="button"
                    onClick={() => void runLiveRapierProofs()}
                    disabled={runningProofs}
                    className="inline-flex items-center gap-1.5 rounded bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab159] disabled:opacity-45 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningProofs ? 'Running Rapier WASM Proofs…' : 'Run 4 Live Rapier Proofs'}
                  </button>
                  {proofOutput && (
                    <div className="rounded border border-white/10 bg-[#0c0d0f] p-2.5 space-y-1 font-mono-tabular text-[10px] text-[#cfd4dc]">
                      {proofOutput.map((line) => (
                        <div key={line} className="leading-snug">{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
