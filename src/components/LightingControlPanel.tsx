import { RotateCcw, Sun } from 'lucide-react';

export interface LightAngleConfig {
  /** Horizontal angle around the head relative to face forward (deg). 0 = dead front, +90 = viewer right, ±180 = directly behind. */
  azimuthDeg: number;
  /** Vertical elevation angle above horizon (deg). -30 = low underlight, 0 = eye level, +90 = overhead. */
  elevationDeg: number;
  intensity: number;
  color: string;
}

export interface LightingRigConfig {
  presetId: string;
  key: LightAngleConfig;
  fill: LightAngleConfig;
  rim: LightAngleConfig;
  hemiIntensity: number;
}

export interface LightingPreset {
  id: string;
  label: string;
  config: LightingRigConfig;
}

export const LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'studio-3pt',
    label: 'Studio 3-Pt',
    config: {
      presetId: 'studio-3pt',
      key: { azimuthDeg: 21, elevationDeg: 25, intensity: 2.2, color: '#fff4e4' },
      fill: { azimuthDeg: -30, elevationDeg: 10, intensity: 0.9, color: '#f6eee4' },
      rim: { azimuthDeg: 145, elevationDeg: 28, intensity: 1.25, color: '#cfe0ff' },
      hemiIntensity: 1.05,
    },
  },
  {
    id: 'dramatic-side',
    label: 'Dramatic Side',
    config: {
      presetId: 'dramatic-side',
      key: { azimuthDeg: 68, elevationDeg: 22, intensity: 2.75, color: '#ffe8cc' },
      fill: { azimuthDeg: -75, elevationDeg: 5, intensity: 0.32, color: '#b7c9e8' },
      rim: { azimuthDeg: -135, elevationDeg: 32, intensity: 1.6, color: '#d7e6ff' },
      hemiIntensity: 0.48,
    },
  },
  {
    id: 'soft-flat',
    label: 'Soft Flat',
    config: {
      presetId: 'soft-flat',
      key: { azimuthDeg: 12, elevationDeg: 18, intensity: 1.45, color: '#ffffff' },
      fill: { azimuthDeg: -18, elevationDeg: 14, intensity: 1.25, color: '#f3f6fb' },
      rim: { azimuthDeg: 175, elevationDeg: 20, intensity: 0.65, color: '#ffffff' },
      hemiIntensity: 1.35,
    },
  },
  {
    id: 'warm-rim',
    label: 'Warm Rim',
    config: {
      presetId: 'warm-rim',
      key: { azimuthDeg: 32, elevationDeg: 16, intensity: 1.9, color: '#fff1dc' },
      fill: { azimuthDeg: -42, elevationDeg: 6, intensity: 0.55, color: '#d4e2f7' },
      rim: { azimuthDeg: -148, elevationDeg: 26, intensity: 2.35, color: '#ffb86c' },
      hemiIntensity: 0.68,
    },
  },
  {
    id: 'silhouette-back',
    label: 'Back Rim',
    config: {
      presetId: 'silhouette-back',
      key: { azimuthDeg: 16, elevationDeg: 12, intensity: 0.72, color: '#e6ecf5' },
      fill: { azimuthDeg: -26, elevationDeg: 4, intensity: 0.35, color: '#9ab0d1' },
      rim: { azimuthDeg: 162, elevationDeg: 24, intensity: 2.9, color: '#ffe0b2' },
      hemiIntensity: 0.42,
    },
  },
  {
    id: 'cool-lab',
    label: 'Cool Lab',
    config: {
      presetId: 'cool-lab',
      key: { azimuthDeg: -28, elevationDeg: 34, intensity: 2.15, color: '#e2f0ff' },
      fill: { azimuthDeg: 36, elevationDeg: 10, intensity: 0.85, color: '#d7e3ec' },
      rim: { azimuthDeg: 138, elevationDeg: 36, intensity: 1.5, color: '#8cc9ff' },
      hemiIntensity: 0.92,
    },
  },
];

export const DEFAULT_LIGHTING_CONFIG: LightingRigConfig = LIGHTING_PRESETS[0].config;

interface LightingControlPanelProps {
  value: LightingRigConfig;
  onChange: (next: LightingRigConfig) => void;
}

