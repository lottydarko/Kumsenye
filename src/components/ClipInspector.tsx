import { useRef } from 'react';
import { Copy, Trash2, Upload, Volume2 } from 'lucide-react';
import { playUploadedAudioUrl, triggerCueAtPlayhead } from '../lib/audioEngine';
import { framesToSeconds } from '../lib/timecode';
import type {
  CastHead,
  DialogueClip,
  MusicClip,
  RigLibraryEntry,
  SfxCategory,
  SfxClip,
  TimelineClip,
  TimelineScene,
} from '../types/kumsenye';

interface ClipInspectorProps {
  scene: TimelineScene;
  selectedClip: TimelineClip | null;
  cast: CastHead[];
  rigs: RigLibraryEntry[];
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onUpdateScene: (patch: Partial<TimelineScene>) => void;
  onDuplicateClip: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  onUploadRigForClip: (clipId: string, file: File) => void;
  onJumpToHead: (castId: string) => void;
}

const SFX_CATEGORIES: SfxCategory[] = [
  'Chime',
  'Door',
  'Footstep',
  'Foley',
  'Impact',
  'Cloth',
  'Room Tone',
];

export function ClipInspector({
  scene,
  selectedClip,
  cast,
  rigs,
  onUpdateClip,
  onUpdateScene,
  onDuplicateClip,
  onDeleteClip,
  onUploadRigForClip,
  onJumpToHead,
}: ClipInspectorProps) {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const rigInputRef = useRef<HTMLInputElement>(null);

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClip) return;
    const objectUrl = URL.createObjectURL(file);
    onUpdateClip(selectedClip.id, {
      audioFileName: file.name,
      audioObjectUrl: objectUrl,
    });
    e.target.value = '';
  };

  const handleRigUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedClip) return;
    onUploadRigForClip(selectedClip.id, file);
    e.target.value = '';
  };

  if (!selectedClip) {
    return (
      <aside className="flex flex-col rounded-lg border border-white/8 bg-[#181a1e] p-4 gap-4 min-w-0">
        <div>
          <h2 className="font-display text-base font-semibold text-[#eceef0]">Scene Inspector</h2>
          <p className="text-xs text-[#707784]">Select any event on the timeline to edit its binding or timing.</p>
        </div>

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs text-[#a1a7b3]">Scene title</span>
            <input
              type="text"
              value={scene.title}
              onChange={(e) => onUpdateScene({ title: e.target.value })}
              className="w-full rounded-md border border-white/10 bg-[#121316] px-3 py-2 text-sm text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#a1a7b3]">Scene note</span>
            <textarea
              rows={3}
              value={scene.description}
              onChange={(e) => onUpdateScene({ description: e.target.value })}
              className="w-full rounded-md border border-white/10 bg-[#121316] px-3 py-2 text-sm text-[#eceef0] focus:border-[#e09f3e] focus:outline-none resize-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#a1a7b3]">Duration (frames @ 24 fps)</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={48}
                max={3600}
                step={24}
                value={scene.durationFrames}
                onChange={(e) => {
                  const val = Math.max(48, Math.min(3600, Math.round(Number(e.target.value) || 240)));
                  onUpdateScene({ durationFrames: val, outFrame: Math.min(val, scene.outFrame || val) });
                }}
                className="w-full rounded-md border border-white/10 bg-[#121316] px-3 py-1.5 font-mono-tabular text-sm text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
              />
              <span className="font-mono-tabular text-xs text-[#707784] whitespace-nowrap">
                {framesToSeconds(scene.durationFrames)}s
              </span>
            </div>
          </label>
        </div>

        <div className="mt-auto border-t border-white/8 pt-3 text-xs text-[#707784] space-y-1">
          <div className="flex justify-between">
            <span>Contract rate</span>
            <span className="font-mono-tabular text-[#a1a7b3]">24 fps (frozen)</span>
          </div>
          <div className="flex justify-between">
            <span>Driver GAIN</span>
            <span className="font-mono-tabular text-[#a1a7b3]">2.0 (frozen)</span>
          </div>
          <div className="flex justify-between">
            <span>Timeline events</span>
            <span className="font-mono-tabular text-[#a1a7b3]">{scene.clips.length}</span>
          </div>
        </div>
      </aside>
    );
  }

  const riggableCast = cast.filter((c) => c.canBindDialogue);
  const kindLabel =
    selectedClip.kind === 'dialogue'
      ? 'Dialogue Line'
      : selectedClip.kind === 'sfx'
        ? 'SFX Hit'
        : 'Music Bit';

  return (
    <aside className="flex flex-col rounded-lg border border-white/8 bg-[#181a1e] p-4 gap-3.5 min-w-0">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-[#707784]">{kindLabel}</div>
          <h2 className="font-display text-base font-semibold text-[#eceef0] truncate">
            {selectedClip.label}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDuplicateClip(selectedClip.id)}
            className="rounded-md border border-white/10 bg-[#1e2026] p-1.5 text-[#a1a7b3] hover:text-[#eceef0] cursor-pointer"
            title="Duplicate event"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteClip(selectedClip.id)}
            className="rounded-md border border-white/10 bg-[#1e2026] p-1.5 text-[#a1a7b3] hover:text-[#e07272] cursor-pointer"
            title="Delete event"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Common label + timing */}
      <div className="space-y-2.5">
        <label className="block space-y-1">
          <span className="text-xs text-[#a1a7b3]">Label</span>
          <input
            type="text"
            value={selectedClip.label}
            onChange={(e) => onUpdateClip(selectedClip.id, { label: e.target.value })}
            className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-sm text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs text-[#a1a7b3]">Start frame</span>
            <input
              type="number"
              min={0}
              max={Math.max(0, scene.durationFrames - 1)}
              value={selectedClip.startFrame}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, {
                  startFrame: Math.max(0, Math.round(Number(e.target.value) || 0)),
                })
              }
              className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#a1a7b3]">Duration (f)</span>
            <input
              type="number"
              min={1}
              max={scene.durationFrames}
              value={selectedClip.durationFrames}
              onChange={(e) =>
                onUpdateClip(selectedClip.id, {
                  durationFrames: Math.max(1, Math.round(Number(e.target.value) || 1)),
                })
              }
              className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#a1a7b3]">Level</span>
            <span className="font-mono-tabular text-[#eceef0]">
              {selectedClip.gainDb > 0 ? `+${selectedClip.gainDb}` : selectedClip.gainDb} dB
            </span>
          </div>
          <input
            type="range"
            min={-24}
            max={6}
            step={0.5}
            value={selectedClip.gainDb}
            onChange={(e) => onUpdateClip(selectedClip.id, { gainDb: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </label>
      </div>

      {/* Type-specific controls */}
      {selectedClip.kind === 'dialogue' && (
        <DialogueFields
          clip={selectedClip}
          riggableCast={riggableCast}
          rigs={rigs}
          onUpdate={(patch) => onUpdateClip(selectedClip.id, patch)}
          onUploadRig={() => rigInputRef.current?.click()}
          onJumpToHead={() => onJumpToHead(selectedClip.castId)}
        />
      )}

      {selectedClip.kind === 'sfx' && (
        <SfxFields
          clip={selectedClip}
          onUpdate={(patch) => onUpdateClip(selectedClip.id, patch)}
        />
      )}

      {selectedClip.kind === 'music' && (
        <MusicFields
          clip={selectedClip}
          onUpdate={(patch) => onUpdateClip(selectedClip.id, patch)}
        />
      )}

      {/* Audio attachment / preview */}
      <div className="mt-auto border-t border-white/8 pt-3 flex items-center gap-2">
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleAudioUpload}
        />
        <input
          ref={rigInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleRigUpload}
        />
        <button
          type="button"
          onClick={() => audioInputRef.current?.click()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#1e2026] px-2.5 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-[#252830] cursor-pointer whitespace-nowrap truncate"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{selectedClip.audioFileName ?? 'Attach Audio'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (selectedClip.kind === 'dialogue') {
              if (selectedClip.audioObjectUrl) {
                playUploadedAudioUrl(selectedClip.audioObjectUrl, selectedClip.gainDb);
              }
            } else {
              triggerCueAtPlayhead(selectedClip);
            }
          }}
          disabled={selectedClip.kind === 'dialogue' && !selectedClip.audioObjectUrl}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1e2026] px-2.5 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-[#252830] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          title="Audition audio cue"
        >
          <Volume2 className="h-3.5 w-3.5" />
          Play
        </button>
      </div>
    </aside>
  );
}

