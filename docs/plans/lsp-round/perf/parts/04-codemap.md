## 4. Hot paths: what the code does, where, and where it is safe to cut in

### 4.1 Terrain geometry (game.js:676-934)

- `N = 32` (game.js:676). One chunk = 33x33 grid + 4 skirt strips. `terrIndex` (game.js:678-683) is shared by every chunk: 2048 surface triangles + 512 skirt triangles = **2560 triangles, 7680 indices**. Skirts are drawn in both windings (`idx.push(a, c, b, b, c, d, a, b, c, b, d, c)`, game.js:681) because the material is front-sided: half of them (256 per chunk, 10% of all terrain triangles) can never be seen. Surface indices come first (0..6143), skirts last.
- `class Node` (game.js:810-871): `constructor(body, f, l, u, v, s)`; fields `b, f, l, u, v, s, c` (centre, body-fixed), `size = R * s * 1.15`, `kids`, `mesh`, `ax`.
- `Node.build()` (game.js:813-866), all synchronous on the main thread:
  - heights on a 35x35 grid (`M = NV + 2`), or 49x49 with an 8-cell margin `HE` on airless worlds (for the horizon maps);
  - per vertex: position (chunk-local), normal (central differences), colour (`colorAt` x baked AO), `bd` (unit body direction), `hs` (height, slope), `tuv` (texture coords, /8 m, snapped to 512 m), `mw` (4 material weights from `_wt`), `tax` (projection axis); airless worlds add `hz0`, `hz1` (horizon elevation in 8 directions) and `hzU`;
  - `hmin` is tracked (game.js:822) but nothing else about the chunk's height range is kept;
  - mesh: `m.castShadow = this.l >= b.maxL - 3` (game.js:859): the four finest levels cast, whatever their shape;
  - sea: if `b.water && hmin < 4` (game.js:860) a 17x17 water mesh (512 triangles, own `heightAt` per vertex for the depth attribute `wd`) is added as a child of the chunk mesh. So hiding a chunk mesh hides its water.
  - cost measured here: Home 2.6-3.7 ms per chunk (max 10.9), airless worlds 8.5-12 ms (max 26.6). See 3.7.
- `free()` (game.js:868-870) disposes the geometry at once. No cache: a chunk that leaves and comes back is rebuilt from nothing.
- `updateTree(n, cp, want)` (game.js:908-922): split when `n.l < maxL && dist < n.size * 1.7` (pure distance, no hysteresis, no shape or screen test); horizon cull (game.js:911-912, 9 km mountain allowance); a parent stays visible until all four children exist; when a node stops splitting its children are freed on the same frame (game.js:919).
- `updateTerrain(budget)` (game.js:925-931): walks all 6 bodies x 6 roots every frame (0.01-0.06 ms: not worth freezing), sorts the wanted list, builds **at least one** chunk and then more until `budget` ms have passed (`HI() ? 4 : 3`, game.js:1293). One Moon chunk is already 2-6x the budget.
- Visibility is `mesh.visible`; three.js then frustum-culls per chunk with the geometry's bounding sphere. There is no occlusion test of any kind.
- `boot()` (game.js:1342-1357) prebuilds the terrain round the space centre synchronously (up to 6 s) before the menu shows.
- Safe extension points: `Node.build` is the only place a chunk mesh is made, `updateTree` the only place visibility and splitting are decided. Anything stored on the node (`n.hmax`, `n.deep`, `n.flat`) is free to add. Do not change vertex attribute names or the surface part of `terrIndex` without checking `moonRocks`, `groundR`, the harness and the perf scripts (they read `geometry.attributes.hs`).

### 4.2 Terrain and water shaders (game.js:684-804)

- `terrMat` = `MeshStandardMaterial({vertexColors, roughness .93})` (game.js:684) for Home; `moonMat` + one clone per satellite (game.js:751, 782) share the program key `'moon'` and define `IS_MOON`. All use `TERR_OBC` (game.js:752-781) as `onBeforeCompile`.
- What one Home terrain pixel does, in shader order:
  1. `cshadow()` (cloud shadow, game.js:734-739; skipped when `cOn` is 0 = Low, or on the night side): `clWeather` = 1 tap of the 2048x1024 weather map (+4 when far) + 1 tap of the 64³ noise; 2 x `clDens(..., cheap)` = 1 3D tap each (+2 each when far).
  2. `sunTrans()` (game.js:723-732): 6-step march through the air towards the sun, 2 `exp` + ozone per step. **Its only input is `mu = dot(normalize(vBd), sunB)`** (the start point is always `b * (pR + 5)`): a function of one number, recomputed per pixel. Runs on every level.
  3. Near textures (game.js:762-763), within 1400 m (`tFd`): `tdet()` (game.js:760) = 2 taps (8 m and 64 m tiles) x 4 materials = **8 colour taps**, all four materials sampled whatever their weight `tW`. Textures are 1024², `anisotropy = 8` (game.js:235).
  4. `tDetail()` (game.js:689-711) when `tOct > .5` (Medium 2, High 3 octaves of `vn`, 8 hashes each) + `fwidth`; `tBump` after the normal.
  5. Far-field noise (game.js:766): 2 x `vn` per pixel, every level, every distance.
  6. Normal maps (game.js:771-772) when `hiQ` (Medium/High) within 1400 m: **4 more taps**, again all four materials.
  7. City lights (game.js:777-780): only on the night side from 7 km up.
  8. three's standard lighting: 4 analytic lights (2.3), hemisphere, IBL, 16-tap shadow.
  9. `gl_FragDepth` write (log depth).
