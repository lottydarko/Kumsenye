# KUMSENYE — Studio prompt: Mesh Generator (photo → 3D mesh) (Dec 19, 2026)

Paste this whole prompt into a FRESH Google AI Studio project. This is a new
Kumsenye room-app: the Mesh Generator. Its one job: a photo goes in, a real
3D mesh character comes out — generated, rigged, and ready to perform in the
Timeline Room.

---

## The prompt

Build "Kumsenye Mesh Generator": a single-page app that turns ONE portrait
photo into a rigged, animatable 3D character mesh, in the browser.

### Flow

1. **Drop a photo** (drag-drop or file picker). Best input: front-facing,
   neutral expression, plain background — show that guidance on screen.
   Preview the photo.
2. **Generate the head mesh**: image → 3D using the Hunyuan3D-2.1 pipeline
   (the same route that produced our hero head: textured bust, ~400k faces
   at full quality). Run it through the Hugging Face Inference API /
   Gradio endpoint for `tencent/Hunyuan3D-2.1` (`/generation_all`). The user
   pastes their own HF token into a password field — use it for the calls,
   NEVER store it, log it, or include it in any export.
3. **Assemble the character**: attach the generated head to a base body.
   Ship two base bodies in the app: the ARKit characters' bodies are the
   reference proportions (adult, ~1.75 m); scale the finished character to
   the Kumsenye anchor: total height 1.90 m. The body must carry a standard
   humanoid skeleton (hips/spine/chest/neck/head + arms + legs, 60+ bones).
4. **Give it a face that can perform** — two rig outputs, both exported:
   - **ARKit morph set**: bake the 52 standard ARKit blendshapes
     (jawOpen, eyeBlinkLeft/Right, mouthSmileLeft/Right, browInnerUp,
     browOuterUpLeft/Right, mouthFunnel, cheekPuff, …) as morph targets on
     the head mesh. Where the generated mesh has no sculpted shapes, derive
     them by vertex displacement from measured landmarks (mouth line, eye
     line, brow line from the mesh's own texture/geometry): jaw = lower-face
     vertices rotate down around the jaw pivot; blink = upper-lid vertices
     down; smile = mouth corners out/up; brow = brow band up.
   - **Kumsenye channel map**: export alongside the GLB a JSON mapping the
     four engine channels { jawOpen, mouthWide, browRaise, blink } to the
     morph names above (mouthWide ← mouthSmile avg, browRaise ← browOuterUp
     avg + browInnerUp, blink ← eyeBlink max) — the Timeline Room's contract.
5. **Preview stage**: the finished character stands on the same round stage
   as the Timeline Room (orbit, full-body default). Buttons: "Test face" —
   sliders for jawOpen / mouthWide / browRaise / blink driving the morphs
   live, so the user SEES the face perform before exporting.
6. **Export**: one click downloads `character.glb` (mesh + skeleton + 52
   morphs, textures embedded) and `character-channels.json`. Both load
   directly in the Kumsenye Timeline Room's mesh mode (standard GLTFLoader)
   and in the Heads Library.
7. **Queue**: multiple photos can be queued; generate them one at a time,
   show progress per item (uploading / generating / assembling / rigging /
   done / error with the error text). A failure never takes the queue down.

### Rules

- Photo in → mesh out. No portrait textures on dummy bodies, no fake
  previews: the stage shows the actual generated mesh or an error.
- If the HF call fails or no token is pasted, say so on the item — never
  substitute a placeholder character and call it generated.
- Keep generation quality at the Hunyuan default that produced our hero
  head; do not silently downscale to a low-poly preview mesh.
- Style note: the mesh keeps the photo's own look (photoreal photo →
  photoreal bust; anime portrait → anime bust). Do not restyle.

### What success looks like

Drop in a portrait → a few minutes later the same person stands on the
stage as a real 3D character → "Test face" opens their jaw with the slider
→ Export → the GLB opens in the Timeline Room and the mocap drives it.

---

## Builder's notes (for Muse's file, not part of the paste)

- Reference build: Lotty's hero head — studio headshot → Hunyuan3D-2.1
  `/generation_all` on his HF account, Nov 23, 2026: textured bust GLB,
  404,612 faces / 202,307 verts, ~107 s per generation. Hair was fitted
  separately then; v1 of this app keeps the generated hair.
- Channel contract + driver: `src/lotty-face-driver.md`; the four-channel
  JSON format is the `kumsenye-face` contract (24 fps frames).
- ARKit base characters for proportion reference: `library/pack-arkit/`
  (Sophia/Nathan FBX, GLBs in `library/pack-arkit-glb/`).
- Token law: transient paste only, never stored anywhere — same rule as
  the five queued portraits.
- Fallback if the HF endpoint shape changed: the app should surface the
  raw endpoint error; Muse re-checks the endpoint contract against the
  Nov 23 precedent before any rework.
