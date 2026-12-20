# DarkoNet — Kumsenye's Own Body-Movement Neural Network

**Status:** Design spec, Dec 19, 2026. No model exists yet. This document
specifies the network, the training-data factory that feeds it (built and
running — see §3.5), and the gates it must pass before it touches a real
conversion.
**"DarkoNet" is a working name — Lotty can rename it.**

---

## 0. The idea, in Lotty's words and ours

> "Integrate this into body movement AI — build our own neural network."

The Frame Lab already manufactures the one thing a neural network needs
and nobody can buy: **supervised correction pairs at scale.** Every
Behavior Brain Seed run produces, for the same clip:

- the **raw tracker output** (MediaPipe pose landmarks, visibility, and
  the audit's per-frame questionable-frame flags), and
- the **final audited, calibrated rig** — after conversion, the internal
  audit, and the calibration loop have fixed everything they can catch.

That pair *is* a training example: input = what the tracker said,
label = what the truth turned out to be after our own referee process.
DarkoNet learns **correction**. It does not learn "pose estimation" —
MediaPipe still does that. It learns the mapping our hand-written
converter (Bend Rule + hips fusion + gain loop) currently computes,
including the fixes for the failure modes we have measured by name:
pelvis-path deletion, twist noise, occlusion invention, elbow flips.

Rollout is conservative by design: first the network **assists**
(shadow mode, scored but unused), then it **converts** (primary, with
the hand-written converter as fallback), and at every stage the Frame
Lab's compare is the referee. The audit and the calibration loop are
**never** removed — the network's output goes through both, exactly
like the hand-written converter's output does today. The pitch, in one
line: **a learned converter, verified by the same referee.**

---

## 1. Input / output contract

The rig format does not change. DarkoNet is a drop-in converter: it
consumes a source track and emits exactly what
`convertFramesWithBendRule` emits today — per-frame `BodyBoneEulerMap`
(rest-relative Euler XYZ degrees over `BODY_TRACKED_BONES`, 24 bones)
plus `__pelvisT`, which slot unchanged into `KumsenyeMocapRigFile`
(`{t, body, __pelvisT}`) and into the `body` field of
`kumsenye-performance` frames.

### 1.1 Input tensor — per frame, 331 floats

| Slice | Dims | Content |
|---|---|---|
| `[0:99]` | 33 × 3 | Pose **world** landmarks (x, y, z), MediaPipe order |
| `[99:165]` | 33 × 2 | Pose **image** landmarks (x, y) — the pelvis path lives here (hips rule) |
| `[165:198]` | 33 | Per-landmark **visibility** |
| `[198:203]` | 5 | **Audit flag channels** (see below) |
| `[203:331]` | 128 | **Hand block**: 21 landmarks × 2 hands × 3 (xyz) + 2 presence flags; zero-filled with presence = 0 when Hand Landmarker has no hand (Frame Lab amendment §e) |

Audit flag channels, mirroring Frame Lab amendment (h.1) reason codes:

0. `low_visibility` — any joint visibility < 0.5
1. `occlusion_suspect` — detected-but-invented position suspected
2. `twist_low_conf` — twist jitter > 6°/frame over the 12-frame window (amendment b.3)
3. `pelvis_broken` — fused pelvis travel < 0.1 m on a full-body clip
4. `elbow_suspect` — amendment g.1 FK elbow-chain check

### 1.2 Temporal context

The model consumes **sequences**, not single frames. Training and
inference both run on windows of **±12 frames** of context around each
output frame (0.5 s each way at 24 fps — the same window the audit's
re-solve step uses, amendment h.2.i), so the network sees exactly the
evidence the audit sees. The architecture's receptive field (§2) is
wider than the minimum window; the ±12 figure is the guaranteed
context floor at sequence edges.

### 1.3 Output tensor — per frame, 99 floats + mask semantics

| Slice | Dims | Content |
|---|---|---|
| bones | 24 × 3 = 72 | Euler XYZ degrees per `BODY_TRACKED_BONES` entry, rest-relative — identical semantics to `BodyBoneEulerMap` |
| pelvis | 3 | `__pelvisT` (x, y, z): bind position + fused path − path[start], meters |
| confidence | 24 | Per-bone confidence in [0, 1] — the network's own estimate that this bone's rotation is right. Low-confidence bones are how the audit (which still runs) decides where to look first; confidence is **never** displayed as accuracy — the compare score is the accuracy. |

Bones the network cannot support on a given frame are emitted with
confidence near 0 rather than invented rotations — the same honesty
rule as the waist-up framing rule (legs stay on idle, never invented).

---

## 2. Architecture

### 2.1 The choice: a small dilated temporal convolutional network (TCN)

**DarkoNet v1** (concrete, buildable):

- **Per-frame encoder:** MLP 331 → 128 (one hidden layer), applied
  independently per frame.
- **Temporal trunk:** 6 residual TCN blocks, width 128, kernel 3,
  dilations 1, 2, 4, 8, 16, 32, **non-causal** (this is an offline
  pass — future frames are available and the audit already uses them;
  there is no reason to blind the model to them). Receptive field
  ≈ 253 frames ≈ 10.5 s at 24 fps — phrase-level context, far beyond
  the ±12-frame floor.
- **Heads:** per-frame linear heads from the trunk: 72 (bone Eulers) +
  3 (pelvis) + 24 (confidence, sigmoid).
- **Parameter budget: ~1.2 M parameters** (≈ 5 MB fp32 ONNX,
  ≈ 1.3 MB int8-quantized). Export target: **ONNX**, run with
  **ONNX Runtime Web** (WASM/WebGPU) inside the Studio app.
- **Speed target (a target, to be measured at Phase 2, not a claim):**
  a 480-frame (20 s) clip converts in under ~2 s on a mid-range laptop
  — i.e. the offline pass runs at ≥ 10× realtime. Realtime/live
  capture is explicitly **not** a v1 goal; the realtime tracker stays
  MediaPipe, and DarkoNet runs where the temporal solver runs today:
  after capture, as the master pass.

### 2.2 Why this size, and why not bigger

- **The data decides the size.** Phase 1 trains on ~50 k real frames
  (§4). A 100 M-parameter transformer would memorize that in an
  afternoon and generalize to nothing. A ~1 M-parameter TCN is the
  largest model our data can honestly feed, and corruption
  augmentation (§3.3) multiplies its effective diet.
- **TCN over transformer at this scale:** fixed, known receptive
  field; no quadratic attention cost over long clips; trains stably
  on small data; convolutions over landmark sequences are the
  well-trodden shape for pose refinement. A 2–4 layer transformer
  encoder is the named **alternative for later**, revisited only when
  audited real frames pass ~500 k and the TCN's benchmark numbers
  plateau — bigger is earned by data, not by fashion.
- **Browser-resident is a hard requirement.** Kumsenye's law is an
  engine that runs in the tab, on Lotty's machines, with no landlord.
  Any architecture that needs a server GPU at inference time is
  disqualified no matter how accurate it is in a paper.

### 2.3 The fixed biomechanical post-layer (NOT learned)

The network's raw output passes through a **fixed, hand-written
projection layer** before it becomes a rig — the Frame Lab accuracy
stack's hard constraints (amendment f.4), applied after the network,
outside it:

- **Bone-length lock:** landmarks/joint positions implied by the
  output are projected onto the performer's measured skeleton (median
  bone lengths over the clip). A bone cannot change length between
  frames — the network is never given the chance to output one that
  does.
