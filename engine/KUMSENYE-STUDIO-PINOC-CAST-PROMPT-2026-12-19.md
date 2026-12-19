# KUMSENYE — Studio prompt: the Pinoc cast, native in the Timeline Room (Dec 19, 2026)

Paste this whole prompt into the Kumsenye Timeline Room project. Attach the
five cast files listed below from the engine library (`library/cast/` +
`library/lotty/`).

---

## The prompt

Rebuild the cast system around the Pinoc performers. These characters are
NOT mesh models and NOT portrait textures — they are `.vsplat` Gaussian
splat characters with full skeletal rigs (441 bones, 355 of them facial),
loaded and rendered by the `@viggle/splat-engine-three` engine. Their
performances (body animation clips) are ordinary `.glb` files whose
animation tracks target those same bones.

### Files (attached)

- `lotty.vsplat` — Lotty (the hero)
- `formation-sevan.vsplat` — Sevan
- `formation-paris.vsplat` — Paris
- `formation-belly.vsplat` — Belly
- `formation-bradley.vsplat` — Bradley
- `formation-bank-teller.vsplat` — Bank Teller
- `standing-idle.glb` — the idle performance clip (882 animation channels
  targeting the 441-bone rig; every cast member shares this rig, so any
  clip plays on any of them)

### Loading (this exact API — it is proven)

```js
import { VSplatLoader, SplatClipLoader } from '@viggle/splat-engine-three';

const character = await new VSplatLoader().loadAsync(url);   // .vsplat
scene.add(character);
const clip = await new SplatClipLoader().loadAsync(idleUrl); // .glb clip
character.play(clip);
character.time = 1.0;                 // seconds into the clip
character.rotation.y = Math.PI;       // Pinoc clips face -Z; PI faces camera
character.update(dt);                 // advance per frame
```

Cast switching = dispose the current character, load the selected one,
play the idle clip. All six share the identical rig, so clips and face
driving transfer unchanged.

### Face driving (the contract — measured, do not improvise)

Drive the face ONLY through `character.armature.poseModifier` (never
`poseProvider` — it would replace the body animation). Bone indices come
from `armature.rigBoneNames` — NEVER `armature.boneNames` (86 vs 441
trap). Angles in the modifier are DEGREES. Input channels are the tracker's
`{ jawOpen, mouthWide, browRaise, blink }`, each 0..1, with GAIN = 2.0:

- **Jaw**: bones `FACIAL_C_Jaw` AND `FACIAL_C_LowerLipRotation` — always
  together, identical rotation: local Z, `-(jawOpen × 12° × GAIN)`,
  hard-capped at −15°. Driving one without the other drops the chin and
  leaves the lip shut.
- **Mouth wide**: `FACIAL_L_LipCorner` / `FACIAL_R_LipCorner` — local Z
  translation ∓(mouthWide × 7 mm × GAIN), out = wide.
- **Brow**: the six `FACIAL_L/R_ForeheadIn/Mid/Out` group parents — local
  translation `[-(browRaise × 8 mm × GAIN), 0, 0]`, all six together
  (−X local = world up; measured). Brows read gentle — that's the capture,
  not a bug.
- **Blink**: `FACIAL_L_EyelidUpperA` + `FACIAL_R_EyelidUpperA` and the
  `…UpperB` pair — those exact names are verified in the rig dump
  (`lipsync-test/rig-dump.json`, all 441 names). There is NO bone named
  plain `FACIAL_L_EyelidUpper` / `FACIAL_R_EyelidUpper` (no suffix) — a
  driver looking for the unsuffixed names finds nothing and must not warn
  about it. Blink is known WEAK on this capture (bone moves, splat barely
  reads). Wire it, don't promise it.
- **Lip part** (jaw still): `FACIAL_C_MouthUpper` local X −5 mm,
  `FACIAL_C_MouthLower` [+4.8, +3.6, 0] mm at full part.

### Stage rules

- Front to three-quarter framing for faces — profile views smear (splat
  capture limit). Keep the stationary full-body 360° stage and orbit, but
  Focus Face frames front/¾.
- No teeth, no tongue exist in these captures — keep jaw in the 0–12°
  working range (15° peaks only).
- Keep everything that already works: Live Camera mocap (the tracker feeds
  the four channels above), Record/Play of rig files, Export Rig, Load .glb
  for user mesh models (standard GLTFLoader path stays as a separate mode).
- The old portrait-on-mannequin cast is REMOVED — no portrait textures on
  dummy bodies anywhere in the app.
- If a .vsplat fails to load, print the error on stage. Never a silent
  blank stage.

### What success looks like

Pick Sevan → a real 3D Sevan stands on the stage, idling. Start Camera →
his jaw, lip corners and brows follow your face with the gains above.
Switch to Lotty → same rig, same clip, same driving, his face.

---

## Builder's notes (for Muse's file, not part of the paste)

- Engine package: `@viggle/splat-engine-three` ^0.7.0, three ^0.187.0 —
  both already vendored in the engine (`vendor/splat-engine-three`,
  `vendor/three`) and in `~/workspace/lotty-model/vsplat-test/node_modules`.
- The proven harness this spec was measured on:
  `~/workspace/lotty-model/vsplat-test/` (`lipsync.html`, `lipsync.js`,
  `lipsync-run.mjs`) + the driver spec `src/lotty-face-driver.md`.
- Jaw/brow/corners were re-measured Dec 18, 2026 against the real rig
  files; the numbers above are the measured ones, GAIN 2.0 is Lotty's call.
