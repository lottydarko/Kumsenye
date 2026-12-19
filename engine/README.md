# KUMSENYE — Darko Animation Engine

Kumsenye is Lotty's animation studio. This is its engine.

## The goal (Lotty, Dec 18, 2026)

**An animation engine that doesn't require generation.** Nothing in the
pipeline is AI-generated per frame or per asset. Scenes are built from real
assets, real measured scale, and real captured performance (mocap, ghost
drive, talk/face rigs), then rendered deterministically by our own frame
compiler into video files we own. Generation is how other people's platforms
work. This one is a machine, not a prompt.

Generation has exactly one job in this studio: **making new assets and new
engines** (a model, a texture, a tool). The moment an asset exists, it enters
the library, gets measured to scale, and the machine uses it forever — no
regenerating it per scene, per frame, or per render.

Our own animation engine, built from the Raindrops pipeline experience.
Not a rented platform: our code, our files, renders out real video files we own.

## The laws (learned the hard way)

1. **A scene is a pure function of its frame number.** `scene.setFrame(n)` must
   produce the exact same image every run — deterministic seed, fixed timestep.
   No wall-clock time, no random without a seed. This is what makes a render
   resumable and a re-render identical.
2. **Render in pieces.** One scene at a time, frames to disk as a PNG sequence.
   A crash loses nothing; a render resumes from the last frame on disk.
3. **Frames compile to a real file.** PNG sequence -> ffmpeg -> MP4.
   Never claim a render without probing the output file (ffprobe).
4. **Proof before polish.** Checker + stills + a continuous play pass before
   any scene is called done.

## Pieces

- `src/render.mjs` — the frame stepper. Drives a scene in headless Chromium,
  calls `setFrame(n)` for each frame, screenshots to `out/<scene>/frames/`.
  Skips frames already on disk (resume).
- `src/compile.mjs` — PNG sequence (+ optional audio) -> MP4 via ffmpeg,
  then ffprobe-verifies the result and prints the real specs.
- `src/talk-rig.mjs` — **the talking rigger.** Audio in -> facial rig JSON out.
  Reads a WAV, measures the amplitude envelope at the render frame rate, and
  writes per-frame jaw/mouth values a scene applies to its character:
  `jawOpen` (0..1), plus viseme-leaning mouth width from spectral tilt.
  Deterministic: same audio, same rig, every time.
- `scenes/` — scenes. A scene is an HTML file that loads Three.js and exposes
  `window.__scene = { setFrame(n, rig) }`. The `rig` argument is the talk-rig
  JSON for that frame when audio is supplied.
- `vendor/three.module.js` — Three.js, vendored so the engine works offline
  and identically on any machine (Chromebook, school Mac, this VM).

## Run it

```
node src/render.mjs scenes/test-scene.html --frames 48 --fps 24 --w 640 --h 480
node src/talk-rig.mjs voice.wav --fps 24 --out out/test-scene/rig.json
node src/compile.mjs out/test-scene --fps 24 --audio voice.wav
```

Output: `out/<scene>/<scene>.mp4` — a real file, verified by ffprobe.

## Build log — Dec 18, 2026 (foundation night)

- **The shell stands**: `app/index.html` — one door, rooms: Lobby, World,
  Vehicles, Faces, Capture, Ghost Drive, Stage. Warm minimal HUD language
  everywhere (part small in the corner, choice big at the bottom).
- **Stage room** (`tools/stage.html`): assembles scenes from the city
  builder's layouts + tray pieces (hero lowrider, Poly Haven models, person
  at 1.90 m, EMPIRE). Drag/move/rotate/remove, 3 cameras, save/load in the
  project format.
- **The checker is law inside the Stage**: 5 real tests (measured, grounded,
  no overlaps, inside world, has subject), PASS/FAIL in the HUD, re-runs on
  every change. Proven both ways Dec 18 (clean stage PASS 5/5; deliberate
  overlap FAIL caught).
- **Library**: `library/catalog.json` — lanes: mega-pack (109 measured),
  polyhaven (11 CC0 models pulled), ambientcg (materials catalog mapped,
  pull pending a working route), lowrider-broll import (fb91996).
