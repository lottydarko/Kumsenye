# KUMSENYE — Studio prompt: full-body mocap in the Timeline Room (Dec 19, 2026)

Paste this whole prompt into the EXISTING Kumsenye Timeline Room project
(the one with the Pinoc cast already working). It adds body tracking to the
record: one camera take = face + body + audio, one rig file.

---

## The prompt

Extend the Mocap tab: the live camera now tracks the performer's BODY as
well as their face, and Record captures both into a single performance.

### Tracking

- Run MediaPipe **Pose Landmarker** (33 landmarks, world landmarks) on the
  same camera feed, alongside the existing Face Landmarker. One feed, two
  trackers, same frames.
- Convert each frame's pose into joint rotations for the character rig.
  The rig's body bones (exact names, from `rigBoneNames` — the same list
  the face driver uses; indices always from `rigBoneNames`, NEVER
  `boneNames`):
  `root`, `pelvis`, `spine_01`…`spine_05`, `neck_01`, `neck_02`, `head`,
  `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`,
  `thigh_l/r`, `calf_l/r`, `foot_l/r`.
  (Finger and toe bones exist in the rig but pose tracking does not drive
  them — leave them to the body clip.)
- Method: for each bone, aim it from its joint's world position toward the
  child joint's world position (landmark positions → bone directions),
  computed in the character's rest-pose space. Shoulders/elbows/wrists →
  arm chains; hips/knees/ankles → leg chains; shoulder-line + hip-line →
  pelvis and spine lean; nose/ears → head.
- Apply body rotations through `armature.poseModifier`, composed WITH the
  existing face driving (face contract unchanged: jaw pair, corners,
  brows, gain 2.0). Body and face in the same modifier pass, face applied
  after body so head-pose never fights jaw.

### Waist-up honesty (hard rule)

- Pose landmarks carry visibility scores. When hips/knees/ankles are out
  of frame or low-visibility (waist-up framing), DO NOT invent leg motion:
  legs stay with the idle clip, pelvis stays planted, and the UI shows
  "Body: waist-up — legs on idle". When the full body is visible, legs
  track and the UI shows "Body: full". Never fake a walk from a waist-up
  take.
- Root placement: pelvis position anchors the character on the stage —
  horizontal sway and lean come from the real pelvis landmarks. No root
  translation guessing: if the performer walks out of frame, the character
  stays at the stage anchor (locomotion across the floor is body clips'
  job, not this pass).

### Recording — one take, one file

- Record now writes a COMBINED rig at 24 fps:
  `{ app: 'kumsenye-performance', version: 1, fps: 24, frames: [ { face:
  { jawOpen, mouthWide, browRaise, blink }, body: { boneName: [x,y,z]
  euler degrees, … }, audio: <same take's audio ref> } ] }`.
  Body entries only for bones actually tracked that frame (waist-up takes
  simply omit leg bones).
- Playback: the combined rig drives any cast member — face through the
  face contract, body through poseModifier — replacing the idle clip for
  tracked bones, idle filling the rest. Export Rig downloads the combined
  file. The existing face-only rig format still loads.

### UI

- The Live Camera panel gains a framing guide: a simple full-body outline
  overlay — green when the whole body is in frame, amber at waist-up, with
  the "Body: full / waist-up" readout. Keep sensitivity, Record/Play,
  Export Rig, and all existing face readouts.
- If Pose Landmarker fails to load, the app says so and face mocap keeps
  working alone — never a silent blank, never a dead Record button.

### What success looks like

Step back so the camera sees you head-to-toe → outline goes green →
Record → wave an arm, turn, shift your weight: the cast member does it,
face talking at the same time → Play replays the whole take → Export gives
one file that performs the same on every cast member.

---

## Builder's notes (for Muse's file, not part of the paste)

- Bone list verified from the live rig dump (`lipsync-test/rig-dump.json`,
  Dec 18, 2026): 86 body bones, names exactly as above.
- Engine-side precedent: `src/mocap-rig.md` + `tools/mocap-tracker.html`
  already run MediaPipe Pose (vendored, offline) into a kumsenye-mocap rig;
  this prompt is the Studio-side twin, merged into the performance format.
- Known capture limits to respect in copy: pose needs a real person with
  body shading/volume (flat drawings read zero); fingers are not tracked
  by Pose Landmarker — hand detail would need the Hands model, a later pass.
- The waist-up rule is Lotty's call (Dec 19, 2026): no invented legs, ever.
