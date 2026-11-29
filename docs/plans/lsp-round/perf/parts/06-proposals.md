## 6. Ranked proposals

Rule for this round (owner: "things that don't affect experience but lower lag"): the picture stays the same or so close that an A/B screenshot is needed to tell. Each item: what the player gets, where the change goes, the saving (exact counts, or proxy % of the main pass / of that pass from section 3), risk to the look, how to check. Sizes: S = under an hour and under ~30 lines, M = half a day, L = more.

Do 6.1 to 6.8 first, in that order. 6.9 to 6.11 next. 6.12 lists what not to do.

### 6.1 No transmission pass (S, no visible change)

- **Player gets:** the spawn view and the launch pads stop costing 3.5x; the stutter that appears and disappears as you turn your head near the pads goes away.
- **Where:** models.js:21, inside the `s.traverse` of `mdlGet`. For any material with `m.transmission > 0`: `m.transmission = 0; m.thickness = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .35); m.depthWrite = false;`. Do it on the template, so clones (`opt.lit`, `opt.tint`) inherit it. Also guard the builder and any future loader: one helper `noTransmission(material)`.
- **Saving:** main pass -72% / -74% at the spawn and pad views with props on (5.1); -584 / -725 draw calls; one 4x MSAA HalfFloat target and its mip chain gone.
- **Risk:** the generator's little window is plain see-through glass instead of refracting. Not visible at its size.
- **Check:** `RND.renderLists.get(scene, 0).transmissive.length === 0` at the spawn view with props; `H.getInfo` calls ~1340 -> ~750 main; `node p12-props.js med`.

### 6.2 Skirts: one-sided and only as deep as the crack they hide (S, no visible change)

- **Player gets:** the biggest single cut on foot, in the hangar and at low altitude, on every graphics level.
- **Where:**
  1. `terrIndex` (game.js:678-683): keep one winding per skirt quad, the one that faces away from the chunk. Today each segment pushes `a, c, b, b, c, d` and `a, b, c, b, d, c`. By hand: edges 0 (`j = 0`) and 3 (`i = N`) keep `a, c, b, b, c, d`; edges 1 (`j = N`) and 2 (`i = 0`) keep `a, b, c, b, d, c`. **Verify it** (a wrong guess shows cracks): temporarily give skirt vertices a red colour, fly over a detail boundary on rough ground (Moon, the western mountains) and look for see-through seams; swap the winding of any edge that fails.
  2. Skirt depth (game.js:851): replace `Math.max(2, this.size * .02)` with a depth from the chunk's own edge heights. Along each of the 4 edges take the largest `|H[k] - (H[k-1] + H[k+1]) / 2|` over the edge vertices (that is the gap against a neighbour one level coarser), call the maximum `e`; `drop = clamp(e * 3 + .25, .25, this.size * .02)`. Flat ground gets 0.25 m instead of 2 m; mountains keep what they need; the old value stays as the cap.
  3. Optional: no skirt at all on chunks that are under deep water (6.4 removes those meshes anyway).
- **Saving:** main pass proxy -38% (spawn), -43% (east), -49% (west), -44% (hangar), -29% (2 km up) with skirts fully off; one-sided + shallow should reach most of it (the remaining outward skirts are ~8x lower on flat ground). Terrain fragments per pixel 1.43 -> about 0.5. -256 triangles per chunk (-10% of terrain triangles).
- **Risk:** cracks if a skirt is too short where the neighbour is 2+ levels apart (the tree is not balanced). The factor 3 and the 0.25 m floor are the margin; test on the Moon (craters) and Ember (cones). If a crack shows, raise the factor before anything else.
- **Check:** `node p13-hidden.js med` (terrain fragments per pixel must fall to within ~10% of "pixels covered"); screenshots at 4 poses (spawn, mountains, Moon walk, 2 km up) pixel-diffed against today, skipping the cloud jitter.

### 6.3 Ground textures: sample only the materials that are there (S-M, no visible change)

- **Player gets:** about a quarter off the on-foot frame on top of 6.2.
- **Where:** `TERR_OBC` (game.js:760-772).
  - Before any branch: `vec2 tDx = dFdx(vTu), tDy = dFdy(vTu);` and make `tdet` take them and use `textureGrad(t, vTu, tDx, tDy)` and `textureGrad(t, vTu * .125, tDx * .125, tDy * .125)` (explicit gradients keep mip selection right inside a branch).
  - Colour: `vec3 dt = vec3(0.); if (tW.x > .01) dt += tdet(tC0, aC0) * tW.x;` and the same for y, z, w. Renormalise so brightness cannot drift: divide `dt` by the sum of the weights that were used.
  - Normals (game.js:771): same pattern with `textureGrad(tN0, vTu, tDx, tDy)`.
  - Leave `anisotropy = 8` alone at first. If the overlay still shows the ground as the main cost: set anisotropy 4 on the four `_n` maps and on nothing else (normal maps barely show the difference), then consider 4 on the colour maps as a Low-only setting.
