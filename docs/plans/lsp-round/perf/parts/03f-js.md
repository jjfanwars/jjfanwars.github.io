### 3.7 JS on the main thread (real times on this CPU; `p2-jsprofile.js`, `p7a-terrain.js`, `p10-misc.js`)

Per frame, Medium, no props, CDP sampling profiler over whole frames:

| Scene | JS per frame | of which three.js `render` | of which game logic | Notes |
|---|---|---|---|---|
| main menu | 21.6 ms | 12.2 | - | includes `moonBake` 4.9, `mapBuild` 2.3, `updateScreens` 3.0 (averaged over 5 frames) |
| on foot, spawn view (first seconds of play) | 17.9 ms | 7.5 (1091 draws) | 0.6 | + `moonBake` 4.5, `mapBuild` 2.3, `updateScreens` 2.0 |
| paused | 16.8 ms | 7.6 | 0 | the bakes and the full render go on |
| inside the hangar | 17.7 ms | ~7.5 | 0.6 | |
| flight, 2 km | 8.5 ms | 8.2 (647 draws) | 0.63 | |
| 80 km orbit | 6.5 ms | 5.4 (371 draws) | 0.46 | `pass()` x15 = 1.2 |
| walking on the Moon | 3.9 ms | 2.5 (168 draws) | 0.3 | |
| map view | 1.4 ms | 0 | 0.4 | world render skipped |
| builder | 3.0 ms | 2.2 (its own renderer) | 0.4 | world render skipped |
| with props, spawn view | 18-32 ms just to issue the frame (`p6-props.js`) | ~17 (2538 draws) | | before 6.1 |

- Logic is 0.5-0.6 ms a frame in flight (particles 0.3, `domBody` 0.14, HUD 0.1, `updateTree` 0.05). Nothing to gain there.
- three.js costs about 7 microseconds per draw call here (matrix update, frustum test, program and uniform set-up, the GL call). Draw calls are the CPU cost of a frame: 2538 with props at the space centre.
- "(program)" (browser-side GL command work, not JS) adds 5-12 ms per frame in these runs; it scales with draw calls and uploads.

Chunk builds (`updateTerrain`, 60 fps logic-only frames, x1 unless noted):

| Stretch | builds | ms per chunk (max) | frames over 4 ms | frames over 8 ms | frees |
|---|---|---|---|---|---|
| standing at the site, 5 s | 0 | - | 0% | 0% | 0 |
| running on foot, 20 s | 40 | 3.4 (4.4) | 1.8% | 0.1% | 48 |
| launch, first 20 s (0 -> 750 m) | 218 | 3.6 (10.9) | 10.1% | 1.2% | 562 |
| ascent 20-60 s | 0 | - | 0% | 0% | 344 |
| ascent 60 s to orbit (each 20 s) | 16-40 | 2.6-3.7 (10.5) | 0.6-1.8% | 0-0.4% | 8-96 |
| 80 km orbit, 20 s | 16 | 2.5 (3.9) | 0.7% | 0% | 160 |
| 80 km orbit, x10 warp, 20 s of frames | 200 | 2.7 (9.8) | 8.4% | 0.3% | 208 |
| Moon orbit 30 km, first 20 s after arriving | 330 | 9.3 (23.3) | 27% | 27% | 324 |
| Moon descent from 9 km, first 20 s | 220 | 8.5 (10.1) | 18% | 18% | 20 |
| Moon walk after a jump, first 10 s | 408 | 8.7 (18.6) | 68% | 62% | 184 |

Cold build profile (per chunk): Home 3.1 ms = `heightAt` 2.1 (`noise3` 1.6 self, `hsh` 0.73, `fbm` 0.28) + `colorAt` 0.61 + the rest of `build` 0.22. Moon 9.0 ms = `heightAt` 5.4 (`microCraters` 2.3 self, noise 3.0) + `colorAt` 2.0 (`mareAt` 1.3) + `build` itself 1.4 (horizon scan).

One-off and periodic costs:

| Event | Cost here | Where |
|---|---|---|
| boot to menu | 6.0 s; `updateTerrain` prebuild 4.3 s (72%), `buildSite` 0.5 s, cloud noise texture 0.3 s, sign canvases 0.12 s, shader compile 0.09 s | game.js:1342-1357 |
| assets before the menu | 38 requests, 4.9 MB: three 0.67 MB, the other scripts 0.82 MB, 20 ground/building textures 3.4 MB. Props (`?noprops` off): +41 GLB, 10 MB, fetched lazily by range | index.html, models.js |
| star map bake | 6 frames, one 2048² cube face each, heavy noise shader (17 s in software; a few slow frames on a GPU, in the menu) | game.js:281-329 |
| weather map | one 2048x1024 pass on the first frame | game.js:625 |
| `moonBake` | 512 rows x 4.2-4.9 ms, one per frame from boot | flight.js:1028 |
| `mapBuild` | 256 rows x 2.3 ms, one per 3rd frame of play | world.js:422, 434 |
| live screens | +4.6 ms JS + 6 canvas uploads every 0.35 s near mission control or in the cabin; `DRAW.map` alone 3.9 ms | flight.js:960 |
| sky reflections | every 3 s: +32 draws, a new render target, +9-17% proxy on that frame | game.js:341 |
| programs compiled on first use | 106 at the first frame of play (7.5 s here), then: mission control +6 (first frame +1.0 s here), boarding the cabin +6, chase view +2, engine lit +1, parachute +2, explosion +2, Moon orbit +1 (+0.5 s), Moon walk +2, Rust orbit +1, station inside +1 (+0.3 s) | `warmShaders` mission.js:339 covers plumes, chute, plasma, far Moon, map only |
| governor step | `setupPost()`: ~20 render targets and both shadow maps rebuilt | game.js:596 |