function DialogueFields({
  clip,
  riggableCast,
  rigs,
  onUpdate,
  onUploadRig,
  onJumpToHead,
}: {
  clip: DialogueClip;
  riggableCast: CastHead[];
  rigs: RigLibraryEntry[];
  onUpdate: (patch: Partial<DialogueClip>) => void;
  onUploadRig: () => void;
  onJumpToHead: () => void;
}) {
  return (
    <div className="space-y-2.5 border-t border-white/8 pt-3">
      <label className="block space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#a1a7b3]">Cast member</span>
          <button
            type="button"
            onClick={onJumpToHead}
            className="text-[11px] text-[#e09f3e] hover:underline cursor-pointer"
          >
            Inspect head
          </button>
        </div>
        <select
          value={clip.castId}
          onChange={(e) => onUpdate({ castId: e.target.value })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
        >
          {riggableCast.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} · {h.kind === 'vsplat' ? `${h.facialBones} facial` : 'morph statue'}
            </option>
          ))}
        </select>
      </label>

      <label className="block space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#a1a7b3]">Bound rig file</span>
          <button
            type="button"
            onClick={onUploadRig}
            className="text-[11px] text-[#e09f3e] hover:underline cursor-pointer"
          >
            Import JSON
          </button>
        </div>
        <select
          value={clip.rigId ?? ''}
          onChange={(e) => onUpdate({ rigId: e.target.value || null })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
        >
          <option value="">Unbound (fails proof gate)</option>
          {rigs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label} ({r.data.frames.length}f)
            </option>
          ))}
        </select>
      </label>

      <label className="block space-y-1">
        <span className="text-xs text-[#a1a7b3]">Transcript</span>
        <textarea
          rows={2}
          value={clip.transcript}
          onChange={(e) => onUpdate({ transcript: e.target.value })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none resize-none"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-xs text-[#a1a7b3]">Rig trim-in offset (f)</span>
        <input
          type="number"
          min={0}
          max={200}
          value={clip.trimInFrame}
          onChange={(e) => onUpdate({ trimInFrame: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
        />
      </label>
    </div>
  );
}

function SfxFields({
  clip,
  onUpdate,
}: {
  clip: SfxClip;
  onUpdate: (patch: Partial<SfxClip>) => void;
}) {
  return (
    <div className="space-y-2.5 border-t border-white/8 pt-3">
      <label className="block space-y-1">
        <span className="text-xs text-[#a1a7b3]">Foley category</span>
        <select
          value={clip.category}
          onChange={(e) => onUpdate({ category: e.target.value as SfxCategory })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
        >
          {SFX_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-[#a1a7b3]">Sound note</span>
        <textarea
          rows={2}
          value={clip.note}
          onChange={(e) => onUpdate({ note: e.target.value })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none resize-none"
        />
      </label>
    </div>
  );
}

function MusicFields({
  clip,
  onUpdate,
}: {
  clip: MusicClip;
  onUpdate: (patch: Partial<MusicClip>) => void;
}) {
  return (
    <div className="space-y-2.5 border-t border-white/8 pt-3">
      <label className="block space-y-1">
        <span className="text-xs text-[#a1a7b3]">Cue note (sparse bed / sting)</span>
        <textarea
          rows={2}
          value={clip.cueNote}
          onChange={(e) => onUpdate({ cueNote: e.target.value })}
          className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none resize-none"
        />
      </label>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="block space-y-1">
          <span className="text-xs text-[#a1a7b3]">Fade in (f)</span>
          <input
            type="number"
            min={0}
            max={clip.durationFrames}
            value={clip.fadeInFrames}
            onChange={(e) =>
              onUpdate({ fadeInFrames: Math.max(0, Math.round(Number(e.target.value) || 0)) })
            }
            className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-[#a1a7b3]">Fade out (f)</span>
          <input
            type="number"
            min={0}
            max={clip.durationFrames}
            value={clip.fadeOutFrames}
            onChange={(e) =>
              onUpdate({ fadeOutFrames: Math.max(0, Math.round(Number(e.target.value) || 0)) })
            }
            className="w-full rounded-md border border-white/10 bg-[#121316] px-2.5 py-1.5 font-mono-tabular text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
          />
        </label>
      </div>
    </div>
  );
}
