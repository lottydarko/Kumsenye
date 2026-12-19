import type { FaceFrame } from '../types/kumsenye';

interface RigCurveScopeProps {
  frames: FaceFrame[];
  activeFrameIndex: number | null;
  height?: number;
  onSeekLocalFrame?: (localFrame: number) => void;
}

const CHANNELS: { key: keyof FaceFrame; label: string; color: string }[] = [
  { key: 'jawOpen', label: 'jawOpen', color: '#E09F3E' },
  { key: 'mouthWide', label: 'mouthWide', color: '#5E92B8' },
  { key: 'browRaise', label: 'browRaise', color: '#6E9B7B' },
  { key: 'blink', label: 'blink', color: '#C57B7B' },
];

export function RigCurveScope({
  frames,
  activeFrameIndex,
  height = 104,
  onSeekLocalFrame,
}: RigCurveScopeProps) {
  const width = 640;
  const padX = 6;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const makePath = (key: keyof FaceFrame) => {
    if (frames.length === 0) return '';
    return frames
      .map((f, idx) => {
        const x = padX + (frames.length === 1 ? 0 : (idx / (frames.length - 1)) * innerW);
        const clamped = Math.max(0, Math.min(1.25, f[key]));
        const y = padY + innerH - (clamped / 1.15) * innerH;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const markerX =
    activeFrameIndex !== null && frames.length > 0
      ? padX +
        (frames.length === 1
          ? 0
          : (Math.max(0, Math.min(frames.length - 1, activeFrameIndex)) / (frames.length - 1)) *
            innerW)
      : null;

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSeekLocalFrame || frames.length <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekLocalFrame(Math.round(rel * (frames.length - 1)));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {CHANNELS.map((ch) => (
            <span key={ch.key} className="inline-flex items-center gap-1.5 text-[#a1a7b3]">
              <span
                className="inline-block h-[2px] w-3 rounded-full"
                style={{ backgroundColor: ch.color }}
              />
              <span className="font-mono-tabular text-[11px]">{ch.label}</span>
            </span>
          ))}
        </div>
        <span className="font-mono-tabular text-[11px] text-[#707784]">
          {frames.length}f @ 24 fps
        </span>
      </div>

      <div className="relative rounded-md border border-white/8 bg-[#121316] overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`w-full block ${onSeekLocalFrame ? 'cursor-crosshair' : ''}`}
          style={{ height }}
          preserveAspectRatio="none"
          onClick={handleClick}
          role="img"
          aria-label="Four-channel kumsenye-face rig curve"
        >
          {/* subtle horizontal grid */}
          {[0.25, 0.5, 0.75].map((g) => (
            <line
              key={g}
              x1={0}
              x2={width}
              y1={padY + innerH * g}
              y2={padY + innerH * g}
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="3 4"
            />
          ))}
          {CHANNELS.map((ch) => (
            <path
              key={ch.key}
              d={makePath(ch.key)}
              fill="none"
              stroke={ch.color}
              strokeWidth={ch.key === 'jawOpen' ? 2 : 1.35}
              strokeOpacity={ch.key === 'jawOpen' ? 0.95 : 0.78}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {markerX !== null && (
            <line
              x1={markerX}
              x2={markerX}
              y1={0}
              y2={height}
              stroke="#ECEEF0"
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