- **Range-of-motion clamps:** the Bend Rule's hinge discipline
  (elbow/knee [0°, 150°], fixed bind-pose hinge axes) and the
  amendment's ROM table (shoulder, hip, neck, spine-lean distribution
  10/15/20/25/30 across spine_01..05).

These are constraints, not suggestions, and they are deliberately
**not learned**: a network trained on finite data will eventually
propose an impossible body; the post-layer makes that output
unrepresentable. The network learns *style of correction*; physics
keeps veto power.

---

## 3. The training-data factory (the heart)

### 3.1 How real pairs are minted

For every Behavior Brain item that completes the pipeline:

```
Seed/Grab → Track → Convert → AUDIT → Calibrate (rounds, logged)
   input pair-half  = raw source track (landmarks + visibility)
                      + audit flags per frame
   label pair-half  = the FINAL rig after audit + calibration
                      (the best-scoring kept version, with its rounds log)
```

One pair = one clip. The pair is stored with its full audit report and
its compare scores. Storage format: the factory's `.npz` layout (§3.5)
is the working format; the app-side export adds pairs to the behavior
library export file's lineage (a `SavedDanceEntry` already carries its
rig, gains, rounds, and scores — the pair is those fields plus the
source track).

### 3.2 The label-quality gate

**Pairs from clips with > 10% unrecoverable frames are excluded from
training.** (Same threshold as amendment h.3's reference-only rule —
one number, used consistently.) Garbage labels teach garbage: a clip
whose audit couldn't repair it has a label that is part invention, and
training on invented labels teaches the network to invent. Excluded
pairs are kept, flagged, as *evaluation* material (hard cases the
benchmark can report on) — never as training input.

