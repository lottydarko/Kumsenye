# Kumsenye MOVES 01R + 02R — Rotation-Space Flip Repair Index

Re-issues of MOVES 01 + 02 after the Amendment 33 in-app audit found **86 unrepaired single-frame flips in the SpeechFu1950 gestures @286s clip alone**. MOVES 01/02 predated the leg-repair gate and had never audited arms at all. These files repair that — in rotation space, not Euler space.

## Method

- **Audit space:** quaternions. Each frame's Euler XYZ (degrees, intrinsic XYZ — the app's render convention) is converted to a quaternion first, so Euler winding artifacts (a component spinning ±360° while the physical rotation barely moves) are invisible to the detector by construction. The in-app audit ignored 6 such artifacts on SpeechFu; this audit never sees them.
- **Single-frame flip test (per carried bone, per interior frame i):** step-in geodesic `a = geo(q[i−1], q[i]) > 35°`, step-out `b = geo(q[i], q[i+1]) > 35°`, and return `geo(q[i−1], q[i+1]) < 0.65 × min(a, b)` — the frame spikes away and comes back; the through-path is shorter than either leg.
- **Calibration:** run against the imported SpeechFu1950__gestures__286s clip, this detector reproduces the Amendment 33 in-app audit **exactly — 86 flips, identical per-bone counts** (thigh_l 21, lowerarm_l 20, thigh_r 19, lowerarm_r 12, calf_r 6, calf_l 5, upperarm_l 3, spine_01 0, upperarm_r 0).
- **Repair:** single-pass quaternion SLERP midpoint — `q[i] := slerp(q[i−1], q[i+1], 0.5)` from the original neighbours, converted back to Euler XYZ. Pelvis (`__pelvisT`) audited in position space (spike-and-return, 0.15 m step threshold, same 0.65 ratio); its flips are repaired with the plain midpoint of the neighbouring positions.
- **Scope:** all 9 carried bones + pelvis, every move. Nothing else was touched — no smoothing was added (01/02 predate the leg-smoothing gate; the task was flip repair only), the 15 non-carried bones are byte-identical, frame counts/timing/categories/measured blocks unchanged. Move ids gained the `_R` suffix; each move carries a `repair` block `{flipsFound, flipsRepaired, burstsLeft, method: 'rotation-space slerp'}`.
- **Bursts:** a maximal run of **≥3 consecutive flagged frames** in one bone is a multi-frame burst, not a set of single-frame flips. Every such run was verified to stay anomalous after the pointwise pass (its middle frames' repair neighbours are themselves deviated), so bursts are **counted and named, not window-repaired**. Runs of exactly 2 flagged frames repaired cleanly in every case (0 leftovers) and count as repaired flips. One trailing-edge frame (SpeechFu286 thigh_l f153) only shows the flip signature after its burst run's last frame was repaired; it is listed as part of that burst window (149–153).

## Headline totals

- **Flips found: 368** across all 18 moves (MOVES 01R: 332, MOVES 02R: 36) — **all 368 repaired** with the SLERP midpoint pass.
- Per bone: thigh_l 56 · thigh_r 54 · calf_l 27 · calf_r 33 · upperarm_l 29 · upperarm_r 22 · lowerarm_l 94 · lowerarm_r 49 · spine_01 0 · pelvis 4.
- **Multi-frame bursts left: 27 events** covering 94 flagged frames; 41 frames still show the flip signature after the pointwise pass, every one of them inside a named burst window below. Zero flips remain anywhere else; zero new flips were introduced (one burst trailing edge excepted, listed above).

## Per-move audit table (before → after)

| Move (repaired id) | Frames | Flips by bone | Pelvis | Found | Repaired | Bursts left | Still anomalous |
|---|---|---|---|---|---|---|---|
| abcs_of_walking_wisely__walking__419s_R | 96 | lowerarm_l 8, lowerarm_r 5, thigh_r 4, upperarm_l 3, upperarm_r 3, calf_r 2, thigh_l 1 | 0 | 26 | 26 | 2 | 2 |
| HealthYo1953__walking__590s_R | 120 | lowerarm_l 9, lowerarm_r 5, thigh_r 4, thigh_l 3, upperarm_r 2 | 0 | 23 | 23 | 0 | 0 |
| HealthYo1953__walking__218s_R | 120 | lowerarm_l 5, lowerarm_r 2 | 0 | 7 | 7 | 0 | 0 |
| SpeechFu1950__gestures__286s_R | 180 | thigh_l 21, lowerarm_l 20, thigh_r 19, lowerarm_r 12, calf_r 6, calf_l 5, upperarm_l 3 | 0 | 86 | 86 | 8 | 10 |
| SpeechFu1950__gestures__260s_R | 240 | thigh_l 11, calf_r 6, calf_l 3, thigh_r 3 | 0 | 23 | 23 | 0 | 0 |
| Designfo1956__gestures__85s_R | 120 | calf_l 8, calf_r 7, lowerarm_l 7, lowerarm_r 7, upperarm_l 7, thigh_l 6, thigh_r 6, upperarm_r 2 | 0 | 50 | 50 | 2 | 6 |
| Exercise1949__exercise__428s_R | 144 | upperarm_l 10, upperarm_r 7, lowerarm_l 4, calf_r 2, lowerarm_r 2, thigh_r 2 | 0 | 27 | 27 | 2 | 4 |
| Exercise1949__exercise__15s_R | 120 | thigh_r 3, calf_l 2, calf_r 2, thigh_l 1 | 0 | 8 | 8 | 1 | 1 |
| SpeechPl1949__gestures__372s_R | 180 | lowerarm_l 11, calf_l 2, thigh_l 2, calf_r 1, thigh_r 1 | 0 | 17 | 17 | 1 | 1 |
| OfficeCo1952__gestures__590s_R | 120 | lowerarm_l 18, thigh_r 9, calf_r 7, thigh_l 7, calf_l 6, lowerarm_r 6, upperarm_r 2 | 1 | 56 | 56 | 7 | 13 |
| Shopping1957__gestures__581s_R | 144 | lowerarm_l 5, lowerarm_r 2, thigh_r 1, upperarm_l 1 | 0 | 9 | 9 | 0 | 0 |
| YouandYo1948__everyday__58s_R | 180 | — | 0 | 0 | 0 | 0 | 0 |
| ForHealt1941__walking__489s_R | 120 | lowerarm_r 3, upperarm_r 2, thigh_r 1, upperarm_l 1 | 0 | 7 | 7 | 0 | 0 |
| ForHealt1941__everyday__282s_R | 120 | lowerarm_l 5, lowerarm_r 4, thigh_l 4, upperarm_l 4, upperarm_r 3 | 2 | 22 | 22 | 4 | 4 |
| basic_typing_1__gestures__562s_R | 120 | — | 0 | 0 | 0 | 0 | 0 |
| ForHealt1941__everyday__364s_R | 96 | calf_l 1, lowerarm_l 1, lowerarm_r 1, thigh_r 1, upperarm_r 1 | 0 | 5 | 5 | 0 | 0 |
| LetsGoBo1955__sport__830s_R | 120 | — | 0 | 0 | 0 | 0 | 0 |
| LetsGoBo1955__sport__620s_R | 96 | lowerarm_l 1 | 1 | 2 | 2 | 0 | 0 |

## Burst list — multi-frame windows left unrepaired (pointwise pass only)

- **abcs_of_walking_wisely__walking__419s_R** — lowerarm_l f47–49; thigh_r f47–49
- **SpeechFu1950__gestures__286s_R** — calf_l f53–55; calf_r f53–55; lowerarm_l f46–48; lowerarm_r f70–72; thigh_l f30–32; thigh_l f53–55; thigh_l f149–153 (extended: trailing edge f153); thigh_r f107–109
- **Designfo1956__gestures__85s_R** — lowerarm_l f40–44; upperarm_l f40–44
- **Exercise1949__exercise__428s_R** — upperarm_l f66–69; upperarm_r f66–69
- **Exercise1949__exercise__15s_R** — thigh_r f34–36
- **SpeechPl1949__gestures__372s_R** — lowerarm_l f77–79
- **OfficeCo1952__gestures__590s_R** — calf_l f100–103; calf_r f100–103; lowerarm_l f24–26; lowerarm_l f100–103; lowerarm_r f100–103; thigh_l f100–103; thigh_r f100–103
- **ForHealt1941__everyday__282s_R** — lowerarm_l f59–61; lowerarm_r f59–61; upperarm_l f59–61; upperarm_r f59–61

Coincidences worth naming: OfficeCo1952 @590s frames 100–103 burst simultaneously in 6 bones (calf_l/r, lowerarm_l/r, thigh_l/r) — one tracking-loss moment, not six faults. The same pattern (one moment, several bones) holds at SpeechFu286 f53–55, ForHealt1941 @282s f59–61, Designfo1956 @85s f40–44, and Exercise1949 @428s f66–69.

## Validation (independent pass on the shipped files)

- Both files parse; move counts (12 + 6), frame counts (1,764 + 672), and every frame's 25 keys unchanged; all metadata outside `id` and the added `repair` block identical to the originals.
- Value diff vs the originals is confined **exactly** to flagged (frame, bone) pairs: 0 diffs in the 15 non-carried bones anywhere, 0 diffs at unflagged frames of carried bones or pelvis.
- Re-audit of the repaired files: the only frames still matching the flip signature are the 41 frames inside the burst windows listed above (plus the one noted trailing edge); pelvis re-audit is clean in all 18 moves.

## Honest limits

- Same data limits as 01/02: the converter drives 9 bones + pelvis; the other 15 sit at rest and were not touched or invented. `preservation` remains null.
- Burst windows are named, not fixed: a real fix needs a window-level method (retrieval completion is the standing candidate from the pose-completion bake-off) — the pointwise SLERP pass cannot repair a window whose own neighbours are the damage.
- Flip counts are detector counts: geodesic >35° with the 0.65 return ratio, calibrated to reproduce the in-app audit exactly on SpeechFu286. A different threshold pair would count differently; the method above is the one these numbers stand on.