- `hiQ`, `tOct`, `cOn` are **uniforms**, so one program serves all levels and Low still carries (and branches around) the code.
- `waterMat` (game.js:793-804): standard material, transparent (opacity .97), 3 taps of `waveTex` (256², anisotropy 8) + `cloudShadow` + `sunTrans`. Drawn after all opaque geometry, over the sea floor chunk that was already fully shaded under it.
- Moons: `moonShadow` (game.js:742-749) adds a per-pixel horizon test (`asin`, `atan`) from the 8-direction vertex data.
- Gotcha: `cloudShadow()` copies `THREE.ShaderChunk.lights_fragment_begin` at compile time (game.js:740), so patches to that chunk must be made before the first compile (the two existing patches sit at game.js:7-19).
- Gotcha: never add `//` comments inside these one-line template strings (notes, "Bug fixed" under 25 Nov).

### 4.3 Shadows

- Setup game.js:240-243; sizes game.js:614; update cadence game.js:619; texel snapping game.js:1238-1242.
- `RND.shadowMap.type = PCFSoftShadowMap` (game.js:228): 16 depth-compare taps per lookup, each unpacking an RGBA8 depth.
- Cascade pick is patched into the light loop (game.js:10-19): light 0 samples the near map always and the far map only inside the fade band.
- Casters: every `castShadow` mesh inside the light's box. The box is 520 m wide but 1200 m deep along the sun, so at a low sun it sweeps a long strip of ground (that is why ~214 terrain chunks land in the 1024² map at the site).
- The shadow pass runs whether or not the sun is up, in orbit (for the rocket only), and for flat ground that cannot shadow anything.

### 4.4 Atmosphere, clouds, sky reflections

- `GLSL_ATMO` (game.js:254-272): `rs` (ray-sphere), `scatter(o, d, t0, t1, sunDir, steps, out trans)`. Used by `atmoM` (game.js:367), `envMat` (game.js:330, 10 steps), `cloudM` and the Low cloud shell (their own 8-step sun marches, game.js:486 and :893).
- `atmoM` has no cheap path for short view rays: a wall 3 m away still runs `steps` x 4 marches over those 3 m (game.js:388). It also runs in full on airless worlds and in deep space, where only the rays that hit Home's air shell do real work.
- `cloudM` (game.js:469-506): ray range from sphere tests; exits at once when the ray misses the layer (game.js:479) or the ground is nearer (game.js:481). `c.bInv` allocates a Matrix4 per frame (game.js:628).
- `updateEnv` (game.js:341-347): `pmrem.fromScene(envScene, 0, .1, 100)` allocates a new cube-UV target every 3 s and disposes the old one; assigning `scene.environment` makes three re-check the program of every lit material on the next frame.
- The Low cloud shell `makeClouds` (game.js:880-906): two draws of a 256x128 sphere (depth-only where thick, then colour), `frustumCulled = false`, shader `cov()` = 9 noise lookups, called once in the depth draw and twice in the colour draw, + an 8-step loop.

### 4.5 Space centre, forest, props

- `buildSite` (game.js:937-1164), wrapped in world.js:391-395: `bakeStatic` (world.js:368-378) merges static meshes per material; groups `WLD.gIn` (hangar inside), `WLD.gOut` (grounds), `WLD.gTown`, `WLD.gFl` (flora).
- `flora()` (world.js:331-363): 3200 pines (~88 triangles each), 1800 broadleaf (~124), 2200 bushes (80), 700 rocks (36), 16000 grass tufts (7), out to 5.2 km, at every graphics level, one geometry each (no far version). 818k triangles in total.
- `tileSplit` (world.js:382-387) cuts each instanced mesh into tiles with `userData {cx, cz, range}`; `worldCull` (world.js:396-398, 4x a second) hides tiles beyond `range`, the hangar inside beyond 450 m, and grounds/town from 25 km up. The base site (`site.g` direct children: pads, buildings) is never hidden, only frustum-culled.
- Props (models.js): `mdlGet` (models.js:17-22) loads a GLB once and sets `castShadow = receiveShadow = true` on every mesh; `propPlace` (models.js:26-39) clones the template per placement, nothing is merged or instanced. 120 placements = 720 meshes = 720 draw calls when in view (6 floodlights alone are 450 meshes), and all 720 cast shadows.
- The rocket: `buildStage` / `stageMeshes` / `partMeshes` (flight.js:257-317): ~150 meshes, ~130 of them shadow casters, drawn once in the main pass and once per shadow cascade. `bakeByMat` (world.js:20) already merges the hangar's display rocket per material; the flying rocket is not merged.

### 4.6 Things that run on timers inside `FLIGHT.visuals`

- `moonBake(1.5)` (flight.js:1028-1041): the budget is tested once per **row** of 1024 `heightAt + colorAt` calls, so one call always costs a whole row (4-5 ms here) for the first ~512 frames after boot, in the menu and while paused too.
- `mapBuild(1)` (world.js:422-434): one 512-pixel row every 3rd frame, ~2.3 ms.
- `updateScreens` (flight.js:960-964): every 0.35 s, when you sit in the cabin or stand within 120 m of mission control (true at the spawn point), all 8 screens are redrawn in the same frame and their canvases (512x256, the map 1024x512) re-uploaded. Not tied to whether any screen is on screen.
- `predict` (mission.js:14): every 0.6 s in flight, every frame in the map at high warp.
- `flightSave` (extras.js:8): every 4 s, `JSON.stringify` + `localStorage.setItem` (synchronous).

### 4.7 Not hot (measured, leave alone)

Game logic in flight is 0.5-0.6 ms per frame in total (physics, particles 0.3 ms, HUD, missions, net). `updateTree` 0.01-0.06 ms. The map view is 16 ms of GPU proxy per frame against 450-1800 for the world. The builder has its own small renderer and stops the world render. DOM writes and allocations: see 3.8.