### 3.3 Synthetic augmentation: re-corruption

Real audited footage is scarce; corruptions are free. The factory
takes any clean (input, label) pair and mints new pairs by corrupting
the **input only** with measured noise profiles — the exact failure
modes the Frame Lab verify harness already simulates:

| Corruption | What it does | Measured basis |
|---|---|---|
| `pelvis_deletion` | Re-centers world landmarks on the hip midpoint per frame | MediaPipe world landmarks are hip-centered: the aerobics track's world-space pelvis travel measures **0.00 m** over 480 frames |
| `twist_jitter` | Rotates upper-body landmarks about the spine axis by a jittery per-frame angle | Twist channel on a simple track swung through a **717° range** (Frame Lab diagnosis) |
| `occlusion_burst` | 4–8-frame bursts: 1–3 joints teleported ~1.5 shoulder-widths, visibility dropped to 0.1–0.3 | Verify harness TEST 3 (6-frame burst; audit flagged exactly the injected frames) |
| `visibility_noise` | Gaussian landmark noise, σ ∝ (1 − visibility) | Tracker confidence and tracker error are anti-correlated by construction |

Labels stay clean in every variant. One real clip therefore yields an
unbounded family of pairs spanning the corruption space the network
will actually meet — including combinations (`full_stack`: all four at
once) that real footage may not have shown us yet.

### 3.4 Public corpora: bootstrap only, licenses honored

Two public mocap corpora may **bootstrap** the factory (pretraining /
extra pairs) before Kumsenye's own pairs are numerous:

- **AMASS** — a large unified corpus of mocap in SMPL body-model form.
  Distributed for **research purposes under its own license terms**
  (registration required; no redistribution; commercial use is not
  granted by the research license). Bootstrap-only.
- **CMU Motion Capture Database** — **free for research use** under
  CMU's terms (use is permitted for research; credit/acknowledgment
  per their terms; it is not a public-domain release).

Rules, plainly: these corpora are used **only** to bootstrap; their
license terms are honored (no redistribution of their data, no
commercial claim on models whose training is dominated by them, no
shipping their data inside any Kumsenye pack); and neither corpus
knows anything about *our* rig, *our* tracker, or *our* audit — their
pairs must be re-rendered through our tracker's landmark format and
our converter's rig format before they are pairs at all. **The
long-term moat is Kumsenye's own audited pairs**: data nobody else
has, in exactly the input/output format the network serves, growing
with every Seed run. Bootstrap data gets the network walking; our own
data is what makes it *ours*.

