# KUMSENYE SHELL BLUEPRINT — the 1992–2001 Era Pack
## For Google AI Studio: generate new body shells for the Darko Animation Engine

You are building body shells for a lowrider hero car rig. A shell is NOT a
mesh file and NOT an image. A shell is four station curves that an existing
loft builder sweeps into a sculpted body. Your entire job: output new numbers
for the four curves, per shell, in the exact format below. Nothing else in
the car changes — wheels, rig, paint, physics all stay.

---

## 1. THE CONTRACT (frozen — never violate)

- Car local axes: **z = length** (nose at z = −2.58, tail at z = +2.56),
  **x = width** (half-widths, car is mirrored), **y = height** (ground = 0).
- Total length 5.14 m, max half-width ≤ 1.05, roof crown ≤ 1.30.
- Wheel contract (must stay clear of the arches): front axle z = −1.52,
  rear axle z = +1.46, tire radius 0.355, half-track 0.91.
- Every curve is a list of `[z, value]` stations, z strictly increasing,
  first station z = −2.58, last station z = +2.56. 8–12 stations per curve.
- The builder interpolates smoothly between stations and closes the nose
  and tail automatically. Do not add end caps.
- **Winding law (learned the hard way):** shell triangles wind outward —
  indices `(a, b, c) / (b, d, c)`. If you touch any geometry code, normals
  must face OUT. A shell whose normals point inward renders see-through.
- **Flat ride law:** shells are static geometry. No bounce, no suspension
  motion in the shell — the rig rides with heave/pitch/roll = 0.
- Output format per shell: a TypeScript function
  `buildShell_<NAME>(): ShellCurves` returning
  `{ halfWidthPts, beltYpts, centerTopYPts, roofHalfWidthPts }`,
  each an array of `[number, number]` pairs, numbers to 3 decimals,
  with a one-line comment per station naming the body feature it shapes
  (e.g. `// front haunch flare`). No other code. No imports.

## 2. THE FOUR CURVES

| Curve | Meaning | Range |
|---|---|---|
| `halfWidthPts` | body half-width at the belt, nose→tail | 0.70–1.05 |
| `beltYpts` | height of the shoulder/beltline crease | 0.55–0.90 |
| `centerTopYPts` | centerline height: hood → cowl → roof → deck → tail | 0.55–1.30 |
| `roofHalfWidthPts` | half-width up at the roof/greenhouse line | 0.45–0.78 |

## 3. THE REFERENCE SHELL (the existing hero car — match its voice)

```ts
halfWidthPts: [
  [-2.58, 0.72], [-2.42, 0.90], [-2.05, 0.99], [-1.52, 1.035], // front haunch flare
  [-0.95, 0.985], [0.0, 0.975],                                 // Coke-bottle waist
  [0.92, 1.015], [1.46, 1.045],                                 // rear quarter flare
  [2.12, 0.995], [2.44, 0.92], [2.56, 0.76],
]
beltYpts: [
  [-2.58, 0.56], [-2.42, 0.72], [-1.85, 0.81], [-1.52, 0.835],  // front fender crest
  [-0.86, 0.81], [0.0, 0.805], [0.86, 0.855],                   // rear hip kick-up
  [1.46, 0.875], [2.18, 0.84], [2.48, 0.80], [2.56, 0.68],
]
centerTopYPts: [
  [-2.58, 0.55], [-2.42, 0.71], [-1.65, 0.835],                 // hood power-dome crown
  [-0.86, 0.855],                                               // cowl
  [-0.42, 1.08],                                                // windshield rake
  [0.05, 1.245], [0.52, 1.24],                                  // roof crown
  [1.06, 1.05],                                                 // swept fastback C-pillar
  [1.48, 0.875],                                                // trunk deck
  [2.28, 0.835], [2.56, 0.68],
]
roofHalfWidthPts: [
  [-2.58, 0.45], [-0.86, 0.72], [-0.38, 0.68], [0.05, 0.64],
  [0.55, 0.635], [1.06, 0.685], [1.48, 0.75], [2.56, 0.62],
]
```

## 4. THE SIX SHELLS TO BUILD (1992–2001 era pack)

Design each from its silhouette language. Keep the wheelbase, footprint and
arch clearance identical across all six — ONLY the curves change.

1. **SHELL_1992_SOFT** — early-90s organic: rounded everything, no sharp
   haunches (half-width swells gently, max ~1.00), low beltline (~0.78),
   soft roof crown 1.20, wide friendly greenhouse.
2. **SHELL_1994_BOX** — mid-90s angular: flatter beltline held high (~0.85),
   squared haunches (width jumps in steps, not swells), roof crown 1.22
   with a near-vertical C-pillar (centerTop stays high until z ≈ 1.2,
   then drops fast), narrower roof (0.60).
