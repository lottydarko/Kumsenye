# KUMSENYE — Studio prompt: the Dance Brain (Dec 19, 2026)

Full .md with builder's notes. The PASTE-ONLY version (no trimming) is
`KUMSENYE-STUDIO-DANCE-BRAIN-PASTE-2026-12-19.txt` — same folder.

---

## The prompt

Build "Kumsenye Dance Brain": a single-page app that LEARNS dances from
public videos and teaches them to the Kumsenye cast. It crawls, grabs,
tracks, converts, renders, compares, and corrects — a closed training
loop. Everything runs in the browser; heavy files stay in the app's own
storage.

### The loop (six stations, one page, status per station)

1. **Crawl** — search the Internet Archive from inside the app
   (`https://archive.org/advancedsearch.php`, mediatype:movies) with the
   user's keywords. The app is a BEHAVIOR BRAIN, not just dance: it ships
   with a behavior-category database, each category carrying its own
   crawl queries and source types. Default categories:
   - **Dance**: dance, aerobics, dance instruction, workout, choreography
   - **Locomotion**: walking, running, marching, sprint, physical training,
     military drill (drill footage is the cleanest full-body source that
     exists: one performer, front-on, repetitive)
   - **Falls & stunts**: pratfall, slapstick, stunt, falling, physical
     comedy — vintage comedy and public-domain features are the motherlode
     (solo falls, recoveries, chases, tumbles)
   - **Action & violence (performance reference)**: stage combat, sword
     fight, boxing, wrestling, martial arts demonstration, fight scene —
     the Archive's public-domain features and old instruction reels. This
     is ACTING reference: how a body throws, takes, and sells a hit
   - **Weapons handling**: marksmanship training, rifle drill, pistol
     instruction, military training film — how a trained body holds,
     raises, aims, and carries (training films show it slow and clean)
   - **Gestures & everyday**: sign language, conducting, preaching,
     public speaking, etiquette film, classroom film — hands, posture,
     emphasis: the dialogue-scene vocabulary
   - **Sport**: boxing training, gymnastics, calisthenics, track and
     field, weightlifting instruction
   Every library entry is tagged with its category, and the compare
   scores roll up PER CATEGORY — the library view shows which behavior
   families the rig performs well and which it bends.
   **Sequences, not just moves**: the database's top level is the ACTION
   SEQUENCE — chained behaviors that play as one continuous performance
   (enter → cross → draw → fire → fall; chase → tackle → roll → recover
   → run off). The app can assemble a sequence from library entries:
   crossfade at the joins, pelvis path continuous across the chain (each
   next entry starts where the last one's hips ended — no teleporting),
   and the compare step can score a whole sequence end-to-end. A
   sequence whose joins pop or whose hips jump is flagged, not shipped.
   Goal of the database: coverage — when a scene asks the rig for
   anything (a dance, a drill, a fall, a fight beat, a full action
   sequence), a scored, ready entry exists.
   Show crawl results as a list: title, year, duration, license note,
   category. Only public-domain / openly licensed items get a "Grab"
   button — if the license is unclear, the item is listed but cannot
   be grabbed.
2. **Grab** — one click downloads the chosen video (smallest adequate
   file: prefer the archive's `.ia.mp4` derivative), into the app. Let
   the user set a segment (start second + length, default 20 s). One
   download at a time; show progress; never parallel-hammer archive.org.
3. **Track** — run MediaPipe **Pose Landmarker** (33 landmarks, WORLD
   landmarks on) over the segment at 24 fps. Show the grade immediately:
   detection %, mean visibility, leg-visibility profile. Below 80%
   detection the source is REJECTED with the reason shown — the brain
   does not learn from dirty tracks.
4. **Convert** — landmarks → joint directions → bone rotations on the
   shared Kumsenye rig (86 body bones; names from the rig list:
   pelvis, spine_01…05, neck_01/02, head, clavicle/upperarm/lowerarm/
   hand L/R, thigh/calf/foot L/R). Aim each bone from its joint toward
   the child joint in rest-pose space. Output: a dance rig file
   (`kumsenye-mocap` format: fps 24, per-frame bone rotations in degrees
   about local axes, applied via `armature.poseModifier`, post-multiply,
   indices from `rigBoneNames` — NEVER `boneNames`). Waist-up sources
   (legs low-visibility) convert upper body only — leg bones are simply
   absent from the rig. NEVER invent leg motion.
   **THE HIPS RULE (the momentum fix — most important step in this app):**
   MediaPipe WORLD landmarks are hip-centered — measured fact: across a
   full dance the world-space pelvis travels 0.00 m, because the format
   stores every joint relative to the hips. A rig built from world
   landmarks alone has NO root motion: no weight shift, no bounce, no
   travel — it dances in a jar and looks dead. So the converter MUST fuse
   both landmark sets: limb directions and twist from WORLD landmarks,
   and the pelvis PATH from IMAGE landmarks (hip midpoint in frame,
   frame by frame; depth estimated from frame-to-frame body scale —
   torso length in frame vs its median). Smooth the path (5-frame moving
   average: momentum is smooth, tracker jitter is not) and write it into
   every frame as the pelvis position (`__pelvisT`, absolute position on
   the pelvis bone, bind position + path − path[start]). A converted
   dance whose pelvis travel is ~0 m is a FAILED conversion — the app
   must report the travel in meters next to every dance and flag
   anything under 0.1 m on a full-body source as broken.
   **THE BEND RULE (axis discipline — read before writing any rotation):**
   NEVER emit a raw swing quaternion (shortest-arc from rest direction to
   target direction) for a hinge joint. A shortest-arc swing picks its
   own axis, and on an elbow or knee that axis is usually the WRONG one —
   the limb bends sideways or twists instead of hinging. Instead:
   1. **Hinges get ONE fixed axis.** Elbows and knees bend about the
      limb's lateral axis only (the axis pointing sideways through the
      joint, perpendicular to the limb and to the body's forward). The
      bend ANGLE comes from the tracked joint triangle: the angle at the
      elbow between (shoulder→elbow) and (wrist→elbow); at the knee
      between (hip→knee) and (ankle→knee). Angle = 180° − that triangle
      angle. Sign: elbows and knees bend ONE way only — clamp the angle
      to [0°, 150°] and never emit a negative hinge angle. If the math
      produces a negative or sideways bend, the axis sign is flipped:
      negate the axis, not the angle.
   2. **Determine each hinge axis ONCE, from the rig's own bind pose**
      (the child's rest offset direction × the bone's rest direction,
      normalized) — do not recompute it per frame. Per-frame axes are
      how bends wobble and flip mid-motion.
   3. **Ball joints (shoulder, hip) get swing + twist, separated.**
      Swing aims the limb (shortest arc is fine HERE), twist is the
      rotation about the limb's own long axis, estimated from the next
      joint down (elbow position relative to the shoulder–wrist plane;
      knee relative to hip–ankle). Never fold twist into the swing —
      that is what makes arms corkscrew.
   4. **Spine bends distribute**: the total lean from the pelvis→chest
      direction is split across spine_01…spine_05 in fixed shares
      (10/15/20/25/30%) about the lateral axis for pitch and the
      vertical axis for yaw — never dumped into one vertebra, which is
      what makes backs fold like hinges.
   5. **Self-check before export**: for every frame, recompute the elbow
      and knee world positions from the converted rotations and compare
      against the tracked positions. If a hinge joint's error exceeds
      its neighbors' by 2×, the bend axis for that bone is wrong — flip
      its sign once, recompute, keep the better. Log any bone whose axis
      was flipped. A conversion that skips this check is unfinished.
5. **Perform + render** — the dance plays on a cast member (the six Pinoc
   vsplats, loaded with `@viggle/splat-engine-three` exactly as the
   Timeline Room does) on the round stage; capture the performance as
   frames (canvas capture at 24 fps) for the compare step.
6. **Compare + train** — run the SAME Pose Landmarker over the rendered
   frames. Convert both tracks (source and render) to 2D image-space
   joint positions, root them at the pelvis, scale by shoulder width,
   and diff per joint per frame. Report: overall error (mean joint
   distance, in shoulder-widths), the worst 3 joints, the worst 5
   frames. Then apply ONE correction pass: per-joint gain (start 1.0)
   adjusted toward reducing that joint's error (bounded 0.5–2.0),
   re-render, re-compare, and KEEP the better score. Log every round:
   dance name, source, score before/after, gains. The library lists
   dances with their scores — a dance is "learned" when its compare
   score stops improving, and the UI says exactly that, with the number.

### The Seed button (autonomous mining/seeding)

One button: **"▶ Seed the Library"**. Pressing it runs the ENTIRE loop
hands-free, as a background process the user can watch or walk away from:

- It works through the behavior categories in order, running each
  category's crawl queries, and for each result: license check → grab →
  segment → track → grade → convert (hips rule + bend rule + self-check)
  → perform → compare → one correction round → store the entry (rig +
  category + scores + gains) in the library. Good entries are SEEDED
  into the library; rejected sources are logged with their reason and
  skipped, never retried in the same run.
- **Live run panel**: current category, current item, station, and a
  running tally — seeded / rejected / failed, with the reason for each.
  A **Stop** button halts cleanly after the current item finishes; the
  run can resume later and skips everything already in the library
  (dedupe by Archive identifier + segment — the same source is never
  seeded twice).
- **Politeness + safety limits, hard-coded**: one download at a time,
  a pause between items, a per-run item cap the user sets (default 10),
  and the run stops on its own when the cap is hit or the queries run
  dry. If archive.org errors or throttles, the run backs off and says
  so — it never hammers.
- Storage is the app's own (IndexedDB): the library persists between
  sessions, and an **Export Library** button downloads the whole
  database (rigs + scores + log) as one file that loads in the Timeline
  Room. Seeding while the tab is closed is NOT promised — the panel
  says the tab must stay open.
- **Background-proofing (so the user can do other things while it
  mines)**: while a Seed run is active, the app MUST (a) request a
  Screen Wake Lock (`navigator.wakeLock.request('screen')`) and
  re-acquire it whenever the tab becomes visible again after a
  visibility change; (b) play a silent audio keep-alive (a looping
  near-zero-volume tone via WebAudio) so Chrome classifies the tab as
  active media and does not freeze or discard it; (c) run the pipeline
  in chunks that yield to the event loop, so the tab never shows as
  hung. The run panel shows a "keep-alive: ON" indicator while both
  are active, and warns once if the Wake Lock request is denied. The
  honest limit, stated in the panel: the tab must stay OPEN (not
  closed) — but it can sit behind other tabs and other work.

### Rules

- Scores are the product. Never call a dance learned without a compare
  number. Never hide a regression: if a correction round scores worse,
  the log shows it and the previous gains stay.
- The compare judges the RENDER against the SOURCE — if the tracker
  can't see the rendered character (splat too faint/small), the compare
  reports "render not trackable" instead of a fake score.
- Keep only the dance rigs, scores, and logs — not a library of
  downloaded videos. Segments are working material, discarded when the
  user clears them.
- One performer sources only for v1: multi-person videos get tracked as
  "lead performer" (largest/centered pose) and the UI says so.

### What success looks like

Search "aerobics" → grab a public-domain tape → grade: 100% detected →
convert → Sevan performs it on stage → compare: error 0.21 → correct →
re-render → 0.16 → library gains a dance named from its source, score
attached, ready to load in the Timeline Room.

---

## Builder's notes (not part of the paste)

- Precedent numbers (Muse's local run, Dec 19, 2026): 1986 aerobics
  segment tracked 479/480 frames, mean visibility 0.878, legs >0.5 in
  375/480. The BodyRock workout clip: 480/480 detected but leg
  visibility <0.2 on ALL frames — the canonical waist-up reject/partial
  example. Both behaviors are the spec for the grader.
- Method honesty: Kinect (2010) = structured-light depth + a forest
  trained on ~1M mocap poses — HARDWARE depth. We have no depth sensor;
  MediaPipe world landmarks estimate depth from a single RGB image.
  The compare step is our substitute for Kinect's ground truth: it
  catches depth errors the tracker itself believes.
- Local brain status: Muse's VM version of this loop is mid-build —
  source track for the aerobics segment is captured; the render/compare
  half runs on Studio/school GPUs because this VM renders a vsplat
  frame too slowly (~50 s/frame) for a 480-frame cycle. This Studio app
  IS the fast half of the brain; the local half keeps crawl/track/grade.