function AngleRow({
  label,
  dotColor,
  light,
  onPatch,
}: {
  label: string;
  dotColor: string;
  light: LightAngleConfig;
  onPatch: (patch: Partial<LightAngleConfig>) => void;
}) {
  return (
    <div className="space-y-1 rounded bg-[#111214] px-2.5 py-2">
      <div className="flex items-center justify-between text-[10px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#cfd4dc]">
          <span
            className="h-2 w-2 rounded-full border border-white/20"
            style={{ backgroundColor: dotColor }}
          />
          {label}
        </span>
        <span className="font-mono-tabular text-[#8d94a0]">
          {light.azimuthDeg > 0 ? '+' : ''}
          {light.azimuthDeg}° az · {light.elevationDeg > 0 ? '+' : ''}
          {light.elevationDeg}° el · {light.intensity.toFixed(1)}
        </span>
      </div>
      <div className="grid grid-cols-[26px_1fr_34px] items-center gap-1.5 text-[9px] text-[#707784]">
        <span>Az</span>
        <input
          type="range"
          min={-180}
          max={180}
          step={1}
          value={light.azimuthDeg}
          onChange={(e) => onPatch({ azimuthDeg: Number(e.target.value) })}
          className="h-1 accent-[#e09f3e] cursor-pointer"
        />
        <span className="font-mono-tabular text-right text-[#989fab]">{light.azimuthDeg}°</span>
      </div>
      <div className="grid grid-cols-[26px_1fr_34px] items-center gap-1.5 text-[9px] text-[#707784]">
        <span>El</span>
        <input
          type="range"
          min={-30}
          max={85}
          step={1}
          value={light.elevationDeg}
          onChange={(e) => onPatch({ elevationDeg: Number(e.target.value) })}
          className="h-1 accent-[#e09f3e] cursor-pointer"
        />
        <span className="font-mono-tabular text-right text-[#989fab]">{light.elevationDeg}°</span>
      </div>
      <div className="grid grid-cols-[26px_1fr_34px] items-center gap-1.5 text-[9px] text-[#707784]">
        <span>Int</span>
        <input
          type="range"
          min={0}
          max={3.5}
          step={0.05}
          value={light.intensity}
          onChange={(e) => onPatch({ intensity: Number(e.target.value) })}
          className="h-1 accent-[#e09f3e] cursor-pointer"
        />
        <span className="font-mono-tabular text-right text-[#989fab]">{light.intensity.toFixed(1)}</span>
      </div>
    </div>
  );
}

export function LightingControlPanel({ value, onChange }: LightingControlPanelProps) {
  const patchLight = (slot: 'key' | 'fill' | 'rim', patch: Partial<LightAngleConfig>) => {
    onChange({
      ...value,
      presetId: 'custom',
      [slot]: { ...value[slot], ...patch },
    });
  };

  return (
    <section className="space-y-2 border-t border-white/8 pt-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-widest text-[#686f7c]">
          <Sun className="h-3 w-3 text-[#e09f3e]" />
          Lighting Presets
        </span>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_LIGHTING_CONFIG)}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] text-[#8d94a0] hover:bg-white/[0.06] hover:text-[#eceef0] cursor-pointer"
          title="Reset lighting to Studio 3-Pt"
        >
          <RotateCcw className="h-2.5 w-2.5" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {LIGHTING_PRESETS.map((preset) => {
          const active = value.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.config)}
              className={`rounded px-1.5 py-1 text-[10px] font-medium transition-colors cursor-pointer truncate ${
                active
                  ? 'bg-[#e09f3e] text-[#111214]'
                  : 'border border-white/10 bg-[#111214] text-[#b5bbc6] hover:bg-white/[0.06]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <AngleRow
          label="Key"
          dotColor={value.key.color}
          light={value.key}
          onPatch={(p) => patchLight('key', p)}
        />
        <AngleRow
          label="Fill"
          dotColor={value.fill.color}
          light={value.fill}
          onPatch={(p) => patchLight('fill', p)}
        />
        <AngleRow
          label="Rim"
          dotColor={value.rim.color}
          light={value.rim}
          onPatch={(p) => patchLight('rim', p)}
        />
      </div>
    </section>
  );
}
