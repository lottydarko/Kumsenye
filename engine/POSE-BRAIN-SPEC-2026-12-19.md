# Pose Brain — Interpretation, Recognition, Prediction for Kumsenye

**Status:** Design spec + two running prototypes, Dec 19, 2026.
**"Pose Brain" is a working name — Lotty can rename it.**
Companion to `DARKONET-SPEC-2026-12-19.md` (the learned converter) and
the Frame Lab amendment (`kumsenye-frame-lab-AMENDMENT-2026-12-19.txt`,
the referee). This document specifies the **semantic layer**: what a
corrected motion *means* (interpretation), what action it *is*
(recognition), and what pose comes *next* (prediction).

---

## 0. Where this sits

DarkoNet answers "what are the correct joint rotations?" The Pose
Brain answers the three questions above it:

```
Track → [Converter slot: bendSolver / DarkoNet] → Post-layer
      → AUDIT → Calibrate → corrected rig
                              │
                              ├─► INTERPRETER → pose track + segments
                              │        └─► RECOGNITION → category + sub-label
                              │                 └─► Behavior Brain library,
                              │                     sequence builder
                              └─► PREDICTOR → audit pre-fill prior,
                                              occlusion-disagreement signal,
                                              solver / live-capture lookahead
```

Three placement rules, non-negotiable:

1. **The interpreter consumes audit-passed rigs only — never raw
   tracks.** Meaning extracted from un-audited motion is meaning
   extracted from tracker inventions. (The prototype in §5 runs on the
   benchmark *source track* because that is the data on disk today;
   that is a prototype expedient, named as such, not the design.)
2. **The predictor advises; the audit decides.** A predicted fill is
   a prior the audit's re-solve starts from — it is marked predicted,
   and the audit judges it exactly like any other repair candidate.
   §5's measured results are the reason this rule exists.
3. **Every output carries a number.** A pose label carries its
   distance to the prototype; a recognition carries its evidence; a
   prediction carries its measured error class. No vibes at any layer.

---

## 1. Interpretation — the pose-descriptor layer

### 1.1 The descriptor vector (per frame, computable, fixed)

