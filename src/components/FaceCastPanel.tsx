import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Lock, Upload } from 'lucide-react';
import type { CastHead, FaceFrame } from '../types/kumsenye';
import { HeadPortrait } from './HeadPortrait';

interface FaceCastPanelProps {
  bodyHead: CastHead;
  allHeads: CastHead[];
}

export function FaceCastPanel({ bodyHead, allHeads }: FaceCastPanelProps) {
  const [castMode, setCastMode] = useState<'own' | 'library' | 'photo'>('own');
  const [selectedFaceId, setSelectedFaceId] = useState<string>(bodyHead.id);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [testFace, setTestFace] = useState<FaceFrame>({
    jawOpen: 0,
    mouthWide: 0,
    browRaise: 0,
    blink: 0,
  });
  const photoInputRef = useRef<HTMLInputElement>(null);

  const castHead = useMemo(() => {
    if (castMode === 'own') return bodyHead;
    if (castMode === 'library') {
      return allHeads.find((h) => h.id === selectedFaceId) ?? bodyHead;
    }
    return null;
  }, [castMode, selectedFaceId, allHeads, bodyHead]);

  // A cast face must carry performance morphs/channels — raw unrigged photo busts cannot export dead.
  const hasPerformanceRig =
    castMode === 'own'
      ? bodyHead.canBindDialogue
      : castMode === 'library'
        ? Boolean(castHead?.canBindDialogue)
        : false;

  const seamStatus = useMemo(() => {
    if (castMode === 'own') {
      return {
        ok: true,
        label: 'Native head — no seam blend needed.',
      };
    }
    if (castMode === 'photo') {
      return {
        ok: false,
        label:
          'Raw photo uploaded — requires Hunyuan3D-2.1 synthesis & morph derivation on Studio backend before neck seam alignment and jaw rigging can be verified.',
      };
    }
    if (castHead && castHead.id !== bodyHead.id) {
      if (!castHead.canBindDialogue) {
        return {
          ok: false,
          label: `${castHead.name} has no performance morphs yet — run morph derivation first. Cannot export a dead face.`,
        };
      }
      return {
        ok: true,
        label: `Aligned by eye line, nose base, jaw pivot & head width (${bodyHead.name} body ← ${castHead.name} face). Neck blend band ready (export metadata only; binary GLB weld runs on Studio).`,
      };
    }
    return { ok: true, label: 'Same actor selected — no cross-cast swap active.' };
  }, [castMode, castHead, bodyHead]);

  const faceSourceName =
    castMode === 'own'
      ? bodyHead.id
      : castMode === 'library'
        ? castHead?.id ?? bodyHead.id
        : photoName
          ? `photo:${photoName}`
          : 'unassigned-photo';

  const handleExportChannelJson = () => {
    if (!hasPerformanceRig) return;
    const activeActor = castMode === 'library' && castHead ? castHead : bodyHead;
    const payload = {
      app: 'kumsenye-face-cast',
      version: 1,
      bodySource: bodyHead.id,
      bodyName: bodyHead.name,
      faceSource: faceSourceName,
      faceName: activeActor.name,
      performanceChannelOrigin: activeActor.kind === 'vsplat' ? 'vsplat-facial-map' : 'arkit-52-morphs',
      alignmentLandmarks: ['eye_line', 'nose_base', 'jaw_pivot', 'head_width'],
      neckBlendBand: castMode === 'own' ? 'native' : 'vertex-blend-ready',
      testSample: testFace,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bodyHead.id}__face-${faceSourceName.replace(/[^a-z0-9-_]+/gi, '_')}.channel.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-lg border border-white/8 bg-[#181a1e] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#eceef0]">
            Face Cast
          </h3>
          <p className="text-[11px] text-[#707784]">
            Put a different actor&apos;s face on a locked body. One face per export — re-casting replaces, never stacks.
          </p>
        </div>
        <span className="font-mono-tabular text-[10px] text-[#e09f3e]">
          {castMode === 'own'
            ? `own face (${bodyHead.name})`
            : `${bodyHead.name} body ← ${castMode === 'library' ? castHead?.name : photoName ?? 'photo'}`}
        </span>
      </div>

      {/* Two Explicit Slots: BODY (locked) + FACE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-md border border-white/8 bg-[#111214] p-3 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784]">
            <span>BODY (LOCKED)</span>
            <Lock className="h-3 w-3 text-[#707784]" />
          </div>
          <div className="flex items-center gap-2.5">
            <HeadPortrait head={bodyHead} className="h-12 w-12 rounded shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[#eceef0]">{bodyHead.name}</div>
              <div className="truncate text-[10px] text-[#707784]">{bodyHead.sourceFormat}</div>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-white/8 bg-[#111214] p-3 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784]">
            <span>FACE (PERFORMER)</span>
            <span className="text-[#e09f3e]">{castMode === 'own' ? 'default' : 'cast'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => {
                setCastMode('own');
                setSelectedFaceId(bodyHead.id);
              }}
              className={`rounded border px-2 py-1 cursor-pointer ${
                castMode === 'own'
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#eceef0]'
                  : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
            >
              Use own face
            </button>
            <button
              type="button"
              onClick={() => setCastMode('library')}
              className={`rounded border px-2 py-1 cursor-pointer ${
                castMode === 'library'
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#eceef0]'
                  : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
            >
              Library head…
            </button>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 cursor-pointer ${
                castMode === 'photo'
                  ? 'border-[#e09f3e]/60 bg-[#e09f3e]/15 text-[#eceef0]'
                  : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
            >
              <Upload className="h-2.5 w-2.5" />
              Photo…
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (photoUrl) URL.revokeObjectURL(photoUrl);
                setPhotoUrl(URL.createObjectURL(file));
                setPhotoName(file.name);
                setCastMode('photo');
                e.target.value = '';
              }}
            />
          </div>

          {castMode === 'library' && (
            <select
              value={selectedFaceId}
              onChange={(e) => setSelectedFaceId(e.target.value)}
              className="w-full rounded border border-white/10 bg-[#181a1e] px-2 py-1 text-[11px] text-[#eceef0]"
            >
              {allHeads.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.canBindDialogue ? 'rigged' : 'no morphs'})
                </option>
              ))}
            </select>
          )}
          {castMode === 'photo' && photoUrl && (
            <div className="flex items-center gap-2 text-[10px] text-[#a1a7b3]">
              <img src={photoUrl} alt="Cast face upload" className="h-8 w-8 rounded object-cover" />
              <span className="truncate">{photoName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Alignment & Seam Check */}
      <div
        className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[11px] ${
          seamStatus.ok
            ? 'border-[#6ec382]/30 bg-[#6ec382]/10 text-[#b7ecc3]'
            : 'border-[#e09f3e]/35 bg-[#e09f3e]/10 text-[#f0cfa0]'
        }`}
      >
        {seamStatus.ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#6ec382]" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#e09f3e]" />
        )}
        <span>{seamStatus.label}</span>
      </div>

      {/* Test Face Preview Sliders */}
      <div className="rounded-md border border-white/8 bg-[#111214] p-3 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#707784]">
          <span>TEST FACE PREVIEW (drives cast face)</span>
          <span>
            {hasPerformanceRig ? 'rig ready' : 'disabled — no morphs'}
          </span>
        </div>
        {(
          [
            ['jawOpen', 'jawOpen'],
            ['mouthWide', 'mouthWide'],
            ['browRaise', 'browRaise'],
            ['blink', 'blink'],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="flex items-center gap-2 text-[10px]">
            <span className="w-20 font-mono-tabular text-[#a1a7b3]">{label}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              disabled={!hasPerformanceRig}
              value={testFace[key]}
              onChange={(e) =>
                setTestFace((prev) => ({ ...prev, [key]: Number(e.target.value) }))
              }
              className="studio-slider flex-1 disabled:opacity-35"
            />
            <span className="w-8 text-right font-mono-tabular text-[#eceef0]">
              {testFace[key].toFixed(2)}
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] text-[#707784]">
          Exports channel JSON with separate <span className="font-mono-tabular">bodySource</span> &amp;{' '}
          <span className="font-mono-tabular">faceSource</span>.
        </span>
        <button
          type="button"
          disabled={!hasPerformanceRig}
          onClick={handleExportChannelJson}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e9b057] disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Export Channel JSON
        </button>
      </div>
    </section>
  );
}
