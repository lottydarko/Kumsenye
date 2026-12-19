# MOCAP RIG — real movement -> sequenced animation rig

Purpose (Lotty's words): translate real movement into a sequenced animation rig.

## How it works

1. **Capture.** A phone or webcam video of the real performance — dance move,
   walk, fight beat, gesture. One person, full body in frame, plain background
   helps but is not required.
2. **Track.** MediaPipe Pose (33 body landmarks) + Hands (21 per hand) run
   over the video frame by frame at the render frame rate. Every frame yields
   one pose: joint positions in 3D. Deterministic pass — same video, same track.
3. **Sequence.** The track is written as a rig file, same shape as the talk
   rig: `{ fps, frames: [ { joints: { hip: [x,y,z], ... } } ] }` — a
   *sequenced animation rig*: frame-numbered, resumable, editable. A bad
   stretch can be re-tracked or hand-fixed per frame without redoing the take.
4. **Retarget.** A scene reads the rig the same way it reads the talk rig:
   `setFrame(n, rig)` maps rig joints onto the character's bones
   (hip -> pelvis, shoulder/elbow/wrist -> arm chain, etc.). One real
   performance can drive any character.
5. **Combine.** Talk rig drives the face, mocap rig drives the body — same
   frame numbers, same scene, one render.

## Face rig (camera jaw)

`tools/face-rig.html` — the camera watches Lotty's face live (MediaPipe Face
Landmarker blendshapes: jawOpen, mouth smile L/R) and drives the same
`{ jawOpen, mouthWide }` rig the audio talk rigger writes. Two ways to rig a
jaw, one format: by microphone (audio envelope) or by camera (his actual
face). Record in the page -> rig JSON download -> any scene replays it.

## Status

Spec + rig format defined. Tracker module (video -> pose JSON) is the next
build; it needs one real test clip of Lotty moving to verify against.
Face rig page built; needs a live camera to verify (Chromebook cam works).

## Build status (Dec 18, 2026)

Tracker BUILT: `tools/mocap-tracker.html` — camera or video file in, skeleton
preview, Record → kumsenye-mocap rig JSON out. MediaPipe runtime + WASM + pose
model are VENDORED under `vendor/` (runs fully offline). Pipeline verified
headless: model loads, video plays, frames flow, rig records. Landmark
detection needs a REAL person in frame — a flat drawn stick figure returns
zero poses (the model wants real body shading/volume), so the live detection
check is Lotty on his Chromebook camera. Retargeter is next after ghost drive.
