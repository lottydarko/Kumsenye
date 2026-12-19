import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Download, ShieldAlert, XCircle } from 'lucide-react';
import { buildKumsenyeProjectJson, runProofGateChecks } from '../lib/checker';
import { RIG_BONE_NAMES } from '../lib/driver';
import { framesToSeconds } from '../lib/timecode';
import type { CastHead, RigLibraryEntry, TimelineScene } from '../types/kumsenye';

interface ProofGateProps {
  scene: TimelineScene;
  rigs: RigLibraryEntry[];
  cast: CastHead[];
  onExportProject: () => void;
  onNotify: (msg: string) => void;
}

export function ProofGate({
  scene,
  rigs,
  cast,
  onExportProject,
  onNotify,
}: ProofGateProps) {
  const [simulateBreak, setSimulateBreak] = useState(false);

  const checks = useMemo(
    () =>
      runProofGateChecks({
        scene,
        rigs,
        cast,
        fpsOverride: simulateBreak ? 30 : scene.fps,
        driverGainOverride: simulateBreak ? 1.0 : scene.driverGain,
        armatureRigBoneNames: simulateBreak
          ? RIG_BONE_NAMES.filter((b) => b !== 'FACIAL_C_LowerLipRotation')
          : RIG_BONE_NAMES,
        forceJawMismatch: simulateBreak,
      }),
    [scene, rigs, cast, simulateBreak]
  );

  const projectJson = useMemo(
    () => JSON.stringify(buildKumsenyeProjectJson(scene, rigs, cast), null, 2),
    [scene, rigs, cast]
  );

  const passCount = checks.filter((c) => c.status === 'PASS').length;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;

  const dialogueCount = scene.clips.filter((c) => c.kind === 'dialogue').length;
  const sfxCount = scene.clips.filter((c) => c.kind === 'sfx').length;
  const musicCount = scene.clips.filter((c) => c.kind === 'music').length;

  const handleCopy = () => {
    navigator.clipboard
      .writeText(projectJson)
      .then(() => onNotify('Copied kumsenye-project JSON to clipboard.'))
      .catch(() => onNotify('Clipboard permission blocked; use Download instead.'));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-semibold text-[#eceef0] tracking-tight">
            Proof Gate &amp; Project Output
          </h1>
          <p className="text-sm text-[#a1a7b3] mt-1">
            No claim without evidence. Every check below executes against your live scene, rig files, and driver math — and fails when invariants break.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSimulateBreak((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
              simulateBreak
                ? 'border-[#d9534f]/60 bg-[#d9534f]/15 text-[#f2a09d]'
                : 'border-white/10 bg-[#181a1e] text-[#a1a7b3] hover:text-[#eceef0]'
            }`}
            title="Temporarily inject bad fps, wrong GAIN, missing bone, and jaw mismatch to prove the checker can FAIL"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {simulateBreak ? 'Stop Break Test' : 'Test Failure Detection'}
          </button>
          <button
            type="button"
            onClick={onExportProject}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#e09f3e] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab056] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download Project JSON
          </button>
        </div>
      </div>

      {/* Real counts up front */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Checks PASS', value: `${passCount}/${checks.length}`, tone: failCount > 0 ? 'text-[#e09f3e]' : 'text-[#6e9b7b]' },
          { label: 'Checks FAIL', value: String(failCount), tone: failCount > 0 ? 'text-[#f08c88]' : 'text-[#eceef0]' },
          { label: 'Dialogue Lines', value: String(dialogueCount), tone: 'text-[#eceef0]' },
          { label: 'SFX / Music Bits', value: `${sfxCount} / ${musicCount}`, tone: 'text-[#eceef0]' },
          { label: 'Bound Rig Files', value: String(rigs.length), tone: 'text-[#eceef0]' },
          { label: 'Duration @ 24 fps', value: `${framesToSeconds(scene.durationFrames)}s`, tone: 'text-[#eceef0]' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-white/8 bg-[#181a1e] px-3.5 py-3"
          >
            <div className="text-[11px] text-[#707784]">{stat.label}</div>
            <div className={`font-mono-tabular text-lg font-medium mt-1 ${stat.tone}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {simulateBreak && (
        <div className="rounded-lg border border-[#d9534f]/40 bg-[#d9534f]/10 px-4 py-3 text-xs text-[#f2c2c0]">
          Break-test active: injecting synthetic invalid parameters (fps=30, GAIN=1.0, missing FACIAL_C_LowerLipRotation, jaw parity drift) without modifying your saved project. This proves the checker produces real FAIL results.
        </div>
      )}

      {/* Checker Table */}
      <section className="rounded-lg border border-white/8 bg-[#181a1e] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <h2 className="font-display text-sm font-semibold text-[#eceef0]">
            Executable Assertions
          </h2>
          <span className="font-mono-tabular text-xs text-[#707784]">
            {passCount} pass · {warnCount} warn · {failCount} fail
          </span>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {checks.map((check) => {
            const Icon =
              check.status === 'PASS'
                ? CheckCircle2
                : check.status === 'FAIL'
                  ? XCircle
                  : AlertTriangle;
            const color =
              check.status === 'PASS'
                ? 'text-[#6e9b7b]'
                : check.status === 'FAIL'
                  ? 'text-[#f08c88]'
                  : 'text-[#e09f3e]';
            return (
              <div
                key={check.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 hover:bg-white/[0.02]"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${color}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#eceef0]">
                      <span className={`font-mono-tabular text-xs mr-2 ${color}`}>
                        {check.status}
                      </span>
                      {check.label}
                    </div>
                    <p className="text-xs text-[#a1a7b3] mt-0.5">{check.detail}</p>
                  </div>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#707784] whitespace-nowrap">
                  {check.evidence}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live kumsenye-project JSON preview */}
      <section className="rounded-lg border border-white/8 bg-[#181a1e] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#eceef0]">
              kumsenye-project JSON Output
            </h2>
            <p className="text-xs text-[#707784]">
              Includes scene tracks, dialogue rig bindings, SFX hits, music bits, cast manifest, and explicit known limits.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1e2026] px-3 py-1.5 text-xs font-medium text-[#eceef0] hover:bg-[#252830] cursor-pointer whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy JSON
          </button>
        </div>
        <pre className="max-h-[400px] overflow-auto bg-[#121316] p-4 font-mono-tabular text-[11px] leading-relaxed text-[#c6cbd4]">
          {projectJson}
        </pre>
      </section>
    </div>
  );
}
