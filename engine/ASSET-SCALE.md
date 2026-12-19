# ASSET SCALE — measured from the actual library (mega pack, Dec 17)

Measured Dec 18, 2026 from the GLB files themselves (accessor bounds through
node scales; quantized rail assets dequantized). Not guesses.

## The anchor
- **Every person model: 1.90–1.91 m tall** (all 20 crowd + 4 baddie GLBs agree).
  1 engine unit = 1 metre. People are the ruler for everything else.

## Vehicles
- Hero lowrider (car-lab rig): real-world class 4.6 × 1.9 m, ~1.35 m tall.
- Dirt bike (prop-dirt-bike-meshy): 1.90 long × 1.11 high — true to life.
- Subway car (model-train-subway): native bounds are pre-scale; real class
  19.5 m long × 2.9 m wide × 3.7 m high (matches the 8192×2048 car-side texture
  at real proportions). Blueprint draws it at 19.5 m.
- Rail infra set (power car, metro car, gantry, viaduct, tunnel portal):
  KHR_mesh_quantization — dequantized heights run 34–62 m, i.e. these files are
  stored ~10–17× oversize. RULE: normalize on import by the person anchor —
  never trust their raw units.

## Buildings / city
- Facade texture sets (024a, 009, 017, 013): all 2048×2048 PBR sets.
- City builder: 1 cell = 12 m. Height level = 3 m (one floor). Level 10 = 30 m.
- EMPIRE logo (empire-logo-3d.glb): native 1.84 × 1.42 × 0.13 m — one rigid
  object; on a building it is placed at display scale, never re-proportioned.

## Signs (native px, aspect is the law — never stretch)
- Directed by / Executive Produced credit signs: 2400×780 (3.08:1)
- lottydarko 1196×318 · ARCADE 1197×378 · MALL 1200×560 · ARG 1200×520
- Raindrops in the Night 1075×468 · Hollywood Sunshine blimp 887×242

## Skies
- Skydomes 4096 wide (4K JPG); the .hdr originals are 2K and unsupported by
  the Studio loader — JPG domes only.
