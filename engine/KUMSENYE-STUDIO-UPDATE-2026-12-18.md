# KUMSENYE — STUDIO UPDATE · Dec 18, 2026

## Simulation layer (what this is, in the world)

Kumsenye is an animation engine in the lineage of Disney's Alice software:
real assets at measured scale, real captured performance, deterministic
frames, video files we own. Tonight the engine grew a HEADS department.
The law of the department, in Lotty's words: **premade heads only** — no
procedurally-built primitive faces, ever. Faces are real generated/scanned
heads, and they perform through one contract.

## What exists tonight (all verified, counts are real)

1. **The contract** — every face in the engine is driven by
   `{ jawOpen, mouthWide, browRaise, blink }` at 24 fps, the exact shape the
   face rigger records (`{app:'kumsenye-face', version:1, fps:24, frames}`).
2. **Six bone-rigged performers** — Pinoc VIGGCHAR vsplats, each verified in
   the harness to carry the IDENTICAL rig: 441 bones, 355 facial:
   Lotty, Sevan, Paris, Belly, Bradley, Bank Teller. Jaw pair
   (FACIAL_C_Jaw + FACIAL_C_LowerLipRotation, driven together, local Z,
   negative opens, 0–12° working range, −15° hard cap), mouth upper/lower
   parting, both lip corners, six forehead groups for brows.
3. **The driver** — rig JSON → bones, poseModifier only, indices from
   rigBoneNames (never boneNames), **GAIN = 2.0 default**, brow map measured:
   ForeheadIn/Mid/Out local −X = up, 8 mm full scale. Proven end-to-end:
   a Studio-recorded rig file drove the Lotty model's jaw open on cue.
4. **Three morph-rigged statues** — premade GLB heads (Hunyuan3D bust,
   Hunyuan3D + fitted hair, TRELLIS statue) that receive the same contract
   through vertex-weight morphs: landmarks measured per head (mouth line
   read from the head's own texture lip band), jaw as a hinge rotation
   about the ear line, corners/brows/lids as weighted fields.
5. **A scrollable Heads Library** — shelf UI, click a head, it loads and
   self-rigs. Four more cast portraits (young woman, elder with grey
   beard, young man with curls, woman with bob) are generated and queued
   for Hunyuan3D conversion.
6. **Known limits (state them, never hide them)** — vsplat faces: no teeth,
   no tongue, profile smears, front-to-three-quarter only, blink weak.
   Morph heads: deform verified numerically; fine visual tuning per head
   is still owed. Hunyuan heads arrive unrigged — the morph transplant is
   their rig.

## Builder's Notes (the machine layer — frozen)

- Rig JSON shape, channel names, 24 fps, and GAIN 2.0 do not change.
- Bone indices always from `armature.rigBoneNames`.
- Jaw and lower-lip bones always receive the identical rotation.
- Generation is for NEW ASSETS and NEW ENGINES only. Once a head exists it
  enters the library, gets measured, and is used forever — never
  regenerated per scene.
- Flat-ride law for vehicles; premade-heads law for faces; checker PASS
  only counts with real tests that can FAIL.
- Heavy renders run on Studio/school machines, not the home VM.

## What Studio is asked to build next (pick one per session)

A. **The Timeline room** — dialogue-first: scenes are mainly dialogue with
   sound effects scattered and bits of music scattered. NOT a song map.
   Events on tracks: dialogue lines (each bound to a cast member + a
   kumsenye-face rig file), SFX hits, music bits. Output: a timeline JSON
   in the kumsenye-project format.
B. **The cast stage** — load any of the six vsplat performers, play a rig
   file on the chosen face, orbit camera. Proof: a still of two different
   cast members mid-line from the same rig file.
C. **Four queued portraits → heads** — Hunyuan3D runs for the four cast
   portraits, GLBs home to the library, morph transplant applied.

## Proof gate (as always)

No claim without evidence: stills or it didn't happen, real counts up
front, and anything unproven is labelled unproven.
