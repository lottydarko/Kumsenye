# KUMSENYE — Lotty face driver (rig contract → measured bones)

Drives the rigged Lotty vsplat (`lotty.vsplat`, 441 bones) from the engine's
face rig contract `{jawOpen, mouthWide, browRaise, blink}` (all 0..1).
Every mapping below is from the Dec 10, 2026 measured probe
(`~/workspace/lotty-model/lipsync-test/REPORT.md`) — no guessed values.

## Channel map

| Contract channel | Bones | Transform | Measured basis |
|---|---|---|---|
| `jawOpen` | `FACIAL_C_Jaw` (416) + `FACIAL_C_LowerLipRotation` (372) — **always together, same value** | local Z rotation, **−(jawOpen × 12° × GAIN)**, hard-capped at −15° | −8° → chin −11.3 mm, lip −11.8 mm; −15° → chin −20 mm. Performance clamp 12°; 15° peaks only |
| `mouthWide` | `FACIAL_L/R_LipCorner` (346/353) | local Z translation **∓(mouthWide × 7 mm × GAIN)** (out = wide) | ∓7 mm measured = 7 mm out/in per side, clean |

**GAIN = 2.0** (Lotty's call, Dec 18, 2026): the contract values are doubled
for apparent movement — proven on his first Studio rig (frame 12 jaw peak
0.352 → −8.46°, clean open mouth, no distortion; `lotty-jaw-2x.png`). The
15° cap still guards the top end; the jaw is the expressive channel on this
capture, corners move less splat mass than bone distance.
| lip part (derived: jawOpen with jaw still) | `FACIAL_C_MouthUpper` / `FACIAL_C_MouthLower` | local X −5 mm / [+4.8, +3.6, 0] mm at full part | upper +5.0 mm, lower −6.0 mm, chin unmoved |
| `browRaise` | `FACIAL_L/R_ForeheadIn/Mid/Out` (6 group parents) | local translation **[−(browRaise × 8 mm), 0, 0]**, all six together | **MEASURED Dec 18, 2026**: −X in facial local space = world UP. −4 mm → forehead bones +4.0 mm world Y; −8 mm → +8.0 mm; eyes/jaw/lips moved 0.0 mm (fully local). +Y moves them forward (wrong axis — do not use). Brows on this capture are *gentle* — 8 mm of bone ≈ a subtle lift on screen; the Dec 10 blink lesson applies (bone distance > splat read) |
| `blink` | `FACIAL_L/R_EyelidUpperA/B` | local Z −25° moved lids only −7.1 mm; **weak** | blink barely reads — do not promise blinks from this rig yet |

## Laws

- Drive jaw and lower-lip-rotation with the *identical* rotation or the
  chin drops and the lip stays shut (the Dec 10 trap).
- Pose via `armature.poseModifier` only — never `poseProvider` (it would
  replace the body animation). Angles in the modifier are **degrees**.
- Face work: **front to three-quarter only.** Profile smears. No teeth, no
  tongue in the capture — keep the jaw in 0–12° and prefer a dark grade.
- Bone indices come from `armature.rigBoneNames` — never `armature.boneNames`
  (86 vs 441 trap).
- The harness already exists: `~/workspace/lotty-model/vsplat-test/`
  (`lipsync.html` + `lipsync-run.mjs`, plan JSON → stills + bone readouts).
  A Kumsenye driver converts a `face-rig.json` into per-frame plan specs
  using the table above.