### 3.5 The factory, as built (v1, running)

`~/workspace/darko-animation-engine/dance-brain/data-factory/make_pairs.py`
— Python (numpy + scipy), reads an existing (source track, rig) pair
and mints augmented pairs + a manifest. First real batch, minted from
the verified aerobics pair (480 frames) on Dec 19, 2026:

- **9 pairs, 4,320 total frames** (1 clean + 8 corruption recipes)
- Corruption mix: pelvis_deletion ×4 pairs, twist_jitter ×4,
  occlusion_burst ×4, visibility_noise ×3
- Per-pair files: `input` (480 × 331 float32), `label_euler`
  (480 × 24 × 3), `label_mask`, `label_pelvis_t` (480 × 3), `flags`
  (480 × 5); `manifest.json` counts everything
- Flag totals across the batch: low_visibility 2,316 frames,
  occlusion_suspect 73, twist_low_conf 211, pelvis_broken 1,920,
  elbow_suspect 45
- The clean pair's own flags are honest about the source: 252/480
  frames have some joint under 0.5 visibility and 23 frames trip the
  twist-jitter threshold **with no corruption applied** — the 1986
  VHS track is genuinely noisy, which is the entire reason this
  project exists.

**Measured finding baked into the factory:** the elbow_suspect flag
cannot use an absolute shoulder-width threshold on real footage.
Measured on this source: elbow-chain acceleration median **0.80
SW/frame²**, real max **3.34 SW/frame²** — while an injected 1.5 SW
teleport produces only ~1.5 SW/frame², *inside* the real distribution;
local-fit deviation on clean frames medians 0.22–0.40 SW. The verify
harness's synthetic track was smooth FK motion and flattered absolute
thresholds. So the factory's elbow flag is a **relative proxy**
(pair's own 99th-percentile acceleration), documented as such; the
app's audit computes the true FK-based g.1 flag for real Seed pairs.
This is recorded here because it matters beyond the factory: **on real
footage, suspicion is relative or it is noise.**

### 3.6 Where the existing code fought the design (named, not hidden)

1. **The local rig is axis-angle; the app is Euler.** The dance-brain
   `aerobics86-dance-rig.json` stores bones as `{axis, deg}`; the
   app's canonical `BodyBoneEulerMap` is Euler XYZ degrees. The
   factory converts axis-angle → Euler XYZ (scipy) so labels match
   the app contract. One of the two should win permanently — the
   app's format is the contract, so the local converter is the one
   that should change.
2. **The local converter emits 9 of 24 bones.** `convert.py`'s rig
   carries upperarm/lowerarm/thigh/calf (×2) + spine_01 only. Labels
   therefore ship with a per-bone **mask**, and the manifest states
   coverage (9/24) out loud. Phase 0 pairs minted from the local
   converter are partial-label pairs; pairs minted from the app's
   converter (which emits the full tracked set) are the complete ones.
3. **The source track has a literal hole.** Frame 188 of the aerobics
   track JSON is `null` — the benchmark's one undetected frame
   (479/480). The factory holds the previous frame's landmarks with
   visibility 0 and lets the low_visibility flag name it; it does not
   invent motion.
4. **No hands in the founding pair.** The aerobics pair predates the
   hand pass (amendment §e), so its hand block is zero-filled with
   presence 0 — the contract carries the block from day one so hand
   pairs slot in without a format change.
5. **Visibility rides in the image block.** The local track stores
   `[x, y, visibility]` per image landmark and no visibility on world
   landmarks; the factory splits it into the contract's layout. The
   app's `SourceTrackFrame` keeps them as separate arrays already —
   another local-format divergence the factory absorbs.

---

## 4. Training loop & where it runs

- **Training is offline, in Python/PyTorch, never in the browser.**
  The browser only ever runs **inference** with the exported ONNX
  model. (Training script is Phase 1 work; this spec fixes its
  contract: it consumes the factory's `.npz` pairs + manifest, trains
  the §2 architecture, exports ONNX + a model card.)
- **Where the GPU comes from — honestly:** Lotty has no local GPU.
  Starting point is **Google Colab's free tier** (a T4-class GPU when
  available), with its real limits stated: sessions are time-capped
  and can be reclaimed, GPU availability is not guaranteed, and long
  runs need checkpointing to survive both. School machines are the
  other named option when accessible. At ~1.2 M parameters and tens of
  thousands of frames, v1 training is sized to fit inside those
  limits — another reason the model is small. If training ever
  outgrows free tiers, that is a decision for Lotty with real numbers
  in hand, not an assumption baked in here.
