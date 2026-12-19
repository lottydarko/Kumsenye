import { useRef, useState } from 'react';
import { Download, Link2, Plus, Upload } from 'lucide-react';
import {
  buildSpeechEnvelopeRig,
  evaluateFaceDriver,
  RIG_BONE_NAMES,
} from '../lib/driver';
import type { FaceFrame, RigLibraryEntry } from '../types/kumsenye';
import { RigCurveScope } from './RigCurveScope';

interface RigStudioProps {
  rigs: RigLibraryEntry[];
  selectedDialogueLabel: string | null;
  onImportRigFile: (file: File) => void;
  onAddRigEntry: (entry: RigLibraryEntry) => void;
  onUpdateRigFrame: (rigId: string, frameIndex: number, patch: Partial<FaceFrame>) => void;
  onBindRigToSelectedDialogue: (rigId: string) => void;
}

export function RigStudio({
  rigs,
  selectedDialogueLabel,
  onImportRigFile,
  onAddRigEntry,
  onUpdateRigFrame,
  onBindRigToSelectedDialogue,
}: RigStudioProps) {
  const [selectedRigId, setSelectedRigId] = useState(rigs[0]?.id ?? '');
  const [frameIndex, setFrameIndex] = useState(12);
  const [newLabel, setNewLabel] = useState('new_line_take_01');
  const [newFrames, setNewFrames] = useState(60);
  const [newPeakJaw, setNewPeakJaw] = useState(0.78);
  const [newSyllables, setNewSyllables] = useState(6);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeRig = rigs.find((r) => r.id === selectedRigId) ?? rigs[0];
  const clampedFrameIdx = activeRig
    ? Math.max(0, Math.min(activeRig.data.frames.length - 1, frameIndex))
    : 0;
  const activeSample = activeRig?.data.frames[clampedFrameIdx] ?? {
    jawOpen: 0,
    mouthWide: 0,
    browRaise: 0,
    blink: 0,
  };
  const driverEval = evaluateFaceDriver(activeSample, 2.0, RIG_BONE_NAMES);

  const exportRigJson = (rig: RigLibraryEntry) => {
    const blob = new Blob([JSON.stringify(rig.data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rig.label}.kumsenye-face.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateEnvelope = () => {
    const clean = newLabel.trim().replace(/\s+/g, '_').toLowerCase() || 'authored_rig';
    const id = `rig-${clean}-${Date.now().toString(36)}`;
    const entry: RigLibraryEntry = {
      id,
      label: clean,
      source: 'authored-envelope',
      note: `Authored envelope (${newFrames}f, ${newSyllables} syllables, peak ${newPeakJaw.toFixed(2)}).`,
      data: buildSpeechEnvelopeRig({
        durationFrames: newFrames,
        phrasePeakJaw: newPeakJaw,
        syllableCount: newSyllables,
        browAccentFrame: Math.round(newFrames * 0.45),
        blinkFrame: Math.round(newFrames * 0.72),
      }),
    };
    onAddRigEntry(entry);
    setSelectedRigId(id);
    setFrameIndex(0);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-semibold text-[#eceef0] tracking-tight">
            Rig Studio
          </h1>
          <p className="text-sm text-[#a1a7b3] mt-1">
            Inspect, edit, author, and validate <span className="font-mono-tabular text-[#d4d8df]">kumsenye-face</span> v1 JSON files at 24 fps through the frozen GAIN 2.0 bone driver.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportRigFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181a1e] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-[#22252b] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Rig JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-5 items-start">
        {/* Left: Library List + Envelope Author */}
        <div className="space-y-4">
          <section className="rounded-lg border border-white/8 bg-[#181a1e] p-3 space-y-1.5">
            <div className="px-1.5 pb-1 text-xs font-medium text-[#a1a7b3]">
              Loaded rig files ({rigs.length})
            </div>
            {rigs.map((rig) => (
              <button
                key={rig.id}
                type="button"
                onClick={() => {
                  setSelectedRigId(rig.id);
                  setFrameIndex(0);
                }}
                className={`w-full text-left rounded-md border px-2.5 py-2 transition-colors cursor-pointer ${
                  activeRig?.id === rig.id
                    ? 'border-[#e09f3e]/60 bg-[#22252c]'
                    : 'border-transparent hover:bg-white/[0.04]'
                }`}
              >
                <div className="font-mono-tabular text-xs font-medium text-[#eceef0] truncate">
                  {rig.label}
                </div>
                <div className="text-[11px] text-[#707784] mt-0.5 truncate">
                  {rig.data.frames.length}f · {rig.source.replace('-', ' ')}
                </div>
              </button>
            ))}
          </section>

          <section className="rounded-lg border border-white/8 bg-[#181a1e] p-4 space-y-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#eceef0]">
                Author Test Envelope
              </h2>
              <p className="text-[11px] text-[#707784] mt-0.5">
                Creates a valid synthetic 24 fps rig JSON (labeled authored-envelope, not captured mocap).
              </p>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-[#a1a7b3]">Rig label</span>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs text-[#a1a7b3]">Frames</span>
                <input
                  type="number"
                  min={12}
                  max={240}
                  value={newFrames}
                  onChange={(e) => setNewFrames(Math.max(12, Math.min(240, Number(e.target.value) || 48)))}
                  className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[#a1a7b3]">Syllables</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newSyllables}
                  onChange={(e) => setNewSyllables(Math.max(1, Math.min(20, Number(e.target.value) || 4)))}
                  className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[#a1a7b3]">Peak jawOpen</span>
                <span className="font-mono-tabular text-[#eceef0]">{newPeakJaw.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.35}
                step={0.01}
                value={newPeakJaw}
                onChange={(e) => setNewPeakJaw(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </label>
            <button
              type="button"
              onClick={handleGenerateEnvelope}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#e09f3e]/45 bg-[#e09f3e]/14 px-3 py-1.5 text-xs font-medium text-[#f1c47d] hover:bg-[#e09f3e]/22 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Rig Entry
            </button>
          </section>
        </div>

        {/* Right: Active Rig Scope, Frame Sliders, and rigBoneNames Table */}
        {activeRig && (
          <div className="space-y-4 min-w-0">
            <section className="rounded-lg border border-white/8 bg-[#181a1e] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-mono-tabular text-base font-medium text-[#eceef0] truncate">
                    {activeRig.label}.kumsenye-face.json
                  </h2>
                  <p className="text-xs text-[#707784] mt-0.5">{activeRig.note}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onBindRigToSelectedDialogue(activeRig.id)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {selectedDialogueLabel ? `Bind to ${selectedDialogueLabel}` : 'Bind to Active Line'}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportRigJson(activeRig)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1e2026] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-[#252830] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Rig
                  </button>
                </div>
              </div>

              <RigCurveScope
                frames={activeRig.data.frames}
                activeFrameIndex={clampedFrameIdx}
                height={132}
                onSeekLocalFrame={setFrameIndex}
              />

              {/* Frame scrubber + direct channel sliders */}
              <div className="space-y-3 border-t border-white/8 pt-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#a1a7b3]">Edit frame sample</span>
                  <span className="font-mono-tabular text-xs text-[#eceef0]">
                    Frame {clampedFrameIdx} / {activeRig.data.frames.length - 1}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, activeRig.data.frames.length - 1)}
                  value={clampedFrameIdx}
                  onChange={(e) => setFrameIndex(Number(e.target.value))}
                  className="studio-slider w-full"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                  {(['jawOpen', 'mouthWide', 'browRaise', 'blink'] as (keyof FaceFrame)[]).map(
                    (key) => (
                      <label key={key} className="block space-y-1">
                        <div className="flex justify-between text-xs font-mono-tabular">
                          <span className="text-[#a1a7b3]">{key}</span>
                          <span className="text-[#eceef0]">
                            {activeSample[key].toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={key === 'jawOpen' ? 1.4 : 1}
                          step={0.01}
                          value={activeSample[key]}
                          onChange={(e) =>
                            onUpdateRigFrame(activeRig.id, clampedFrameIdx, {
                              [key]: Number(e.target.value),
                            })
                          }
                          className="studio-slider w-full"
                        />
                      </label>
                    )
                  )}
                </div>
              </div>
            </section>

            {/* Measured bone driver table */}
            <section className="rounded-lg border border-white/8 bg-[#181a1e] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#eceef0]">
                    Live Bone Driver Evaluation (GAIN = 2.0)
                  </h3>
                  <p className="text-xs text-[#707784]">
                    Indices always resolve from armature.rigBoneNames. Jaw and lower-lip share identical local-Z degrees.
                  </p>
                </div>
                {driverEval.jawHardCapHit && (
                  <span className="font-mono-tabular text-xs text-[#e09f3e]">
                    Hard cap active: {driverEval.jawRawAngleDeg.toFixed(1)}° → −15.0°
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/8 bg-[#15171b] text-[#707784]">
                    <tr>
                      <th className="px-4 py-2 font-medium">rigBoneIndex</th>
                      <th className="px-4 py-2 font-medium">Bone name</th>
                      <th className="px-4 py-2 font-medium">Axis</th>
                      <th className="px-4 py-2 font-medium text-right">Output</th>
                      <th className="px-4 py-2 font-medium">Driver rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {driverEval.bones.map((row) => (
                      <tr key={row.boneName} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2 font-mono-tabular text-[#707784]">
                          [{row.rigBoneIndex}]
                        </td>
                        <td className="px-4 py-2 font-mono-tabular text-[#eceef0]">
                          {row.boneName}
                        </td>
                        <td className="px-4 py-2 text-[#a1a7b3] whitespace-nowrap">
                          {row.axis}
                        </td>
                        <td
                          className={`px-4 py-2 font-mono-tabular text-right whitespace-nowrap ${
                            row.clamped ? 'text-[#e09f3e]' : 'text-[#eceef0]'
                          }`}
                        >
                          {row.value.toFixed(2)} {row.unit}
                        </td>
                        <td className="px-4 py-2 text-[#707784]">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