- **Project format**: `PROJECT-FORMAT.md` — references not copies, scale at
  the door, render status earned by proof.
- **Vehicle designer**: real hero lowrider base (createHeroCar from the
  fb91996 import), sequence variants + wheel styles, designer parts on top,
  slow-mo spin at selection, minimal HUD.
- **Shells**: `SHELL-BLUEPRINT-1992-2001.md` — the loft contract + 6 era
  bases × 8 archetypes = 48 shells, ready for Studio. Student Driver law:
  no roof sign, ever — bumper sticker only.
- **Face rigger**: built in Studio from `FACE-RIGGER-STUDIO-PROMPT-2026-12-18.md`
  (Gemini built it true to the room design; its 3 proofs are ours to run —
  test performer at `test-media/face-test-performer.mp4`).
- **Intent law**: this is an ANIMATION ENGINE in the lineage of Disney's
  Alice — not a simulator, not a renderer with extras. Every module states
  its intent narrowly (capture instrument / builder / designer / renderer)
  and anything outside the intent does not belong in it.
- **Scans lane (planned)**: LiDAR (Pro iPhones, ~5 m, rooms/objects, true
  scale) + photogrammetry from slow deliberate walkthrough video (any
  phone, bigger spaces). Scans enter as `library/scans/`, measured like
  everything else.
- **Queue**: timeline (dialogue-first; SFX + music as scattered events,
  NOT a song map) → virtual camera (ghost-drive law for cameras) → render
  queue → library browser (organized, sexy). Retargeter after the timeline.

## Heads law (Dec 18, 2026)

- **Premade heads only.** Cast faces are real generated/scanned heads
  (Hunyuan3D from a photo, vsplat captures, Meshy sculpts, LiDAR scans),
  measured and shelved in `library/heads/`. The parametric sphere head is
  retired as a face — it survives only as the rig-contract test dummy.
- First shelf entry: `heads/lotty-hero` (Hunyuan3D from his headshot,
  Nov 23 2026). No rig yet — the jaw/brow/lid transplant is its open job.
- The only performing head today is the Lotty vsplat (441 bones), driven
  through `src/lotty-face-driver.md` at GAIN 2.0. Brow channel measured
  Dec 18 (ForeheadIn/Mid/Out, -X local = up, 8 mm full scale, gentle read).
- Face designer keeps its sex/beard/mustache parameters — they now describe
  what to GENERATE or SELECT for a premade head, not a primitive to sculpt.

## Heads library room (Dec 18, 2026)

- `tools/heads-library.html` (shell room "Heads"): a scrollable shelf of
  premade heads; clicking one loads it on a stage and transplants the morph
  rig automatically — landmarks measured per-head (mouth line read from the
  head's own texture lip band when it has one). Same four contract channels.
- Shelf: lotty-hero (transplant proven numerically), lotty-hero-deluxe,
  lotty-trellis (full-body statue — loads and rigs, framing is full-body
  until the head-crop pass), plus four cast heads whose PORTRAITS are
  generated and cropped in `library/heads/incoming/`, awaiting their
  Hunyuan3D runs (needs the HF token pasted once via the secure flow —
  the connector cannot extract it).

## Lotty Stage — chain closed (Dec 18, 2026, late)

- `tools/lotty-stage/` plays a kumsenye-face rig file on the Lotty vsplat.
  It was broken (bare `three` / `@viggle/splat-engine-three` imports, no
  importmap, absolute paths) — fixed by vendoring the splat engine + zstddec
  into `vendor/` (MIT, licenses kept) and wiring an importmap, same pattern
  as every other tool. Fully offline now.
- Lotty's recorded Studio rig (`rigs/face-rig-from-studio.json`, 33 frames)
  auto-loads; one click on "play performance" runs it at GAIN 2.0.
- Verified headless (`test-lotty-stage.mjs`): 441 bones, rig auto-loaded,
  zero page errors, frame 8 mouth closed vs frame 12 jaw peak open.
