# KUMSENYE — Studio brief: real mesh cast (Dec 19, 2026)

## What this fixes

The Mocap/Timeline stage's "cast" is a flat portrait texture floating on a
grey mannequin. It reads fake. Retire that approach entirely: the cast
becomes REAL skinned mesh characters with real ARKit face shapes, loaded
as standard GLBs.

## The cast files (attach both to the project)

- `sophia.glb` — photoreal scanned woman, 61 bones, 52 ARKit morph targets
  (10.5 MB, converted from the Renderpeople free-licence FBX; commercial OK)
- `nathan.glb` — photoreal scanned man, 61 bones, 52 ARKit morph targets
  (13.4 MB, same licence)

Both verified by parsing the GLB binary: skins with 61 joints, meshes with
52 morph targets each. Bone names are `rig:Hips`, `rig:Spine`, `rig:Head`, …

## Changes to the app

1. **Cast list**: replace the portrait cast (Lotty/Sevan/Paris/Belly/
   Bradley/Bank Teller portrait cards) with mesh cast entries:
   **Sophia** and **Nathan** (the GLBs above). Selecting one loads it with
   the standard GLTFLoader, skinned, standing on the stage disc, framed
   full-body with a Focus Face camera option — same stage behaviour as now.
   Keep the Load .glb / Change .glb / Remove .glb controls working for
   user-supplied models.
2. **Morph mapping — PROBE, do not assume.** The conversion preserved all
   52 morph targets but NOT their names, and target ORDER inside the file
   is unverified. On first load of each character, run an automatic probe:
   for each morph index 0..51, set its influence to 1.0 alone, render, and
   measure which face region moved (jaw area down = jawOpen; eyelid area =
   eyeBlink; mouth corners out = mouthSmile; brow area up = browOuterUp).
   Simpler robust method: measure the morph's vertex-displacement centroid
   and spread from the geometry deltas (morphAttributes) — no rendering
   needed. Cache the resulting name→index map per character in localStorage.
   The FBX source order (alphabetical ARKit, from the source files) is:
   browDownLeft, browDownRight, browInnerUp, browOuterUpLeft,
   browOuterUpRight, cheekPuff, cheekSquintLeft, cheekSquintRight,
   eyeBlinkLeft, eyeBlinkRight, eyeLookDownLeft, … jawOpen … mouthSmileLeft,
   mouthSmileRight, … tongueOut — 52 total. Use it as the probe's first
   guess, verify with displacement, never hard-trust it.
3. **Drive the face from the existing tracker** with the mapped indices:
   jawOpen → jawOpen; blink → eyeBlinkLeft/Right; browRaise → browInnerUp +
   browOuterUpLeft/Right; mouthWide → mouthSmileLeft/Right. The existing
   Jaw/Width/Brow/Blink readouts stay.
4. **Do not regress**: Live Camera mocap, Record/Play, Export Rig, and the
   stationary full-body 360° stage all keep working — now on the mesh cast.
5. The old portrait-warp code path (face-plane matrix, portrait cards) is
   removed, not hidden.

## Builder's notes

- GLBs are Y-up, metre scale (Renderpeople scans ~1.7–1.8 m tall) — frame
  from the loaded bounding box, never a hard-coded height.
- Morph influences live on the skinned mesh's `morphTargetInfluences`;
  there is exactly one mesh with targets per file.
- If a GLB fails to load, show the error text on stage (like the current
  .glb error) — never a silent blank.

— Team lottydarko / Kumsenye