- **Loss:** Euler-angle error on masked bones (circular-aware: angles
  are compared on the circle, not the number line) + pelvis-path error
  (meters) + a confidence-calibration term (predicted confidence vs
  realized per-bone error), so the confidence head learns to mean
  something.
- **Versioning & the gate:** every trained model version is scored,
  before it may convert anything, on:
  1. the **standing benchmark** — the 1986 aerobics clip (Frame Lab
     amendment f.6), and
  2. a **held-out set** of audited pairs the model never trained on.
  The Frame Lab compare decides: **a model version ships only if its
  overallError beats the hand-written converter's numbers on both.**
  The model card (data manifest hash, pair count, benchmark scores,
  converter scores, win/loss) is stored with the model. A model that
  loses is kept, scored, and never promoted — same rule as the
  calibration loop's keep-if-improves, applied to the converter
  itself.

---

## 5. Integration map

The pipeline gains exactly one new slot. Everything else is untouched.

```
Track (MediaPipe pose + hands — UNCHANGED)
  → [CONVERTER SLOT]
        today:  convertFramesWithBendRule (bendSolver)
        Phase 2: DarkoNet runs in shadow alongside (output scored, unused)
        Phase 3: DarkoNet primary; bendSolver is the fallback
     → fixed biomechanical post-layer (§2.3 — applies to BOTH converters)
  → AUDIT (Frame Lab h — UNCHANGED, runs on network output too)
  → Calibrate (computeNextGains rounds — UNCHANGED;
               gains fine-tune network output exactly as they
               fine-tune converter output today)
  → Perform / Store (SavedDanceEntry, rounds log — UNCHANGED)
```

Plug points, concretely:

- The converter slot is the existing Convert station in the Behavior
  Brain: it already turns a `SourceTrackFrame[]` into a
  `KumsenyeMocapRigFile`. DarkoNet implements the same signature.
- The audit is **not exempted** for network output — amendment h.2's
  repair ladder (re-solve → interpolate → unrecoverable) applies to
  whatever the slot produced. A network hallucination gets flagged,
  repaired, or cut exactly like a converter error.
- Calibration gains apply on top of network output unchanged; if the
  network is good, the loop simply finds less to fix, and its rounds
  log proves it.
- DarkoNet inference runs in the Studio app via ONNX Runtime Web,
  vendored like the MediaPipe models — no network calls, no API keys,
  no landlord.

---

## 6. Phases, with honest gates

