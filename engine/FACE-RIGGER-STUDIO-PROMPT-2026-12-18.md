# KUMSENYE — Face Rigger (Google AI Studio brief)

## Intent — what this program IS

This is a **performance capture instrument**. Not a renderer, not a video
editor, not a scene builder, not a director tool. It does exactly one job:
turn a real face performance in front of a camera into a rig file. The
wider system is an *animation engine* — Kumsenye's Darko Animation Engine:
real assets at measured scale, real captured performance, deterministic
frames, in the lineage of Disney's Alice software, the tool the actual
Raindrops film was animated in. This instrument is one small organ of that
engine, deliberately NOT the whole machine. It is the
microphone, not the mixing desk. If a feature does not serve capturing the
performance faithfully, it does not belong in this program: no scene, no
timeline editing, no rendering, no effects. Capture, mirror, record, hand
off the file. Done.

## Layer 1 — what this is (the simulation)

A face rigger for our animation studio, Kumsenye. An actor performs into a
webcam — talks, smiles, raises their brows, blinks — and the machine turns
that real performance into a sequenced animation rig: a file of numbers, one
entry per frame, that any character face in our engine can then perform.
Nothing is generated per frame. The performance is real, captured once, and
the rig file plays it back forever on any face we build. The tool lives in a
warm little studio room on screen — wood, a lamp, a monitor — not a cold
developer panel. The actor sees their own face, a simple test head beside it
mirroring them live, and a record button like a tape machine.

## Layer 2 — Builder's Notes (the contract — exact, do not improvise)

**Stack:** single-page web app, MediaPipe Tasks Vision **FaceLandmarker**
(`@mediapipe/tasks-vision`), `outputFaceBlendshapes: true`,
`runningMode: 'VIDEO'`, `numFaces: 1`. Camera via `getUserMedia`. Also accept
a video FILE as input (same pipeline, `detectForVideo` per frame) so a
recorded performance can be rigged without a live camera.

**The rig contract (frozen — this exact shape, nothing added):**

```json
{ "app": "kumsenye-face", "version": 1, "fps": 24,
  "frames": [ { "jawOpen": 0.0, "mouthWide": 0.0, "browRaise": 0.0, "blink": 0.0 } ] }
```

**Channel mapping (from blendshape categories, clamp 0..1):**
- `jawOpen`   = `jawOpen` × 1.25
- `mouthWide` = average(`mouthSmileLeft`, `mouthSmileRight`) × 1.4
- `browRaise` = average(`browOuterUpLeft`, `browOuterUpRight`)
- `blink`     = max(`eyeBlinkLeft`, `eyeBlinkRight`)

**Sampling:** the rig is 24 fps regardless of camera rate — sample the
landmarker on a 24 fps clock while recording; frames array index = frame
number. Record start/stop; on stop, offer the JSON as a download named
`face-rig.json`. Also a **Load rig** path: play a saved rig back onto the
test head with no camera, so rigs can be checked.

**The test head:** a simple parametric head built from primitives (no
external model): skull, a jaw group pivoted at the jaw hinge (rotation.x =
jawOpen × 0.55), a mouth that scales with mouthWide/jawOpen, brow bars that
rise with browRaise, eyelids that close with blink. It must mirror the live
channels every frame, recording or not.

**Interface (the room):** dark warm background, wood tones, cream text.
Left: the camera feed in a rounded frame like a monitor. Right: the test
head. Bottom: one big record button, a live readout of the four channel
values, frame counter. Minimal words. No dashboards, no settings maze.

**Do not touch:** the rig JSON shape; the channel names; 24 fps; the
download filename. Do not add cloud upload, accounts, or any generation —
the camera performance is the only input.

**Proof (required before done):** (1) a screenshot of the page with camera
live and the test head mirroring a smile; (2) a recorded `face-rig.json`
of at least 48 frames with non-zero jawOpen values on some frames;
(3) the same rig loaded back and playing on the test head with no camera.
Report all three. A claim without the rig file is not done.
