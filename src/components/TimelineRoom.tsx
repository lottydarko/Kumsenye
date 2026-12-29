import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatShortTimecode, formatTimecode, framesToSeconds } from '../lib/timecode';
import type {
  CastHead,
  DialogueClip,
  HeadLandmarks,
  RigLibraryEntry,
  StageCameraShot,
  TimelineClip,
  TimelineScene,
  TimelineTrack,
  TrackKind,
} from '../types/kumsenye';
import { ClipInspector } from './ClipInspector';
import { PerformanceMonitor } from './PerformanceMonitor';

interface TimelineRoomProps {
  scene: TimelineScene;
  cast: CastHead[];
  rigs: RigLibraryEntry[];
  playheadFrame: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  audioMuted: boolean;
  selectedClipId: string | null;
  onSetPlayhead: (frame: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onToggleMute: () => void;
  onSelectClip: (clipId: string | null) => void;
  onUpdateClip: (clipId: string, patch: Partial<TimelineClip>) => void;
  onUpdateScene: (patch: Partial<TimelineScene>) => void;
  onAddClip: (kind: TrackKind, startFrame?: number, trackId?: string) => void;
  onDuplicateClip: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  onToggleTrackMute: (trackId: string) => void;
  onToggleTrackSolo: (trackId: string) => void;
  onImportJsonFile: (file: File) => void;
  onUploadRigForClip: (clipId: string, file: File) => void;
  onJumpToHead: (castId: string) => void;
  landmarkOverrides: Record<string, HeadLandmarks>;
  onUpdateLandmarks: (castId: string, next: HeadLandmarks) => void;
  shots?: StageCameraShot[];
  onSelectShot?: (shotId: string) => void;
  onNotify?: (msg: string) => void;
}

interface DragState {
  mode: 'move' | 'trim-left' | 'trim-right' | 'scrub';
  clipId?: string;
  startX: number;
  origStart?: number;
  origDuration?: number;
}

export function TimelineRoom({
  scene,
  cast,
  rigs,
  playheadFrame,
  isPlaying,
  loopEnabled,
  audioMuted,
  selectedClipId,
  onSetPlayhead,
  onTogglePlay,
  onToggleLoop,
  onToggleMute,
  onSelectClip,
  onUpdateClip,
  onUpdateScene,
  onAddClip,
  onDuplicateClip,
  onDeleteClip,
  onToggleTrackMute,
  onToggleTrackSolo,
  onImportJsonFile,
  onUploadRigForClip,
  onJumpToHead,
  landmarkOverrides,
  onUpdateLandmarks,
  shots = [],
  onSelectShot,
  onNotify,
}: TimelineRoomProps) {
  const [pxPerFrame, setPxPerFrame] = useState(2.8);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [exportingAnimatic, setExportingAnimatic] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const castMap = new Map(cast.map((c) => [c.id, c]));
  const rigMap = new Map(rigs.map((r) => [r.id, r]));

  const selectedClip = scene.clips.find((c) => c.id === selectedClipId) ?? null;
  const anySolo = scene.tracks.some((t) => t.solo);

  // Active dialogue clip at the current playhead frame
  const activeDialogue =
    scene.clips.find((c): c is DialogueClip => {
      if (c.kind !== 'dialogue') return false;
      const track = scene.tracks.find((t) => t.id === c.trackId);
      if (track?.muted || (anySolo && !track?.solo)) return false;
      return playheadFrame >= c.startFrame && playheadFrame < c.startFrame + c.durationFrames;
    }) ?? null;

  const selectedDialogue = selectedClip?.kind === 'dialogue' ? selectedClip : null;

  const totalWidth = Math.max(820, Math.ceil(scene.durationFrames * pxPerFrame) + 60);

  // Pointer drag handling for move, edge trim, and playhead scrubbing
  useEffect(() => {
    if (!drag) return;

    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.startX;
      const deltaFrames = Math.round(dx / pxPerFrame);

      if (drag.mode === 'scrub') {
        const el = scrollerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = e.clientX - rect.left + el.scrollLeft;
        const frame = Math.max(0, Math.min(scene.durationFrames - 1, Math.round(x / pxPerFrame)));
        onSetPlayhead(frame);
        return;
      }

      if (!drag.clipId || drag.origStart === undefined || drag.origDuration === undefined) return;

      if (drag.mode === 'move') {
        const nextStart = Math.max(
          0,
          Math.min(scene.durationFrames - drag.origDuration, drag.origStart + deltaFrames)
        );
        onUpdateClip(drag.clipId, { startFrame: nextStart });
      } else if (drag.mode === 'trim-left') {
        const maxShift = drag.origDuration - 6;
        const shift = Math.max(-drag.origStart, Math.min(maxShift, deltaFrames));
        onUpdateClip(drag.clipId, {
          startFrame: drag.origStart + shift,
          durationFrames: drag.origDuration - shift,
        });
      } else if (drag.mode === 'trim-right') {
        const nextDur = Math.max(
          6,
          Math.min(scene.durationFrames - drag.origStart, drag.origDuration + deltaFrames)
        );
        onUpdateClip(drag.clipId, { durationFrames: nextDur });
      }
    };

    const handleUp = () => setDrag(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [drag, pxPerFrame, scene.durationFrames, onSetPlayhead, onUpdateClip]);

  const startScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left + el.scrollLeft;
    const frame = Math.max(0, Math.min(scene.durationFrames - 1, Math.round(x / pxPerFrame)));
    onSetPlayhead(frame);
    setDrag({ mode: 'scrub', startX: e.clientX });
  };

  // Ruler tick spacing chosen dynamically from zoom level
  const majorStep = pxPerFrame < 1.8 ? 48 : pxPerFrame < 3.4 ? 24 : 12;
  const minorStep = majorStep / 2;
  const majorTicks: number[] = [];
  for (let f = 0; f <= scene.durationFrames; f += majorStep) majorTicks.push(f);
  const minorTicks: number[] = [];
  for (let f = 0; f <= scene.durationFrames; f += minorStep) {
    if (f % majorStep !== 0) minorTicks.push(f);
  }

  const clipColor = (clip: TimelineClip) => {
    if (clip.kind === 'dialogue') {
      return {
        bg: 'bg-[#e09f3e]/16 hover:bg-[#e09f3e]/22',
        border: selectedClipId === clip.id ? 'border-[#e09f3e]' : 'border-[#e09f3e]/45',
        accent: '#E09F3E',
      };
    }
    if (clip.kind === 'sfx') {
      return {
        bg: 'bg-[#5e92b8]/18 hover:bg-[#5e92b8]/26',
        border: selectedClipId === clip.id ? 'border-[#8bc0e6]' : 'border-[#5e92b8]/50',
        accent: '#5E92B8',
      };
    }
    return {
      bg: 'bg-[#6e9b7b]/16 hover:bg-[#6e9b7b]/24',
      border: selectedClipId === clip.id ? 'border-[#9ad0a9]' : 'border-[#6e9b7b]/48',
      accent: '#6E9B7B',
    };
  };

  const trackCounts = (track: TimelineTrack) =>
    scene.clips.filter((c) => c.trackId === track.id).length;

  return (
    <div className="space-y-4">
      {/* Compact Scene Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-semibold text-[#eceef0] tracking-tight truncate">
            {scene.title}
          </h1>
          <p className="text-xs text-[#707784] mt-0.5">
            {scene.clips.filter((c) => c.kind === 'dialogue').length} dialogue lines
            {' · '}
            {scene.clips.filter((c) => c.kind === 'sfx').length} SFX hits
            {' · '}
            {scene.clips.filter((c) => c.kind === 'music').length} music bits
            {' · '}
            <span className="font-mono-tabular">
              {scene.durationFrames}f ({framesToSeconds(scene.durationFrames)}s @ 24 fps)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJsonFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181a1e] px-3 py-1.5 text-xs font-medium text-[#d4d8df] hover:bg-[#22252b] cursor-pointer whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => onAddClip('dialogue', playheadFrame)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#e09f3e]/40 bg-[#e09f3e]/14 px-3 py-1.5 text-xs font-medium text-[#f1c47d] hover:bg-[#e09f3e]/22 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Dialogue
          </button>
          <button
            type="button"
            onClick={() => onAddClip('sfx', playheadFrame)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#5e92b8]/40 bg-[#5e92b8]/14 px-3 py-1.5 text-xs font-medium text-[#9ec8e6] hover:bg-[#5e92b8]/22 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            SFX Hit
          </button>
          <button
            type="button"
            onClick={() => onAddClip('music', playheadFrame)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#6e9b7b]/40 bg-[#6e9b7b]/14 px-3 py-1.5 text-xs font-medium text-[#a3d0b0] hover:bg-[#6e9b7b]/22 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Music Bit
          </button>
          <button
            type="button"
            disabled={exportingAnimatic}
            onClick={() => {
              if (exportingAnimatic) return;
              const downloadJsonFallback = () => {
                const payload = {
                  app: 'kumsenye-animatic',
                  scene: scene.title,
                  fps: 24,
                  durationFrames: scene.durationFrames,
                  shots,
                  dialogue: scene.clips.filter((c) => c.kind === 'dialogue'),
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${scene.id}-animatic.json`;
                a.click();
                URL.revokeObjectURL(url);
                onNotify?.('Exported animatic shot-sheet JSON.');
              };

              if (typeof MediaRecorder === 'undefined') {
                downloadJsonFallback();
                return;
              }
              setExportingAnimatic(true);
              const canvas = document.createElement('canvas');
              canvas.width = 640;
              canvas.height = 360;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                setExportingAnimatic(false);
                downloadJsonFallback();
                return;
              }
              const stream = canvas.captureStream(12);
              const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
                ? 'video/webm;codecs=vp9'
                : 'video/webm';
              const recorder = new MediaRecorder(stream, { mimeType });
              const chunks: BlobPart[] = [];
              recorder.ondataavailable = (ev) => {
                if (ev.data.size > 0) chunks.push(ev.data);
              };
              recorder.onstop = () => {
                setExportingAnimatic(false);
                const blob = new Blob(chunks, { type: 'video/webm' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${scene.id}-animatic.webm`;
                a.click();
                URL.revokeObjectURL(url);
                onNotify?.(`Exported ${scene.id}-animatic.webm (12 fps on-twos).`);
              };
              recorder.start();
              // Render stepped animatic preview frames fast (~30ms per beat)
              const totalFrames = Math.min(scene.durationFrames, 480);
              const step = 12;
              let frame = 0;
              const drawNext = () => {
                const shot = shots.find(
                  (s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames
                );
                const dlg = scene.clips.find(
                  (c): c is DialogueClip =>
                    c.kind === 'dialogue' &&
                    frame >= c.startFrame &&
                    frame < c.startFrame + c.durationFrames
                );
                ctx.fillStyle =
                  shot?.lighting === 'THE COLD'
                    ? '#11171d'
                    : shot?.lighting === 'THE SIGNAL'
                      ? '#101814'
                      : '#17120e';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.strokeStyle = 'rgba(224,159,62,0.35)';
                ctx.lineWidth = 2;
                ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

                ctx.fillStyle = '#e09f3e';
                ctx.font = '600 18px sans-serif';
                ctx.fillText(
                  shot ? `${shot.name} · ${shot.framing}` : scene.title,
                  42,
                  66
                );
                ctx.fillStyle = '#a39a8e';
                ctx.font = '13px monospace';
                ctx.fillText(
                  `${shot ? `${shot.setId} · ${shot.lighting}` : 'THE ROOM'} · ${formatTimecode(frame)}`,
                  42,
                  92
                );

                ctx.fillStyle = '#f2ece2';
                ctx.font = '500 20px sans-serif';
                const speakerName = dlg ? castMap.get(dlg.castId)?.name ?? dlg.castId : 'Silent Beat';
                ctx.fillText(speakerName, 42, 232);
                ctx.fillStyle = '#d4cdc2';
                ctx.font = '15px sans-serif';
                const line = dlg ? dlg.transcript : '(Stage blocking / hold)';
                ctx.fillText(line.slice(0, 62), 42, 266);
                if (line.length > 62) {
                  ctx.fillText(line.slice(62, 124), 42, 290);
                }

                frame += step;
                if (frame < totalFrames) {
                  window.setTimeout(drawNext, 35);
                } else {
                  recorder.stop();
                }
              };
              drawNext();
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#14100d] hover:bg-[#e9ad53] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5" />
            {exportingAnimatic ? 'Rendering...' : 'Export Animatic'}
          </button>
        </div>
      </div>

      {/* Upper Split: Monitor + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-4 items-stretch">
        <PerformanceMonitor
          playheadFrame={playheadFrame}
          activeDialogue={activeDialogue}
          selectedDialogue={selectedDialogue}
          cast={cast}
          rigs={rigs}
          landmarkOverrides={landmarkOverrides}
          onUpdateLandmarks={onUpdateLandmarks}
          onSeekFrame={onSetPlayhead}
        />
        <ClipInspector
          scene={scene}
          selectedClip={selectedClip}
          cast={cast}
          rigs={rigs}
          onUpdateClip={onUpdateClip}
          onUpdateScene={onUpdateScene}
          onDuplicateClip={onDuplicateClip}
          onDeleteClip={onDeleteClip}
          onUploadRigForClip={onUploadRigForClip}
          onJumpToHead={onJumpToHead}
        />
      </div>

      {/* Multi-track Timeline Panel */}
      <section className="rounded-lg border border-white/8 bg-[#181a1e] overflow-hidden">
        {/* Transport Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#15171b] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetPlayhead(0)}
              className="rounded p-1.5 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
              title="Jump to start (Home)"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSetPlayhead(Math.max(0, playheadFrame - 1))}
              className="rounded p-1.5 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
              title="Step −1 frame (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer whitespace-nowrap"
              title="Play / Pause (Space)"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => onSetPlayhead(Math.min(scene.durationFrames - 1, playheadFrame + 1))}
              className="rounded p-1.5 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
              title="Step +1 frame (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSetPlayhead(scene.durationFrames - 1)}
              className="rounded p-1.5 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
              title="Jump to end (End)"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <div className="ml-3 flex items-baseline gap-2.5 border-l border-white/10 pl-3 font-mono-tabular">
              <span className="text-sm font-medium text-[#eceef0]">
                {formatTimecode(playheadFrame)}
              </span>
              <span className="text-xs text-[#707784]">
                F {String(playheadFrame).padStart(4, '0')} / {scene.durationFrames}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLoop}
              className={`rounded-md border px-2 py-1 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                loopEnabled
                  ? 'border-[#e09f3e]/50 bg-[#e09f3e]/12 text-[#e09f3e]'
                  : 'border-white/10 text-[#a1a7b3] hover:text-[#eceef0]'
              }`}
              title="Loop playback"
            >
              <Repeat className="h-3.5 w-3.5" />
              Loop
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className={`rounded-md border px-2 py-1 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                audioMuted
                  ? 'border-white/10 text-[#707784]'
                  : 'border-white/10 text-[#eceef0] hover:bg-white/5'
              }`}
              title="Toggle Web Audio cue previews"
            >
              {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {audioMuted ? 'Muted' : 'Audio On'}
            </button>
            <div className="flex items-center gap-1 border-l border-white/10 pl-2">
              <button
                type="button"
                onClick={() => setPxPerFrame((z) => Math.max(1.2, +(z - 0.6).toFixed(1)))}
                className="rounded p-1 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPxPerFrame((z) => Math.min(7, +(z + 0.6).toFixed(1)))}
                className="rounded p-1 text-[#a1a7b3] hover:bg-white/6 hover:text-[#eceef0] cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Track Headers + Scrollable Lanes */}
        <div className="grid grid-cols-[172px_minmax(0,1fr)]">
          {/* Left Track Headers */}
          <div className="border-r border-white/8 bg-[#15171b]">
            <div className="h-8 flex items-center px-3 border-b border-white/8 text-[11px] font-mono-tabular text-[#707784]">
              24 fps · ruler
            </div>
            {scene.tracks.map((track) => {
              const count = trackCounts(track);
              const dotColor =
                track.kind === 'dialogue'
                  ? '#E09F3E'
                  : track.kind === 'sfx'
                    ? '#5E92B8'
                    : '#6E9B7B';
              return (
                <div
                  key={track.id}
                  className="h-[62px] flex flex-col justify-center gap-1.5 px-3 border-b border-white/8 last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="h-2 w-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="text-xs font-medium text-[#eceef0] truncate">
                        {track.name}
                      </span>
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#707784] shrink-0">
                      {count}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTrackMute(track.id)}
                      className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] border cursor-pointer transition-colors ${
                        track.muted
                          ? 'border-[#d9534f]/50 bg-[#d9534f]/15 text-[#f09a97]'
                          : 'border-white/8 text-[#707784] hover:text-[#eceef0]'
                      }`}
                      title="Mute track"
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleTrackSolo(track.id)}
                      className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] border cursor-pointer transition-colors ${
                        track.solo
                          ? 'border-[#e09f3e]/60 bg-[#e09f3e]/18 text-[#f1c47d]'
                          : 'border-white/8 text-[#707784] hover:text-[#eceef0]'
                      }`}
                      title="Solo track"
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddClip(track.kind, playheadFrame, track.id)}
                      className="ml-auto rounded p-0.5 text-[#707784] hover:text-[#eceef0] cursor-pointer"
                      title={`Add ${track.kind} event at playhead`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="h-[44px] flex items-center justify-between px-3 border-t border-white/8 bg-[#141210]">
              <span className="text-xs font-medium text-[#c9c0b3]">Shots</span>
              <span className="font-mono-tabular text-[10px] text-[#7a736a]">
                {shots.length}
              </span>
            </div>
          </div>

          {/* Right Scrollable Time Grid */}
          <div ref={scrollerRef} className="overflow-x-auto relative select-none bg-[#121316]">
            <div className="relative" style={{ width: totalWidth }}>
              {/* Ruler */}
              <div
                onPointerDown={startScrub}
                className="relative h-8 border-b border-white/8 bg-[#15171b] cursor-ew-resize"
              >
                {minorTicks.map((f) => (
                  <div
                    key={f}
                    className="absolute bottom-0 h-2 w-px bg-white/10"
                    style={{ left: f * pxPerFrame }}
                  />
                ))}
                {majorTicks.map((f) => (
                  <div
                    key={f}
                    className="absolute top-0 bottom-0"
                    style={{ left: f * pxPerFrame }}
                  >
                    <div className="absolute bottom-0 h-3.5 w-px bg-white/25" />
                    <span className="absolute top-1.5 left-1.5 font-mono-tabular text-[10px] text-[#707784] whitespace-nowrap">
                      {formatShortTimecode(f)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Lanes */}
              {scene.tracks.map((track) => {
                const laneClips = scene.clips.filter((c) => c.trackId === track.id);
                const mutedLane = track.muted || (anySolo && !track.solo);
                return (
                  <div
                    key={track.id}
                    onDoubleClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickFrame = Math.max(
                        0,
                        Math.min(
                          scene.durationFrames - 24,
                          Math.round((e.clientX - rect.left) / pxPerFrame)
                        )
                      );
                      onAddClip(track.kind, clickFrame, track.id);
                    }}
                    className={`relative h-[62px] border-b border-white/8 last:border-b-0 ${
                      mutedLane ? 'opacity-40' : ''
                    }`}
                  >
                    {/* vertical major frame guides */}
                    {majorTicks.map((f) => (
                      <div
                        key={f}
                        className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/[0.04]"
                        style={{ left: f * pxPerFrame }}
                      />
                    ))}

                    {laneClips.map((clip) => {
                      const style = clipColor(clip);
                      const widthPx = Math.max(24, clip.durationFrames * pxPerFrame);
                      const speaker =
                        clip.kind === 'dialogue' ? castMap.get(clip.castId) : undefined;
                      const unboundRig =
                        clip.kind === 'dialogue' && (!clip.rigId || !rigMap.has(clip.rigId));

                      return (
                        <div
                          key={clip.id}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectClip(clip.id);
                            setDrag({
                              mode: 'move',
                              clipId: clip.id,
                              startX: e.clientX,
                              origStart: clip.startFrame,
                              origDuration: clip.durationFrames,
                            });
                          }}
                          className={`group absolute top-2 bottom-2 rounded-[5px] border transition-colors cursor-grab active:cursor-grabbing overflow-hidden ${style.bg} ${style.border}`}
                          style={{
                            left: clip.startFrame * pxPerFrame,
                            width: widthPx,
                          }}
                          title={`${clip.label} · ${clip.startFrame}f–${clip.startFrame + clip.durationFrames}f`}
                        >
                          {/* Subtle inline speech-energy mini sparkline for dialogue clips */}
                          {clip.kind === 'dialogue' && clip.rigId && rigMap.has(clip.rigId) && (
                            <MiniRigBar
                              frames={rigMap.get(clip.rigId)!.data.frames}
                              trimIn={clip.trimInFrame}
                              durationFrames={clip.durationFrames}
                            />
                          )}

                          {/* Trim handles */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              setDrag({
                                mode: 'trim-left',
                                clipId: clip.id,
                                startX: e.clientX,
                                origStart: clip.startFrame,
                                origDuration: clip.durationFrames,
                              });
                            }}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/25"
                          />
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onSelectClip(clip.id);
                              setDrag({
                                mode: 'trim-right',
                                clipId: clip.id,
                                startX: e.clientX,
                                origStart: clip.startFrame,
                                origDuration: clip.durationFrames,
                              });
                            }}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/25"
                          />

                          <div className="relative z-10 h-full flex flex-col justify-center px-2.5 pointer-events-none">
                            <span className="text-[11px] font-medium text-[#eceef0] truncate leading-tight">
                              {clip.label}
                            </span>
                            <span className="font-mono-tabular text-[10px] text-[#a1a7b3] truncate leading-tight mt-0.5">
                              {speaker
                                ? `${speaker.name}${unboundRig ? ' · unbound' : ''}`
                                : clip.kind === 'sfx'
                                  ? clip.category
                                  : `${clip.durationFrames}f cue`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Synced Camera Shot Track */}
              <div className="relative h-[44px] border-t border-white/8 bg-[#141210]">
                {shots.map((shot) => {
                  const widthPx = Math.max(40, shot.durationFrames * pxPerFrame);
                  const isActive =
                    playheadFrame >= shot.startFrame &&
                    playheadFrame < shot.startFrame + shot.durationFrames;
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      onClick={() => {
                        onSetPlayhead(shot.startFrame);
                        onSelectShot?.(shot.id);
                      }}
                      className={`absolute top-1.5 bottom-1.5 rounded-[4px] border px-2 text-left overflow-hidden cursor-pointer transition-colors ${
                        isActive
                          ? 'border-[#7fa7c4] bg-[#7fa7c4]/22 text-[#f0f4f7]'
                          : 'border-white/15 bg-[#221f1c] text-[#b8afa2] hover:bg-[#2b2722]'
                      }`}
                      style={{ left: shot.startFrame * pxPerFrame, width: widthPx }}
                      title={`${shot.name} · ${shot.setId} · ${shot.lighting}`}
                    >
                      <div className="truncate text-[10px] font-medium leading-tight">
                        {shot.name}
                      </div>
                      <div className="truncate font-mono-tabular text-[9px] text-[#8d857a] leading-tight">
                        {shot.lighting}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Playhead vertical needle */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-[1.5px] bg-[#e09f3e] z-20"
                style={{ left: playheadFrame * pxPerFrame }}
              >
                <div className="absolute -top-0 -left-[5px] h-2.5 w-[11px] bg-[#e09f3e] rounded-b-[2px]" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function MiniRigBar({
  frames,
  trimIn,
  durationFrames,
}: {
  frames: { jawOpen: number }[];
  trimIn: number;
  durationFrames: number;
}) {
  const sampleCount = 24;
  const bars: number[] = [];
  for (let i = 0; i < sampleCount; i += 1) {
    const idx = Math.min(
      frames.length - 1,
      Math.max(0, trimIn + Math.floor((i / sampleCount) * durationFrames))
    );
    bars.push(Math.min(1, frames[idx]?.jawOpen ?? 0));
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 flex items-end gap-[1px] px-1 opacity-30">
      {bars.map((v, idx) => (
        <div
          key={idx}
          className="flex-1 bg-[#e09f3e] rounded-t-[1px]"
          style={{ height: `${Math.max(8, Math.round(v * 100))}%` }}
        />
      ))}
    </div>
  );
}