**Phase 0 — Data factory only. (STARTED — factory v1 is built and has
minted its first batch, §3.5.)**
Every Seed run mints pairs; augmentation multiplies them. No model is
trained, nothing in the app changes. **Gate to Phase 1:** ≥ **50,000
audited real frames** in the pair store (≈ 35 minutes of audited
motion at 24 fps; ≈ 100+ clips of the benchmark's length). Why that
number: it is the floor at which a ~1.2 M-parameter corrector, fed
with corruption augmentation on top, can plausibly learn correction
instead of memorizing clips — and it is reachable purely from Seed
runs doing their normal job. Below it, training would be theater.

**Phase 1 — First training runs.**
Train v1 on the pair store (bootstrap corpora optional, per §3.4
rules). Score on benchmark + held-out set. **Gate to Phase 2:** the
model exists, its model card is written, and its scores are *recorded*
— win or lose. (Losing at Phase 1 is information, not failure: the
gap analysis feeds the factory — which corruptions, which joints,
which categories need more pairs.)

**Phase 2 — Shadow mode.**
DarkoNet converts every clip *in parallel* with bendSolver; the Frame
Lab scores both; only the converter's output is used. **Gate to
Phase 3:** DarkoNet's overallError beats the converter's on the
benchmark **and** on the held-out set, across a stated run of
consecutive evaluations (no cherry-picked single win), with no
category (dance / locomotion / falls / action / weapons / gestures /
sport) regressing badly — a model that wins on dance and collapses on
falls does not get promoted.

**Phase 3 — Network primary.**
DarkoNet is the converter slot's default; bendSolver remains the
fallback (any clip where DarkoNet's audited result scores worse than
the converter's shadow score falls back, per clip, automatically).
The audit and calibration never retire. Promotion is per-model-version:
every new version re-runs the Phase 2 gate against the *current*
primary, whoever that is.

**No phase skips its gate.** A phase that cannot pass its gate is a
finding to report, not a gate to lower quietly.

---

## 7. Honest limits

- **The network cannot invent information that isn't in the pixels.**
  A limb fully occluded for a second, motion blur that erases a joint,
  a performer who leaves the frame — the correct output for those
  frames is "unknown," and the design's answer stays the audit's:
  flag, repair from context if honestly possible, cut if not.
  DarkoNet's confidence head exists to *say* it doesn't know; a
  corrector that confidently invents is worse than the converter we
  already have.
- **It learns our audit's biases too.** The labels are "what our
  pipeline, after audit + calibration, believes." Where the audit is
  systematically wrong (e.g. a consistent spine-lean bias in the Bend
  Rule's fixed distribution), the network will learn the bias
  faithfully and the compare — which shares the same referee — may
  not catch it. The defense is the one already in the design: the
  benchmark is *source video vs render*, judged in landmark space,
  and held-out clips keep arriving from footage the pipeline didn't
  tune on. But the risk is real and named: **the student can inherit
  the teacher's blind spots.**
- **"Most accurate" stays a measured claim, per clip, forever.** It
  is the compare score on the entry, the benchmark delta on the model
  card — numbers, in shoulder-width units, from our own referee,
  never converted into millimeter claims against anyone (amendment
  f.6's honesty anchor stands). The day DarkoNet's numbers stop
  beating the converter's, the converter is primary again. The crown
  is rented monthly, paid in measurements.
- **Data is the long pole.** Everything above is buildable today
  except the 50,000 audited frames — those arrive at the speed of
  Seed runs and Lotty's sessions. Phase 0 is therefore not a waiting
  room; it is the work.

---

## 8. File map

| Thing | Path |
|---|---|
| This spec (working copy) | `~/workspace/darko-animation-engine/dance-brain/DARKONET-SPEC-2026-12-19.md` |
| This spec (repo copy) | Kumsenye repo, `engine/DARKONET-SPEC-2026-12-19.md` |
| Data factory | `~/workspace/darko-animation-engine/dance-brain/data-factory/make_pairs.py` |
| First batch + manifest | `~/workspace/darko-animation-engine/dance-brain/data-factory/out/` |
| Founding pair | `~/workspace/darko-animation-engine/dance-brain/library/aerobics86-source-track.json` + `aerobics86-dance-rig.json` |
| Frame Lab amendment | `~/workspace/proactivity/kumsenye-frame-lab-AMENDMENT-2026-12-19.txt` |
| Verify harness | `~/workspace/darko-animation-engine/dance-brain/frame-lab-verify/` |
| App interfaces it plugs into | `src/lib/danceCompare.ts`, `src/lib/bendSolver.ts`, `src/lib/poseTracker.ts`, `src/types/danceBrain.ts`, `src/types/kumsenye.ts` (in the Kumsenye repo) |