- **Saving:** -26% of the main pass at the spawn view measured with exactly this patch (ablation "G terrain: texture taps only for materials that have weight"); colour taps are 32% of the main pass, normals 4%.
- **Risk:** a faint line where a material's weight crosses 1% if the renormalisation is left out. With it, none.
- **Check:** `node p11-cpu.js med site abl "^G"` before and after (after the change the "G" ablation must read ~0%); pixel diff on grass/sand/rock boundaries (the beach east of the pads, the snow line at `YE.TESTS.peakWalk()`).

### 6.4 Open ocean: no floor, no further splitting (M, no visible change)

- **Player gets:** climbing out over the sea, re-entry, orbit and the island's coast get much lighter; fewer chunk builds on every ascent and descent; a faster boot.
- **Where:** `Node.build` (game.js:813-866) and `updateTree` (game.js:908-922).
  1. In `build`, track `hmax` next to `hmin` (game.js:822) and store both on the node (`this.hmin`, `this.hmax`). 6.5 and 6.6 need them too.
  2. If `b.water && hmax < -15`: do not build the terrain mesh. Make `this.mesh` a bare `THREE.Group` positioned like the mesh, add the water mesh to it, and give `free()` a guard (`if (this.mesh.geometry) ...`). To save the build time as well, test a 9x9 subset of the height grid first and skip the rest of the work when all 81 are under -40 m.
  3. Deep water mesh material: a clone of `waterMat` with `transparent = false, opacity = 1` (same `onBeforeCompile`; set `customProgramCacheKey`), used on exactly those chunks (the shader's own see-through fade ends at 14 m depth, game.js:799), so nothing shows through where the floor is gone.
  4. In `updateTree`: a node with `n.deep` (set in build: `hmax < -40 && n.l >= 9`) does not split. The sea surface is a sphere: a 1.3 km chunk with 17x17 vertices is off by 1.5 mm. Level 9 and deeper only, so a sampling grid of at most 84 m cannot miss an island.
  5. Reuse terrain heights for the water grid (game.js:862): the 17x17 water vertices are the even vertices of the 33x33 grid (`H[(2j + 1) * M + 2i + 1]`). -289 `heightAt` per coastal chunk (-19% of its build).
- **Saving:** main pass -46% at 2 km up, -11% at the spawn view; 328 of 842 chunks at the space centre lose their terrain mesh (-113 draws in view), and far fewer exist at all once splitting stops; 76% of the terrain triangles in view at 2 km are sea floor.
- **Risk:** the 3% of sea floor that showed through deep water is gone (dark on dark). Waves, surf, shallows and beaches are untouched (they are in chunks that keep their floor). Code that assumes `n.mesh.geometry` exists: `free()`, `moonRocks` (airless worlds only, fine), the perf scripts.
- **Check:** `node p13-hidden.js med` rows "D"; `H.getInfo` at 2 km up; screenshots at the coast (east of pad 2 at dawn), from 2 km, from orbit.

### 6.5 Horizon cull with the chunk's own height (S, identical picture)

- **Player gets:** a quarter fewer draw calls on foot, less CPU per frame, ~0.8 s off the boot.
- **Where:** `updateTree` (game.js:910-912). Replace the fixed `9000` by `n.hmax` when the node is built (else its parent's, else 9000): `he = max(0, hmaxKnown) * 1.1 + 40`, `hor = sqrt(cl² - R²) + sqrt((R + he)² - R²)`. Water is at `R`, so `max(0, ...)` is right for sea.
- **Saving:** 244 of 842 chunks culled on foot (main 615 -> 455 calls, -0.25 M triangles), 91 of 500 at 2 km; they are also never built.
- **Risk:** a peak inside a coarse node that its 33x33 samples missed. The 10% + 40 m margin covers that; a node is always built before its children are asked for, so the estimate improves as you approach.
- **Check:** `p13-hidden.js` rows "H" (pixels covered must be identical to "today": 0.419 / 0.501 / 0.616); screenshot from mission control's roof looking at the western range at dusk.

### 6.6 Shadow maps: cast only what can cast (S, no visible change)

- **Where:**
  - game.js:859: `m.castShadow = this.l >= b.maxL - 3 && (hmax - hmin) > .05 * this.size / 1.15 && hmax > -1.5`.
  - game.js:619: no update when the light is off: `const sunUp = Math.max(sunL.color.r, sunL.color.g, sunL.color.b) > .004;` and `RND.shadowMap.needsUpdate = sunUp && (...)`; same for `sunL2`. (On the Moon the camera's sun colour is 1, so this only skips Home's night side and eclipses.)
  - game.js:619 again: skip `sunL2` when the camera is more than 1 km above the ground (3 m texels cannot show a tree from there).
  - Props (models.js:21): `castShadow` only when the model's box is larger than ~1.5 m in some direction (tool boxes, extinguishers, laptops do not need it).
- **Saving:** at the space centre every terrain caster is flat: ~214 of 459 draws and ~0.55 M of 0.87 M triangles per shadow update on Medium; -720 shadow draws from props; the whole pass at night. Proxy: 2-5% of the frame on Medium, more on High.
- **Risk:** none on flat ground; a low hill with a range under 5% of the chunk loses a self-shadow that was under a texel anyway.
- **Check:** `H.getInfo` (shadow calls); screenshots at sunrise in the western mountains and at the site.

### 6.7 Stop drawing when nothing moves (S)

- **Player gets:** a cool, quiet laptop in the menu and on pause, which also means less thermal throttling when play resumes.
- **Where:** `frame` (game.js:1306) and the render wrappers.
  - Pause, solo (`G.paused && !online()`): render 24 more frames (TAA settles in 16), then skip `render` until something marks the frame dirty. Dirty = unpause, `setupPost` (resize, graphics or render-scale change), the builder closing, the map toggling. Skipping `render` leaves the last image on the canvas (nothing clears it).
  - Main menu (`!G.on`): draw at 20 fps (skip `render` unless 50 ms have passed) or stop after the sky bake and the first 30 frames; the scene behind the card is still.
  - Frame cap, on by default, in the pause card next to Render scale: skip `render` when less than 15 ms have passed since the last drawn frame (120/144 Hz panels).
- **Saving:** 100% of the GPU work in those states; 50-58% on high-refresh panels.
- **Risk:** a frozen image if a dirty flag is missed: keep a 2 fps fallback while paused.
- **Check:** `RND.info.render.frame` stops counting on pause; the pause card still opens over a sharp image.

### 6.8 The overlay and a governor that remembers (M)

Section 8. Not a saving by itself; it is what makes the rest measurable on the owner's laptop, and it removes the 4-10 slow seconds at the start of every session.

### 6.9 Background jobs inside their budgets, and only when someone can see the result (S each)

- `moonBake` (flight.js:1028-1041): keep a column index (`MI.col0`), test the clock every 64 samples, return mid-row. Skip while `G.paused` or in the menu's first 30 frames. Same for `mapBuild` (world.js:422-433).
- `updateScreens` (flight.js:960-964): redraw one screen per call, round-robin, and only when a screen can be seen: seated or walking in the cabin, or inside mission control's footprint (x -97..-67, z 59..81 in site coords) or within 25 m of its windows, not "within 120 m". Draw the night-side shade of the `map` screen from a 128x64 ImageData scaled with `drawImage` instead of 8192 `fillRect`s. Set `generateMipmaps = false` and `minFilter = LinearFilter` on screen textures (flight.js:902): a screen is never minified by more than 2x where it matters, and each upload then skips a mip chain.
- `updateEnv` (game.js:341-347): refresh when the sky really changed: sun elevation at the camera moved more than 0.5°, altitude changed by more than 10%, or 30 s passed; never on worlds with no air unless the sun crossed the horizon. Today: every 3 s.
- `flightSave` (extras.js:8, every 4 s): does not show in the profiles; leave it.
- **Saving:** -4.5 to -7 ms of JS per frame for the first 10-15 s after boot; a 4.6 ms + 6 uploads spike every 0.35 s at the space centre gone; a 32-draw spike every 3 s mostly gone.

### 6.10 Chunk building without hitches (M)

In order of value per line of code:
1. Faster noise, same numbers: `noise3` (game.js:29-35) calls `hsh` 8 times and `lerp` 7 times. The 8 hashes share their terms: compute `imul(xi, A) + imul(s, D)`, `imul(yi, B)`, `imul(zi, C)` once and add `A`, `B`, `C` for the +1 corners (integer addition wraps exactly like `imul` of `xi + 1`), then finish each hash inline. Same bits out, about half the multiplies and no calls. Check with a 10,000-point comparison against the old function (`===`). This speeds every chunk, the boot (72% noise), `moonBake` and `mapBuild`.
2. A real budget: `updateTerrain` (game.js:925-931) builds at least one chunk per frame. Split `Node.build` into two steps kept on the node (heights; then vertices + mesh) so an airless chunk costs two frames of ~4.5 ms instead of one of 9-26 ms.
3. Keep freed chunks for a while: a small LRU (e.g. 200 meshes, `visible = false`, still children of the body group) keyed by `f/l/u/v`; `free()` puts the mesh there, `build()` takes it back. Add hysteresis to the split test (split under `1.7 * size`, merge over `1.9 * size`). Ends the build / free / build churn at boundaries and on the way back down.
4. Later, if the overlay still shows build hitches: move `heightAt` / `colorAt` and the array work of `build` into a Web Worker. It needs the noise and world functions in a file without DOM or THREE (`importScripts`), which is a refactor of game.js:28-225. L. Not this round.

### 6.11 Fewer draw calls (CPU side; M)

three.js spends ~7 microseconds per draw here; the real game issues ~2500 a frame at the space centre (props on, shadows updating) = ~17 ms of JS on this CPU. After 6.1, 6.4, 6.5 and 6.6 that is roughly 1100.
- Props: merge each GLTF template per material once, in `mdlGet` after load (the same idea as `bakeByMat`, world.js:20): 720 meshes -> 198. The six floodlights go from 450 draws to 12.
- The flying rocket: ~150 meshes, ~130 casters. Merge the static meshes of each stage per material after `buildStage` (flight.js:305), keeping apart anything that moves or changes material at run time (legs `userData.legs`, cargo-bay doors, parachute, `userData.tops`, plumes, the bell with its per-stage glow material `userData.bellM`). In orbit the rocket is 137 of 236 main draws and all 118-236 shadow draws.
- Forest: a far version per kind. In `flora` (world.js:331-362) build `pineLo` (two 6-sided cones, ~24 triangles instead of 88), `leafLo` (trunk-less icosahedron, 20 instead of 124), `bushLo` (octahedron, 8 instead of 80). `tileSplit` (world.js:382) makes a second InstancedMesh per tile that shares the first one's `instanceMatrix` and `instanceColor`; `worldCull` (world.js:396-398) shows the near one under ~700 m from the tile centre, the far one beyond. 478k triangles in view at spawn today, all of it triangle throughput (the forest costs the same with an unlit material); expect ~200k. A 9 m tree at 700 m is about 12 pixels tall on a 1080p screen.

### 6.12 Not now, and not at all

- **Reverse-Z / dropping the log depth buffer to get early-Z back.** three r170 has `reverseDepthBuffer` and Chromium exposes `EXT_clip_control`, and it would make every hidden pixel nearly free (interiors: 8 layers per pixel). But every depth-reading shader (`GLSL_VPOS`, `atmoM`, `hazeM`, `cloudM`, `taaM`, `compM`, `raysM`, `ssaoM`) decodes log depth, the depth texture would have to be 32F, r170's reverse depth was new, and the owner's GPU already failed once on a depth-texture feature (notes: MSAA). After 6.2 and 6.4 terrain overdraw outdoors is ~1.1. Revisit only if the overlay shows interiors are still the problem; a portal test for the hangar door is the cheaper fix there.
- **The terrain LOD rule and triangle budget.** Terrain triangles are ~5% of the terrain's cost; its pixels are the rest. Changing `1.7` changes the look for almost nothing.
- **Lights.** Removing or branching around the three zero-intensity lights measured as no gain.
- **PCFSoft -> PCF, fewer atmosphere steps, a transmittance LUT, fewer cloud steps.** Each is under 1.5% of the frame on foot (sun march 4 -> 1 step: -16% of a pass that is 5.5% of the frame) and each changes the picture a little. Not worth it at this stage.
- **Sky reflections off for terrain** (-17% of the main pass in the proxy): changes the ambient colour of the ground, and the proxy overstates cube-UV lookups. Ask the overlay first.
- **Freezing terrain LOD when the camera is still:** the tree walk is 0.01-0.06 ms.
- **TAA, bloom, eye adaptation, the cloud march:** together under 6% of the on-foot frame.