Computed from a corrected rig rendered back to joint positions (or,
equivalently, from the audit-passed track's landmarks), pelvis-centered,
shoulder-width (SW) normalized — the Frame Lab's units throughout.
World landmarks use MediaPipe's convention (y down; "up" = −y).

| # | Descriptor | Definition |
|---|---|---|
| 1–2 | `elbow_L/R_deg` | Shoulder–elbow–wrist triangle angle (the Bend Rule's own angle) |
| 3–4 | `knee_L/R_deg` | Hip–knee–ankle triangle angle |
| 5–6 | `shoulder_L/R_deg` | Hip–shoulder–elbow triangle angle |
| 7–8 | `hipflex_L/R_deg` | Shoulder–hip–knee triangle angle |
| 9 | `spine_lean_deg` | Hip-mid→shoulder-mid vs vertical, signed by z |
| 10 | `pelvis_height_body` | (floor − hip image-y) / (floor − nose image-y); floor = 98th pct of ankle image-y |
| 11 | `pelvis_speed_sw_s` | Image hip-mid step length / image SW × fps |
| 12 | `stance_width_sw` | 3D ankle–ankle distance / SW |
| 13 | `ankle_height_diff_sw` | \|ankle_L y − ankle_R y\| / SW (step asymmetry) |
| 14–15 | `hand_height_L/R_sw` | (shoulder-mid y − wrist y) / SW; positive = hand above shoulder line |
| 16 | `arm_sym_deg` | \|elbow_L − elbow_R\| |
| 17 | `leg_sym_deg` | \|knee_L − knee_R\| |
| 18 | `twist_deg` | Shoulder line vs hip line in the xz plane — inherits amendment (b).3: when twist jitter > 6°/frame over the 12-frame window, the frame's twist descriptor is flagged low-confidence and excluded from prototype distance |

18 numbers per frame. Every one is a measurement the pipeline already
makes somewhere (Bend Rule triangles, posture panel signals); the
interpreter's job is to compute them in one place, in one format.

### 1.2 Pose prototypes — the pose library

A **pose prototype** is a stored, named, measured state:

```
{ id, name, centroid: descriptor[18], tolerance, frames_seen,
  source_clips: [...] }
```

- Prototypes are built by clustering descriptor vectors from
  audit-passed material (prototype: k-means, k=8, z-scored dims;
  the library grows by re-clustering as audited clips accumulate, and
  a human-approved prototype is never silently renamed — new clusters
  map to existing names by nearest centroid or arrive as new entries).
- **Naming is by rule over the centroid's measured values**, never by
  eyeballing: pelvis_height < 0.30 → `crouch`; 0.30–0.40 with mean
  knee < 155° → `semi-crouch`; |spine_lean| > 25° → `bend-forward`;
  max hand height > 1.0 SW → `reach-high` (> 0.35 → `arms-raised`);
  stance > 1.6 SW with ankle-height diff > 0.15 → `stride-step`;
  stance > 1.9 SW → `wide-stance`; mean knee < 150° → `knees-bent`;
  nothing fired → `stand-neutral`. Fired components join with `+`;
  collisions take `-2`, `-3` suffixes in size order.
- **Tolerance** per prototype = mean intra-cluster distance + 1 std
  (z-space), stored with the prototype.

### 1.3 The pose track

A frame's interpretation is its **nearest prototype + distance**.
Confidence = exp(−distance / tolerance). A frame whose distance
exceeds its nearest prototype's tolerance is **`unknown`** — stated,
never forced into the nearest label. Undetected frames are
`unknown (no detection)`. The pose track is the per-frame list of
(state, confidence) plus **segments**: maximal runs of one state,
with runs shorter than 4 frames merged into the longer neighbour
(a 1–3 frame label is tracker weather, not a pose). Segments carry
start/end frames and mean confidence. **The pose track and its
segments are what the sequence builder and the Behavior Brain
consume** — a sequence is a chain of segments, scored whole, exactly
as the Behavior Brain already treats action sequences.

### 1.4 Honesty rules for interpretation

- Unknown is a first-class output. A clip that is 40% unknown is a
  finding about the footage (or the library's coverage), not an error
  to paper over.
- Prototype names describe *measurements* (knees bent, hand high),
  never intentions ("preparing to jump" is recognition's job, §2, and
  even there it carries evidence).
- Descriptor calibration is framing-dependent: `pelvis_height_body`
  assumes the performer is full-frame. On cropped or partially framed
  footage the descriptor is internally consistent but its absolute
  scale drifts (measured on the benchmark track: centroid pelvis
  heights 0.62–0.73 vs the ~0.55 anatomical expectation — see §5).
  Prototypes built from one framing do not transfer blindly to
  another; the library records the source framing per prototype.

---

## 2. Recognition — segments → behavior categories

### 2.1 The label space

Recognition maps **segments** (not frames) onto the app's existing 7
behavior categories (`src/data/behaviorCategories.ts`) plus action
sub-labels:

| Category | Sub-labels (first set) | Primary signature |
|---|---|---|
| locomotion | walk-cycle, march, run, stride-turn | gait periodicity (below) |
| dance | step-in-place, bounce-step, phrase | periodicity + in-place pelvis + arm descriptors varying |
| falls | fall, recover, tumble | pelvis-height drop rate + recovery rise |
| action | strike, block, throw (performance ref) | wrist speed spike + arm extension |
| weapons | raise-aim, carry, drill-present | sustained reach/arm-configuration segments |
| gestures | reach-down, pick-up, point, conduct-beat | bend + hand-trajectory signatures |
| sport | squat-rep, lunge, jump | periodic pelvis-height + knee cycles |

### 2.2 The rule/statistics layer (first, and permanently the referee)

Each sub-label is a **computable signature** over the pose track +
descriptors. A recognition fires only when its signature's evidence
is present, and it reports the evidence:

- **walk-cycle / march:** dominant periodicity in the ankle
  difference signal in the 0.5–4 Hz band with prominence > 10× the
  band median, sustained ≥ 2 full periods; march adds pelvis travel
  in a consistent direction + higher step frequency regularity.
  In-place periodicity (pelvis travel range < 0.35 image units) with
  the same ankle signature is **step-in-place** (dance), not walking —
  the pelvis decides, not the feet.
- **pick-up:** a segment chain `bend-forward` (spine lean > 25° or
  pelvis-height drop) → hand height reaches its local minimum below
  hip line → return toward `stand-neutral`, total duration
  0.5–3 s. All three phases required; a bend without the return is a
  bend, not a pick-up.
- **fall:** pelvis height drops > 0.25 body-heights within 0.5 s and
  does **not** recover within the next 0.5 s. **recover:** the
  inverse rise within 2 s after a fall segment.
- **duck:** pelvis-height drop 0.10–0.25 body-heights with fast onset
  and fast recovery (the pick-up chain without the reach-down hand
  phase).

Every recognition output is `{category, sub_label, confidence,
evidence: [the measured features that fired], segment_range}`.
Confidence is the fraction/strength of signature components present —
a partial signature reports a partial confidence, never a rounded-up
certainty.

### 2.3 The learned layer (later, same gates as DarkoNet)

When interpreted segments accumulate (they are minted by the same
Seed runs that mint DarkoNet pairs), a segment classifier may be
trained on them: input = segment descriptor statistics + pose-track
state sequence; label = the rule layer's high-confidence outputs,
human-corrected where Lotty reviews them. It ships under DarkoNet's
discipline exactly: shadow mode first, scored against the rule layer
on held-out segments, promoted only on a measured win, and the rule
layer stays as fallback and referee. **No learned recognizer before
the interpreted-segment store is large enough to hold out an honest
test set** — the same 50k-frame-scale patience as DarkoNet Phase 1.

---

## 3. Predictor — next-pose prediction

### 3.1 Contract

Given the last N frames of interpreted state + rig (prototype context
window: 96 frames of positions), predict joint positions for the next
K frames, K ∈ {6, 12} at 24 fps (0.25 s / 0.5 s), in pelvis-centered
SW units over the Frame Lab's 13 key joints. Methods, in order:

1. **Physics baseline (constant velocity):** last position + mean
   velocity over the final 6 context frames, extrapolated. This is
   the temporal solver's extrapolation, productized — the floor any
   smarter method must beat.
2. **Gait-phase continuation:** per joint-coordinate least-squares
   fit of [1, t, sin ωt, cos ωt] over the context window, ω = the
   dominant ankle-oscillation frequency (ankle sum/diff FFT peaks,
   0.5–4 Hz band). Periodic actions phase-lock; the fit carries the
   cycle forward instead of a straight line.
3. **Prototype-transition statistics:** from the pose library,
   P(next state | current state, segment age) measured over all
   interpreted material; predicts the *state sequence*, and the
   position fill is the target prototype's centroid trajectory.
   **Not in the first prototype** — one benchmark track's transition
   counts are too thin to mean anything (§5). It enters when the
   interpreted-segment store gives it real frequencies to report.

### 3.2 The predictor's three jobs

1. **Audit pre-fill (a prior, not a repair).** Amendment (h).2's
   ladder is re-solve → interpolate → unrecoverable. The predictor
   inserts **before** interpolation as the re-solve's starting prior
   and as a candidate fill **only when interpolation has no future
   anchor** (gap runs to the clip's end, or the following frames are
   themselves questionable). Predicted fills are marked
   PREDICTED — a distinct mark from REPAIRED-BY-INTERPOLATION — and
   the audit's questionable-frame tests still run on them.
2. **Occlusion anticipation (a signal, not a verdict).** When
   prediction confidence is high (periodic segment, low measured
   error class) and the tracker's next frames disagree with the
   prediction beyond the method's measured error for that action
   class, the audit receives a `predictor_disagrees` flag on those
   frames — one more questionable-frame reason code, judged by the
   audit like the others.
3. **Live-capture lookahead.** The realtime draft (MediaPipe live)
   has no future frames at all — interpolation *cannot run there*.
   A one-frame-to-K lookahead from the physics/gait methods smooths
   the draft the performer sees. This is the one job where the
   predictor has no non-causal competitor, and §5 shows its error is
   horizon-stable for periodic motion — the honest case for it.

### 3.3 Measurement discipline

- Prediction error is **measured on held-out frames** (frames the
  predictor's context never includes), per gap length K and per
  action class, in SW units over the 13 key joints — the Frame Lab's
  referee units, so predictor numbers and compare numbers are the
  same currency.
- The standing comparison is the audit's blind linear interpolation
  across the same gap. **Interpolation is non-causal — it sees the
  frame after the gap — so it is the predictor's hardest baseline,
  and the report must say so every time.** A predictor that loses to
  interpolation offline can still be the right tool live (job 3) and
  at clip tails (job 1); a predictor that loses *and* is used where
  interpolation was available is a bug.
- **Predictions are never trusted beyond their measured error.** Each
  action class carries its measured error; the audit weighs a
  predicted fill by that class's number, not by the model's
  confidence in itself.

---

## 4. Integration map

| Plug point | What flows | Rule |
|---|---|---|
| Audit → Interpreter | Audit-passed rig (post-calibration best version) | Interpreter never sees raw tracks in production |
| Interpreter → Library | Pose track + segments stored on the `SavedDanceEntry` alongside rig/scores/audit | An entry without an interpretation is incomplete once this ships |
| Recognition → Library | Category + sub-label + confidence + evidence written to the entry; **corrects** the crawl-time category guess, never silently — the entry records both | Category in the library = recognition's verdict, with its evidence attached |
| Recognition → Sequence builder | Segment chains are the sequence units; action sequences are built from recognized segments, pelvis path continuous across them (existing Behavior Brain rule) | A sequence may not span an UNRECOVERABLE run (§h) — recognition treats it as a cut, same as the audit does |
| Predictor → Audit | Pre-fill prior + PREDICTED fills + `predictor_disagrees` reason code | Audit judges predicted frames with the same tests; PREDICTED is a mark, not a pass |
| Predictor → Temporal solver | Physics/gait extrapolation is the solver's edge behavior at clip boundaries | Solver keeps its velocity/acceleration caps; prediction never overrides a cap |
| Interpreter → DarkoNet (note only) | Descriptor vectors are candidate auxiliary inputs (a 19th–36th input slice) and segment labels are candidate auxiliary targets for DarkoNet v2+ | A note, not a redesign: DarkoNet's v1 contract (spec §1) is frozen; any change goes through its own phase gates with benchmark evidence |

---

## 5. Prototype results — measured, Dec 19, 2026

Code: `dance-brain/pose-brain/interpret.py` + `predict.py` (local,
not in the repo). Data: the aerobics benchmark track (480 frames,
24 fps, source track — see §0 rule 1's expedient note). Outputs in
`dance-brain/pose-brain/out/`.

### 5.1 Interpreter (`interpret.py`, k=8)

- **8 prototypes**, sizes 113 / 105 / 101 / 75 / 39 / 27 / 14 / 5
  frames. Rule-named: `knees-bent` (113), `stride-step` (105),
  `stride-step-2` (101), `stand-neutral` (75), `knees-bent-2` (39,
  the deep one: pelvis 0.44, knees 98°/116°), `knees-bent-3` (27),
  `arms-raised+knees-bent` (14), `knees-bent-4` (5).
- **81 of 480 frames (16.9%) interpreted as `unknown`** — beyond
  every prototype's tolerance. On a genuinely noisy 1986 VHS track
  that is the honesty rule working, not a failure to hide.
- **38 segments** after merging. The track reads as an aerobics
  routine changing moves: stand/knees-bent alternation early,
  `stride-step` dominating the final third (frames 354–479 mostly
  stride segments, mean confidence up to 0.58).
- **Gait:** ankle-sum (bounce) dominant **1.1 Hz** (period 21.8
  frames, prominence 22.9×); ankle-diff (alternating steps) dominant
  **0.8 Hz** (period 30.0 frames, prominence 21.4×). Strong, real
  periodicity — the recognition layer's gait evidence exists on this
  track.
- **Recognition demo (rule layer):** `dance / step-in-place`,
  confidence **0.5** — the periodicity evidence fired, the in-place
  pelvis evidence did **not** (image pelvis travel range ≥ 0.35), so
  the confidence stayed partial. The evidence list, not the label,
  is the product.
- **Fought us:** centroid `pelvis_height_body` reads 0.62–0.73
  across prototypes vs ~0.55 anatomical expectation — the floor /
  body-height normalization is framing-sensitive on this VHS source
  (§1.4's caveat, measured). Descriptors are internally consistent;
  absolute pelvis-height thresholds (fall/duck signatures) need
  per-source calibration before they can fire honestly.

### 5.2 Predictor (`predict.py`, held-out frames 360–479)

Mean per-joint error, SW units, 13 key joints. Predictors are causal;
interpolation is not (it sees past the gap) — stated again because
it decides how to read this table:

| Gap | const_vel | gait_phase | interp (non-causal) | Verdict |
|---|---|---|---|---|
| 6 frames (0.25 s), 9 gaps | 0.605 | 0.628 | **0.302** | predictor LOSES |
| 12 frames (0.50 s), 6 gaps | 1.019 | 0.633 | **0.413** | predictor LOSES |

- **The predictor loses to blind interpolation at both horizons on
  this track.** Plainly: where a future clean frame exists,
  interpolation is the better repair, and the audit's existing ladder
  already does it. The predictor does not replace it.
- Inside the loss, two real findings: (a) **gait-phase error is
  horizon-stable** (0.628 → 0.633 from K=6 to K=12) while constant
  velocity nearly doubles (0.605 → 1.019) — phase continuation is
  the right causal method for periodic motion; (b) worst joints are
  the wrists (15/16: ~0.92–1.09 SW) — aerobics arm swings are the
  least predictable channel, which is where a future learned
  predictor should spend its capacity.
- Where the predictor still earns its place, per §3.2: live-capture
  lookahead (no future frame exists — interpolation cannot run) and
  clip-tail gaps. Its pre-fill role is demoted by these numbers to
  *prior for the re-solve*, never a standalone fill where an
  interpolation anchor exists. The spec above is written to match
  the measurement, not the hope.

---

## 6. Honest limits

- **Interpretation is only as good as the audit beneath it.** The
  interpreter reads corrected rigs; where the audit systematically
  errs, the descriptors faithfully describe the error and the
  prototypes learn it as a pose. Same inherited-blind-spot risk as
  DarkoNet §7, one floor up.
- **Prototypes are population statistics.** A performer's idiosyncratic
  pose — the thing that makes a performance *theirs* — is exactly what
  sits far from every centroid and reads `unknown`. The library must
  never be used to "correct" a pose toward a prototype; it names
  poses, it does not grade them.
- **Recognition signatures are first-pass physics, not understanding.**
  The pick-up chain can fire on a bow-to-audience; the fall signature
  can fire on a deliberate fast crouch that doesn't recover because
  the clip ends. Evidence-carrying outputs exist precisely so a human
  (or the sequence builder's scoring) can overrule a fired signature.
- **Prediction cannot create information.** §5.2 is the measured
  version of this sentence. Periodic motion predicts; expressive
  motion mostly doesn't, and the per-class error table — not
  enthusiasm — decides where prediction is allowed to act.
- **One track is a prototype, not a validation.** Everything in §5 is
  n=1 clip. The gates that make these layers real are the same as
  DarkoNet's: more audited clips, held-out scoring, promotion only on
  measured wins.

---

## 7. File map

| Thing | Path |
|---|---|
| This spec (working copy) | `~/workspace/darko-animation-engine/dance-brain/POSE-BRAIN-SPEC-2026-12-19.md` |
| This spec (repo copy) | Kumsenye repo, `engine/POSE-BRAIN-SPEC-2026-12-19.md` |
| Interpreter prototype | `~/workspace/darko-animation-engine/dance-brain/pose-brain/interpret.py` |
| Predictor prototype | `~/workspace/darko-animation-engine/dance-brain/pose-brain/predict.py` |
| Prototype outputs | `~/workspace/darko-animation-engine/dance-brain/pose-brain/out/` |
| DarkoNet spec | `~/workspace/darko-animation-engine/dance-brain/DARKONET-SPEC-2026-12-19.md` |
| Frame Lab amendment | `~/workspace/proactivity/kumsenye-frame-lab-AMENDMENT-2026-12-19.txt` |
| Behavior categories | Kumsenye repo, `src/data/behaviorCategories.ts` |
| Benchmark track | `~/workspace/darko-animation-engine/dance-brain/library/aerobics86-source-track.json` |