3. **SHELL_1996_GT** — grand tourer: longest-feeling hood (centerTop stays
   low until the cowl at −0.7), biggest rear flare (half-width 1.05 at
   z = 1.46), roof crown 1.21, elegant fastback fall.
4. **SHELL_1998_HATCH** — rally hatch: cabin pushed forward (roof crown
   peaks early, z ≈ −0.1), roof stays high to z ≈ 1.7 then drops almost
   vertically to the tail (centerTop at 2.56 ≈ 0.95), chunky arches
   (half-width 1.03 at both axles), beltline 0.84.
5. **SHELL_2000_TEARDROP** — Y2K minimal: smoothest curves of the set
   (fewest stations, no flare spikes — half-width is one continuous swell,
   max 0.99), flush glass (roof half-width close to body: 0.70 at crown),
   roof crown 1.19, tail tapers narrow (0.70).
6. **SHELL_2001_WEDGE** — the flagship tuner wedge: nose drops LOW
   (centerTop at −2.58 = 0.48, beltline starts 0.52), one straight rising
   wedge line to a high sharp tail (centerTop at 2.56 = 0.92 — the tail is
   HIGHER than the reference), roof crown low and flat (1.16, held flat
   from z = −0.2 to 0.8), wide haunches (1.05), roof narrow (0.60).
   This shell carries a big rear wing — the tail must stay flat and wide
   enough at z 2.2–2.56 to mount it.

## 4B. THE ARCHETYPE LAYER — the full 48

The six era shells above are the BASE silhouettes. Each era then gets all
eight ARCHETYPES as curve modifiers on top of its base. An archetype never
changes the footprint, wheelbase, or arch clearance — it moves roof height
and position, glass width, tail treatment, and stance read only. Output
naming: `buildShell_<ERA>_<ARCHETYPE>()` — 6 eras × 8 archetypes = **48
functions**, each a full standalone curve table (apply the modifiers to the
era base and write out the final numbers; do not output deltas).

| Archetype | Curve moves (applied to the era base) |
|---|---|
| FAMILY | roof crown +0.05, crown peak moved to z ≈ +0.3, roof half-width +0.06 (max glass), tail stays high to z 2.2 then drops (wagon read), beltline −0.02 |
| BOYFRIEND | haunches +0.02 both axles, roof crown −0.02 (sleeker), beltline +0.01, tail deck long and flat |
| GIRLFRIEND | overall softer: flare spikes removed (smooth the half-width curve), roof crown −0.04, roof half-width +0.04, nose shorter-feeling (centerTop rises earlier), tail rounds down early |
| BACHELOR | roof crown −0.07 (lowest of the set), roof half-width −0.05, rear flare +0.03, tail cut short and high (centerTop at 2.56 ≥ 0.80), beltline +0.02 |
| CRIMINAL | roof crown −0.03 but roof half-width −0.08 (small dark glass), beltline +0.04 (heavy shoulder), half-width +0.02 everywhere (mass), tail flat and blunt |
| COLLEGE | roof crown +0.02, half-width −0.02 (narrower, humbler), beltline −0.03, one subtle asymmetry is FORBIDDEN — shells stay symmetric; the beater read comes from parts/paint, not curves |
| WORKER | the pickup exception: centerTop runs hood → cab front at z ≈ −0.6, crown 1.30 flat to z ≈ +0.1, then drops VERTICALLY to bed height 0.88 and runs flat to the tail; roof half-width 0.66; beltline 0.86 |
| STUDENT_DRIVER | smallest-feeling: roof crown +0.03 (tall, earnest), crown peak at z ≈ −0.2, roof half-width +0.03, half-width −0.03, tail short and round. **NO roof sign. Ever.** The student-driver read is a small bumper sticker — a parts-layer decal, not shell geometry |

Era × archetype sanity: WORKER in every era is a pickup of that era's
language (1994_BOX_WORKER is the boxy one, 2001_WEDGE_WORKER is the sport
truck). GIRLFRIEND in 1994 is the cute angular one; in 2000 she is the
teardrop. Keep each era's voice from §4 audible through the archetype moves.

## 5. PROOF (required before any shell counts as done)

For each shell: one still from front three-quarter and one from rear
three-quarter at garage lighting, body in satin crimson. Check, in this
order: (1) NOT see-through from behind or the side — normals out;
(2) wheels sit inside the arches, no clipping at either axle;
(3) silhouette reads as its era at a glance. Report the four curve tables
with the stills. A shell with no stills is not done.

## 6. WHAT NOT TO DO

- Do not change the loft builder, the rig, the wheel positions, or the
  paint system. Curves only.
- Do not output GLB/OBJ/FBX or images as the deliverable — the deliverable
  is the curve tables in the format of §3.
- Do not add bounce, hydraulics, or suspension motion.
- Do not invent new station axes or units. Metres, z nose→tail, always.
