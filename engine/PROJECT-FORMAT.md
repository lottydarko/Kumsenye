# KUMSENYE PROJECT FORMAT — `kumsenye.project.json`

One file describes one production. Every room of the engine reads and
writes this shape; a project made today opens forever. A project never
embeds assets — it **references the library by id**, so the same asset is
never copied twice and the scale sheet is enforced at load.

```json
{
  "app": "kumsenye-project",
  "version": 1,
  "title": "Untitled",
  "fps": 24,
  "world":   { "city": "cities/starter-city.json" },
  "cast":    [ { "face": "faces/<face>.json", "body": "library:people/<id>" } ],
  "vehicles":[ { "design": "vehicles/<design>.json", "shell": "SHELL_2001_WEDGE_BACHELOR" } ],
  "rigs":    { "drive": "rigs/<drive>.json", "face": "rigs/<face>.json", "mocap": "rigs/<mocap>.json" },
  "scenes":  [ { "id": "scene-01", "html": "scenes/<scene>.html", "frames": 720, "camera": "chase" } ],
  "renders": [ { "scene": "scene-01", "out": "out/scene-01/scene-01.mp4", "status": "unproven" } ]
}
```

## Laws

1. **References, not copies.** Library items are named `library:<lane>/<id>`
   (e.g. `library:polyhaven/covered_car`). Project-local files use plain
   relative paths inside the project folder.
2. **Scale at the door.** Every referenced asset is checked against
   ASSET-SCALE.md when the project loads; anything off-scale is flagged,
   never silently resized.
3. **Render status is earned.** A render's `status` is `unproven` until the
   checker has seen proof stills or a play pass; only then `proven`.
4. **Version only grows.** New fields are added; old ones are never renamed
   or removed. Version 1 files must load in every future version.
