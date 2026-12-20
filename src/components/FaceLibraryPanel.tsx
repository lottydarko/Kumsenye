import { useMemo, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import {
  clearPersonFaceCaptures,
  evaluateBoundedEmotionDialFromCaptures,
  listPersonFaceCaptures,
  savePersonFaceCapture,
  type CapturedFaceSnapshot,
} from '../lib/faceLibrary';
import type { FaceMuscleConfidence, LiveExpression } from '../lib/faceTracker';
import type { CastHead, FaceFrame } from '../types/kumsenye';

interface FaceLibraryPanelProps {
  head: CastHead;
  liveExpression?: LiveExpression;
  liveMuscleConfidence?: FaceMuscleConfidence | null;
  onApplyDialPose?: (frame: FaceFrame, extras: CapturedFaceSnapshot['extras']) => void;
  compact?: boolean;
}

export function FaceLibraryPanel({
  head,
  liveExpression,
  liveMuscleConfidence,
  onApplyDialPose,
  compact = false,
}: FaceLibraryPanelProps) {
  const [captures, setCaptures] = useState<CapturedFaceSnapshot[]>(() =>
    listPersonFaceCaptures(head.id)
  );
  const [captureLabel, setCaptureLabel] = useState('Natural Smile');
  const [dialValence, setDialValence] = useState(0);
  const [dialArousal, setDialArousal] = useState(0.25);

  // Sync captures whenever switched to a different person
  useMemo(() => {
    const latest = listPersonFaceCaptures(head.id);
    if (
      latest.length !== captures.length ||
      latest[0]?.id !== captures[0]?.id ||
      latest[0]?.castId !== head.id
    ) {
      setCaptures(latest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [head.id]);

  const dialResult = useMemo(
    () => evaluateBoundedEmotionDialFromCaptures(head.id, captures, dialValence, dialArousal),
    [head.id, captures, dialValence, dialArousal]
  );

  const handleCapture = () => {
    if (!liveExpression) return;
    savePersonFaceCapture(head.id, captureLabel, liveExpression, liveMuscleConfidence ?? null);
    setCaptures(listPersonFaceCaptures(head.id));
  };

  const handleClear = () => {
    clearPersonFaceCaptures(head.id);
    setCaptures([]);
  };

  const handleDialChange = (nextV: number, nextA: number) => {
    setDialValence(nextV);
    setDialArousal(nextA);
    if (onApplyDialPose && captures.length > 0) {
      const res = evaluateBoundedEmotionDialFromCaptures(head.id, captures, nextV, nextA);
      onApplyDialPose(res.frame, res.extras);
    }
  };

  const muscleEntries: { key: keyof NonNullable<FaceMuscleConfidence['scores']>; label: string }[] = [
    { key: 'brow', label: 'Brow' },
    { key: 'eyelids', label: 'Eyelids' },
    { key: 'cheeks', label: 'Cheeks' },
    { key: 'nose', label: 'Nose' },
    { key: 'lipCorners', label: 'Corners' },
    { key: 'lips', label: 'Lips' },
    { key: 'jaw', label: 'Jaw' },
    { key: 'chin', label: 'Chin' },
  ];

  return (
    <section className="rounded-lg border border-white/8 bg-[#181a1e] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2.5">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#eceef0]">
            Face Fidelity · {head.name}
          </h3>
          <p className="text-[11px] text-[#7f8694]">
            Per-person captured expressions only. The Emotion Dial never invents outside {head.name}&apos;s own data.
          </p>
        </div>
        <span className="font-mono-tabular text-[11px] text-[#989fab]">
          {captures.length} captured
        </span>
      </div>

      {/* Muscle group clarity meters */}
      {liveMuscleConfidence && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#8d94a0]">
            <span>{liveMuscleConfidence.summaryLine}</span>
            <span>
              Asym L/R corners {liveMuscleConfidence.asymmetries.lipCorners >= 0 ? '+' : ''}
              {liveMuscleConfidence.asymmetries.lipCorners.toFixed(2)}
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {muscleEntries.map((m) => {
              const val = liveMuscleConfidence.scores[m.key];
              const pct = Math.round(val * 100);
              const color = val >= 0.72 ? '#6ec382' : val >= 0.55 ? '#e09f3e' : '#f08080';
              return (
                <div key={m.key} className="rounded bg-[#111214] px-2 py-1 space-y-0.5">
                  <div className="flex items-center justify-between text-[9px] text-[#9ea5b1]">
                    <span>{m.label}</span>
                    <span className="font-mono-tabular" style={{ color }}>
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                  </div>
                </div>
              );
            })}
          </div>
          {liveMuscleConfidence.weakMuscles.length > 0 && (
            <div className="text-[10px] text-[#f5cb84]">
              Weak signal: {liveMuscleConfidence.weakMuscles.join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Live capture bar */}
      {!compact && liveExpression && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={captureLabel}
            onChange={(e) => setCaptureLabel(e.target.value)}
            placeholder="Label (e.g. Smile, Neutral, Surprise)"
            className="flex-1 min-w-[140px] rounded border border-white/12 bg-[#111214] px-2.5 py-1 text-xs text-[#eceef0] focus:border-[#e09f3e] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCapture}
            className="inline-flex items-center gap-1.5 rounded bg-[#e09f3e] px-3 py-1 text-xs font-semibold text-[#111214] hover:bg-[#eab159] cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            Capture for {head.name.split(' ')[0]}
          </button>
          {captures.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded border border-white/12 px-2 py-1 text-[11px] text-[#989fab] hover:text-[#f08080] cursor-pointer"
              title="Clear captures for this person"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Bounded Per-Person Emotion Dial */}
      <div className="rounded border border-white/8 bg-[#111214] p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#eceef0]">
            Bounded Emotion Dial ({head.name.split(' ')[0]} only)
          </span>
          <span
            className={`font-mono-tabular text-[10px] ${
              dialResult.outOfCapturedRange ? 'text-[#e09f3e]' : 'text-[#6ec382]'
            }`}
          >
            {dialResult.outOfCapturedRange ? 'OUT OF CAPTURED RANGE' : 'IN CAPTURED RANGE'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
          <label className="space-y-1">
            <div className="flex justify-between text-[#8d94a0]">
              <span>Valence (tense ↔ warm)</span>
              <span className="font-mono-tabular text-[#eceef0]">
                {dialValence.toFixed(2)} (clamped {dialResult.clampedValence.toFixed(2)})
              </span>
            </div>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={dialValence}
              onChange={(e) => handleDialChange(Number(e.target.value), dialArousal)}
              className="w-full accent-[#e09f3e] cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[#8d94a0]">
              <span>Activation (calm ↔ expressive)</span>
              <span className="font-mono-tabular text-[#eceef0]">
                {dialArousal.toFixed(2)} (clamped {dialResult.clampedArousal.toFixed(2)})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={dialArousal}
              onChange={(e) => handleDialChange(dialValence, Number(e.target.value))}
              className="w-full accent-[#5ea3d9] cursor-pointer"
            />
          </label>
        </div>

        <div className="text-[11px] font-mono-tabular text-[#c7cbd3]">
          {dialResult.rangeNote}
        </div>
        <div className="text-[10px] font-mono-tabular text-[#7f8694]">
          jaw {dialResult.frame.jawOpen.toFixed(2)} · wide {dialResult.frame.mouthWide.toFixed(2)} · brow{' '}
          {dialResult.frame.browRaise.toFixed(2)} · smile {dialResult.extras.smile.toFixed(2)}
        </div>
      </div>

      {/* Captured thumbnails/entries */}
      {captures.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {captures.slice(0, 8).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => handleDialChange(c.valence, c.arousal)}
              className="rounded border border-white/10 bg-[#111214] px-2 py-1 text-[10px] text-[#cfd4dc] hover:border-[#e09f3e]/60 cursor-pointer"
            >
              <span>{c.label}</span>
              <span className="ml-1.5 font-mono-tabular text-[#707784]">
                ({c.valence >= 0 ? '+' : ''}
                {c.valence.toFixed(1)}, {c.arousal.toFixed(1)})
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
