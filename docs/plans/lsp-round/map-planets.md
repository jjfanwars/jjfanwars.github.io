# Lucas Space Program: the planets map (code, look, and how to make them better)

Written 29 Nov 2026 from the repo at `/home/user/jjfanwars.github.io/space/` (read-only pass). Line numbers are for that state: `game.js` (1367 lines), `flight.js` (1097), `mission.js` (359), `nav.js` (275), `places.js` (101), `world.js` (439), `models.js` (197), `polish.js` (86), `extras.js` (119), `station.js` (307), `inside.js` (253). Lines are very long: always `grep -n` and read narrow ranges. Never add `//` comments in the middle of a line.

Where the notes file (`docs/notes/yeship.md`) and the code disagree, the code wins. Example: one notes paragraph says the air is 7.5 km thick; the code has `PLANET.atmo = 22000` and clouds at 1.5-4.3 km.

Pictures are in `/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/shots/` (Medium, 1280x720, `?noprops`; the `x-05..08` files are Low). The script that made them is `/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/planets-tour.js` (section 13).

Contents: 1 frames and bodies · 2 heights, colours, craters · 3 terrain engine · 4 terrain shader · 5 sky, air, clouds, light, exposure · 6 far views and the map · 7 rocks and landmarks · 8 physics that depends on a body · 9 prediction, navigation, saves · 10 missions · 11 how to add or change a world · 12 art critique · 13 test tools · 14 proposals · 15 bugs found · 16 not verified.

---

## 1. Frames and bodies

### 1.1 The frame (this constrains everything)
- One inertial frame. **Home sits at the origin for ever** (`bodyState`, game.js:57 sets `b.c` to 0). There is no sun-centred frame, no year, and no body that orbits anything but Home.
- The sun is a **fixed direction**: `SUN = (1, .18, .35)` normalised (game.js:40), 9.6° above Home's equator. It is used as a constant in every shader and in `sunColour`. The sun has no position, so there is no parallax and no seasons.
- All bodies spin about inertial +Y. Home: `PLANET.day` = 21600 s. Satellites are tidally locked unless they have `b.day` (only Ember, 14400 s).
- Floating origin: the camera is at 0, `G.O` is the camera's inertial position, each `b.group` is placed at `b.c - G.O` every frame (game.js:1290). The same line is repeated in `boot` (1346), `YE.prebuild` (1366) and the harness. Anything you parent to `b.group` moves and spins with the body for free.
- Far plane `FAR = 6e7` m (game.js:229), log depth. **Anything more than 60,000 km from the camera is clipped** (verified: Ember seen from Frost at 71,480 km draws nothing, `shots/x-01-ember-from-frost-tele.jpg`). All post shaders read `logC = log2(FAR + 1)` from the constant, so raising `FAR` is one edit.

### 1.2 Definitions (game.js:41-50)
```js
const PLANET = {name:'Home', R:600000, GM:9.81*R², atmo:22000, day:21600, maxL:15, seed:11, water:true};
const MOON   = {name:'Moon',  R:200000, GM:1.63*R², atmo:0, maxL:14, seed:71,  water:false, orbit:12000000, ph:2.2, inc:.09,  lan:0,   col:[.42,.42,.42]};            // no desc (bug 15.1)
const RUST   = {name:'Rust',  R:140000, GM:1.1*R²,  atmo:0, maxL:14, seed:131, water:false, orbit:30000000, ph:4.1, inc:.06,  lan:1.3, col:[.62,.34,.2],  desc:'red desert world: ...'};
const FROST  = {name:'Frost', R:90000,  GM:.6*R²,   atmo:0, maxL:13, seed:171, water:false, orbit:52000000, ph:.7,  inc:.045, lan:3.6, col:[.86,.9,.95], desc:'ice world: ...'};
const EMBER  = {name:'Ember', R:120000, GM:1.3*R²,  atmo:0, maxL:14, seed:211, water:false, orbit:20000000, ph:5.3, inc:.11,  lan:2.4, day:14400, col:[.3,.15,.1], lava:.45, desc:'volcanic moon: ...'};
const PEBBLE = {name:'Pebble',R:8000,   GM:.15*R²,  atmo:0, maxL:10, seed:251, water:false, orbit:4000000,  ph:1.1, inc:.21,  lan:.8,  col:[.38,.35,.31], desc:'tiny lumpy asteroid: ...'};
const SATS = [MOON, RUST, FROST, EMBER, PEBBLE];
for (const b of SATS) b.period = 2*Math.PI*Math.sqrt(b.orbit**3 / PLANET.GM);
const BODIES = [PLANET, ...SATS];      // index is stored in saves, stations and net messages
```
Fields: `R` radius (m) · `GM` · `atmo` top of the air (m; only Home's is non-zero and only Home's is read by physics) · `maxL` deepest quadtree level · `seed` (unused by the height code, which hard-codes seeds) · `water` (sea meshes + walking clamps at -1.1 m) · `orbit` radius of the circular orbit round Home (m) · `ph` start angle · `inc` tilt (rad) · `lan` direction of the tilt axis · `day` own spin (s) · `col` flat colour for the map sphere · `lava` emission strength · `desc` shown when Tab picks the world in the map.

Fields added later, at load or at run time:

| Field | Where | What |
|---|---|---|
| `b.period` | game.js:49 | s |
| `b.craters` | game.js:69, 73-76 | crater list (section 2.3). Must exist on every satellite (`moonRocks`, game.js:1329, calls `B.craters.filter`) |
| `EMBER.fm`, `EMBER.cones` | game.js:78-79 | Fire Mountain direction, 16 small cones `{d, r, h}` |
| `b.mat` | game.js:784-785 | terrain material (satellites only). `b.mat.userData.mSun` is written every frame for every satellite (game.js:1261): a satellite without `mat` crashes `updateLight` |
| `b.soi` | flight.js:5 | `orbit * (GM / PLANET.GM)^0.4` |
| `b.c`, `b.q` | `bodyState` | centre (inertial), rotation |
| `b.group`, `b.roots` | `initBody`, game.js:873 | THREE.Group in `scene`, 6 root `Node`s |
| `PLANET.clouds`, `.cloudMeshes` | `makeClouds`, game.js:880 | Low-graphics cloud shell |
| `b._taaM` | game.js:672 | last frame's matrix (TAA) |

### 1.3 Numbers that matter (computed)

| | R km | g | orbit km | period | SOI km (xR) | burn from 80 km orbit | coast | size seen from Home | Home seen from it | finest cell |
|---|---|---|---|---|---|---|---|---|---|---|
| Home | 600 | 9.81 | - | day 6 h | - | orbit speed 2279 m/s, escape 3223 | lap 31 min | - | - | 1.14 m |
| Moon | 200 | 1.63 | 12,000 | 38.6 h | 2430 (12) | 856 m/s | 7.4 h | 2.0° (21 px at 720p) | 5.8° | 0.76 m |
| Rust | 140 | 1.10 | 30,000 | 6.4 d | 3903 (28) | 908 | 28 h | 0.55° (6 px) | 2.3° | 0.53 m |
| Frost | 90 | 0.60 | 52,000 | 14.5 d | 3728 (41) | 923 | 63 h | 0.20° (2 px) | 1.3° | 0.69 m |
| Ember | 120 | 1.30 | 20,000 | 3.5 d | 2459 (20) | 891 | 15 h | 0.71° (7 px) | 3.5° | 0.46 m |
| Pebble | 8 | 0.15 | 4,000 | 7.4 h | 24 (3) | 701 | 1.7 h | 0.27° (3 px) | 17° | 0.49 m |

Design consequences:
- **Nothing is ever big in Home's sky.** The Moon is 21 pixels wide, the rest are dots. Home from the Moon is 60 pixels (`shots/x-03-earthrise-moon.jpg`). Only Pebble has a big neighbour in its sky (`shots/pebble-01-disc.jpg`).
- **No eclipses can happen with these constants.** The sun is 9.6° off Home's equator, the Moon never gets more than 5.2° off it (plus 2.9° of parallax and 1° of radius): it never covers the sun (0.36° radius) from anywhere on Home, and never enters Home's shadow. No shader darkens anything for an eclipse either (5.6).
- Tidally locked worlds have very long nights: Moon 19 h, Ember 2 h (own day), Rust 3.2 days, Frost 7.3 days. The night side is close to black (`shots/rust-10-rover.jpg`: the rover landmark was in night at t = 0).

### 1.4 `bodyState(b, t)` (game.js:56-61) and its twins
```js
a = 2π t / b.period + b.ph
p = (cos a, sin a · sin inc, -sin a · cos inc) · orbit          // then rotated about Y by lan
b.c = (px·cos lan + pz·sin lan, py, -px·sin lan + pz·cos lan)
b.q = rotation about +Y by (b.day ? 2π t / b.day + ph + π + lan : a + π + lan)
```
The same orbit is written twice more in flight.js: `satPos(b, t, out)` (14) and `satVel(b, t, out)` (16, analytic derivative). `moonPos` / `moonVel` (18-19) are thin wrappers. **Change one, change all three.** `bodySpin(b)` (20) = `2π / (b.day || b.period)`; `groundVel(b, p, t, out)` (22) = velocity of the ground or co-rotating air at an inertial point.

`bodyState` is called for all bodies every frame (game.js:1286), again for every physics substep (flight.js:495), and after any time jump (`setHour` 1049, extras.js:17, flow.js:20, net.js:257).

---

## 2. Heights, colours, craters (CPU, game.js:27-223)

### 2.1 Noise
`hsh(i, j, k, s)` integer hash · `noise3(x, y, z, s)` value noise in -1..1 with quintic fade · `fbm(x, y, z, octaves, s)` (lacunarity 2.03, gain .5) · `ridged(x, y, z, octaves, s)` (sum of `(1 - |n|)²`, lacunarity 2.1). Inputs are unit direction × frequency, so a frequency `f` means features about `R / f` across. The GLSL noise (`GLSL_NOISE`: `h31`, `vn`, `fbm3`, game.js:273) is a **different** noise: nothing computed on the CPU can be reproduced exactly in a shader.

### 2.2 `heightAt(b, x, y, z)` (game.js:119-147): unit body-fixed direction to metres
Dispatch is by identity: `b === PLANET` first, then `RUST / FROST / EMBER / PEBBLE` (line 137); **anything else falls through to the Moon's code**. Measured cost and range (4000 random directions, headless JS):

| World | µs per `heightAt` | µs per `colorAt` | min | 5% | median | 95% | max (m) |
|---|---|---|---|---|---|---|---|
| Home | 1.2 | 0.7 | -3250 | -2051 | -577 | 2062 | 4873 (71% sea) |
| Moon | 4.8 | 5.1 | -6392 | -2302 | -372 | 1710 | 6148 |
| Rust | 2.4 | 1.2 | -2570 | -1367 | -50 | 1159 | 2049 |
| Frost | 1.3 | 1.4 | -1405 | -541 | -69 | 499 | 1820 |
| Ember | 1.5 | 0.7 | -791 | -447 | -90 | 734 | 4724 (+ Fire Mountain 7.2 km) |
| Pebble | 1.4 | 0.5 | -2660 | -1711 | 588 | 2743 | 3563 |

- **Home** (120-135): continents `fbm(×1.8, 7 oct) · 4200 - 200`; mountains `ridged(×7, 7 oct)² · 4800` only where the continent noise is positive; detail octaves at ×60 (260 m), ×500 (45 m), ×4000 (7 m), ×30000 (1.2 m). Within 26 km of `SITE` (`siteDist`, 118) it blends to a hand-shaped island: coast about 3 km east, hills, a ridged range 3-9 km west (up to 3.6 km), and a true flat plane `SITE_H + d²/2R` inside 1.5 km. Most land is low and gentle: the planet is flat seen from orbit.
- **Moon** (138-146): `fbm` highlands flattened and lowered 1400 m inside maria (`mareAt`, 110), 700 `CRATERS` inline (bowl, flat floor, central peak, rim), then five `microCraters` scales (3000, 420, 95, 22, 6 m cells).
- **Rust** `rustH` (89-92): fbm highlands ±3 km, canyon network `-(ridged(×3.2) - .45)^1.5 · 5200`, dune ripples 9 m on low ground, eroded craters (`craterH(RUST, …, .55)`), micro craters at 900 and 60 m.
- **Frost** `frostH` (94-95): smooth fbm ±1.4 km, raised crack ridges `ridged(×7)^6 · 520` and `ridged(×26)^8 · 120`, few craters.
- **Ember** `emberH` (98-102): fbm ±1.8 km, lowlands flooded flat at -420 m (lava plains), Fire Mountain (7200 m cone within 26 km of `EMBER.fm`, caldera 1500 m deep inside 2.6 km; `emberFM` = metres from the summit), 16 cones. `emberLava(x, y, z, h)` (103-105) = 0..1 mask: ridged rivers below -250 m plus the caldera lake. **Lava has no gameplay effect** (no damage; the mission text only says "keep off the glowing lava").
- **Pebble** `pebbleH` (107-108): ±3.6 km fbm plus `(x² - .33) · 2400` stretch on an 8 km body.

### 2.3 Craters
- `CRATERS` (64-68): 700 for the Moon `{d: V3, r, young, seed, cos}`; 18 big (20-50 km), the rest power-law down to about 1.1 km; 1 in 61 of the mid-size ones is `young` (ray streaks in `colorAt`). `c.cos` = cosine of the angular reach, used to skip far craters.
- `makeCraters(seed, n, nBig, R, bigMin, bigMax, small, maxR)` (70-72): same shape for other worlds. Rust 240, Frost 90, Ember 50, Pebble 46.
- `craterH(b, x, y, z, erode)` (82-87): shared bowl shape; `erode` < 1 softens.
- `microCraters(px, py, pz, amp)` (111-117): 2x2x2 cells, 45% filled, power-law radii.
- **`CR_NEAR` (80) is a hidden global**: when set, `craterH`, the Moon branch of `heightAt` and the Moon's ejecta loop in `colorAt` use it instead of the full list. `Node.build` (813), `moonRocks` (1329) and `moonBake` (flight.js:1032) set it and must reset it to `null`. Call `heightAt` outside those with `CR_NEAR === null`, or you get missing craters.

### 2.4 `colorAt(b, x, y, z, h, slope)` (game.js:151-223)
Returns the shared object `_c` (linear rgb; copy it before the next call) and fills `_wt[4]`, the per-vertex texture weights. The four textures are `TMATS = ['grass', 'sand', 'rock', 'snow']` (`tex/` folder, Poly Haven); on satellites the hue of the textures is dropped (`tHue` 0), so the weights only pick the surface grain. **On Ember weight 3 means lava** and drives the glow.

- **Home** (153-180): `L` = 0 at the equator to 1 at the pole; `temp`; `moist` from large fbm with a dry belt at L .12-.46; moisture is pinned to "mixed green" within 4-14 km of the site. Sea floor (sand to dark), beach, then desert → dry grass → grassland → forest → boreal → tundra, rock by slope > .35 or height > 2.3-3.1 km, snow above about 3.2 km (lower when cold) and ice caps from L .8.
- **Rust** (181-192): rust dust, basalt patches, pale heights, dark low ground, big dark provinces, bright dust basins, polar caps with dark troughs.
- **Ember** (193-200): near-black basalt (.05-.075), grey ash on heights, sulphur rings round each cone, a red ring 42 km from Fire Mountain, lava.
- **Pebble** (201-203), **Frost** (204-211: bright ice, bluer old ice, tan dust, dark-blue cracks from the same ridged noise as the height, reddish lineae and chaos patches), **Moon** (212-220: highland / mare grey, rays round young craters, ejecta halos).

Slope given to `colorAt` comes from the chunk's own grid, so on coarse chunks it is near zero: rock-by-slope never shows from orbit.

---

## 3. Terrain engine (game.js:675-933)

### 3.1 Quadtree
- `N = 32` cells per chunk side, `NV = 33`. `FACES` (677) = 6 cube faces; `cubeDir(f, u, v, out)` (805) maps face coordinates in -1..1 to a unit direction (spherified cube).
- `class Node` (809): `{b, f, l, u, v, s, kids, mesh, c, size, ax}`. `c` = centre on the sphere (body-fixed, radius R), `size = R · s · 1.15` (m).
- `initBody(b)` (873): `b.group`, 6 roots (`new Node(b, f, 0, -1, -1, 2)`), and the cloud shell for Home.
- `updateTree(n, cp, want)` (908): split when `l < b.maxL` and `dist(camera, n.c) < n.size · 1.7`. Horizon cull: skip nodes farther than the horizon distance plus the horizon of a 9 km high peak. A parent stays visible until all four children have meshes. Leaving a split frees the children at once (`free()`, 869: geometry disposed, no pooling).
- `updateTerrain(budgetMs)` (925): walks all bodies, sorts the wanted nodes by distance, builds **at least one** per call and more while under the budget. Called once per frame with 4 ms (3 on Low) (game.js:1293). Returns how many are still wanted.
- `groundR(b, p)` (933): exact ground radius under a body-fixed point (`heightAt`; water worlds clamp at -1.1 m). Used for walking, landing contact, radar altitude and rock placement, so collision always matches the height function, never the mesh.

### 3.2 `Node.build()` (812-868), per chunk
1. If the body has craters, `CR_NEAR` = craters that can reach this chunk.
2. Heights on a 35x35 grid (1-cell margin). For every body except Home: an extra grid with an **8-cell margin** (`E = 8`, `HE`, 49x49 = 2401 `heightAt` calls instead of 1225).
3. Per vertex: position relative to the chunk centre (small numbers), normal from the neighbours, `slope = 1 - n·up`, baked AO `clamp(1 + (H - average of 4 neighbours) / (cell · 1.5), .55, 1.08)` multiplied into the colour, `colorAt`.
4. Attributes: `position`, `normal`, `color`, `bd` (unit body direction), `tuv` (texture coordinates: projected on the chunk's main axis, 8 m per repeat, offset snapped to 512 m), `hs` (height, slope), `mw` (4 material weights), `tax` (main axis 0/1/2), and for satellites `hz0`, `hz1` (horizon elevation in 8 directions, radians, with curvature drop) and `hzU` (grid +i direction).
5. Skirts: 4 edges dropped by `max(2, size · .02)`.
6. `Mesh(g, b.mat || terrMat)`; `castShadow` only on the 3 finest levels.
7. Water worlds: when the chunk's lowest point is below 4 m, a 17x17 sea patch at radius R with `uv` (64 m per repeat), `bd`, and `wd` (sea-floor height at each vertex), material `waterMat`.

2560 triangles per chunk (2048 + skirts).

### 3.3 Measured load (Medium, 1280x720, one whole frame; chunks = visible terrain meshes)

| View | chunks | triangles | draw calls |
|---|---|---|---|
| Home disc from 1200 km | 21 | 0.16-0.19 M | 360-380 |
| Home, 80 km orbit | 180 | 0.21 M | 142 |
| Home, on foot at the site | 815-842 | 1.4-1.9 M | 800-1010 |
| Moon, low orbit 24 km | 209 | 0.22 M | 121 |
| Moon, on foot | 444-735 | 0.67-1.43 M | 180-480 |
| Rust / Frost / Ember, on foot | 365-724 | 0.73-1.39 M | 206-691 |
| Pebble, on foot | 240-378 | 0.43-0.75 M | 85-234 |

**Chunk build cost (CPU, measured over 150-1200 builds each):** Home 2.5-3.1 ms, Moon 8.1-9.2 ms, Rust 6.0-6.6, Frost 4.9-5.6, Ember 4.5-5.6, Pebble 4.0-4.5. Every one is at or over the 3-4 ms budget, and `updateTerrain` always builds one, so **each frame with terrain pending pays one whole build** (8-9 ms on the Moon), and a fresh spot on the Moon needs 700-850 builds: roughly 12 s of that at 60 fps, more on a slow laptop. This is a real source of stutter on approach and landing that has nothing to do with the GPU. Two thirds of the Moon's cost is the 8-cell margin and the horizon scan.

---

## 4. Terrain shader

### 4.1 Materials
- `terrMat` (684): `MeshStandardMaterial({vertexColors: true, roughness: .93})`, Home only. `userData = {hue: .2, kind: 0, bR: 600000}`.
- `moonMat` (751) = clone; `customProgramCacheKey = () => 'moon'`; `userData = {hue: 0, kind: 1, bR, mSun}`; `MOON.mat = moonMat` (784).
- Rust, Frost, Ember, Pebble (785): clones with `kind = [0,1,2,3,4,5][BODIES.indexOf(b)]`, `bR`, `lava`, their own `mSun` uniform object, the same `'moon'` program key and `onBeforeCompile = TERR_OBC`. **All satellites share one compiled program**; they differ only by uniforms, so a new body costs no shader compile. A body whose index is not in that list gets `kind` 0 (Home's detail style).
- Per-frame: `sb.mat.userData.mSun.value` = sun in that body's frame (game.js:1261).

### 4.2 `TERR_OBC(sh)` (752-783): what is injected
Uniforms: `tC0..3`, `tN0..3` (colour and normal textures), `aC0..3` (average colours), `hiQ` (0 on Low), `tHue`, `lavaK`, `tKind`, `tOct` (detail octaves: 0 Low, 2 Medium, 3 High), `tbR`. Then, in order:
1. `cloudShadow(sh, true)` (716-738): adds the `bd` attribute as `vBd`, the uniforms `CLOUDU = {sunB, cT, cOn, camT}`, the cloud textures (`nTex` = `CLOUD3D`, `wTex` = weather map) and Home's air constants; defines `gSunT`, `sunTrans()` (sunlight reddened through Home's air and cut at the terminator) and `cshadow(vd)` (cloud shadows). Hooks: `#include <color_fragment>` (multiplies the albedo by the cloud shadow, sets `gSunT = sunTrans() / camT`) and `#include <lights_fragment_begin>` (multiplies `directLight.color` by `gSunT`). **With `#define IS_MOON` both functions return 1**: satellites get no air reddening, no soft terminator, no cloud shadows.
2. For satellites: `#define IS_MOON` and `moonShadow(sh, mSun)` (742-749): `moonSh()` compares the sun's elevation with the horizon stored in `hz0/hz1` for the sun's azimuth and multiplies `gSunT`. This gives black crater and hill shadows at any distance. It only knows about terrain inside the 8-cell margin of the chunk.
3. Vertex: `tuv, hs, mw, tax` to `vTu, vHs, vMw`, tangent frame `vT, vB`.
4. `#include <color_fragment>` again: texture detail within 150-1400 m (`tdet`, weights `vMw`), then `tDetail(...)` when `tOct > 0`, then (Home only) a two-scale per-pixel mottle `vn(bd·9000)`, `vn(bd·2600)` (67 m and 230 m features, ±14%).
5. `GLSL_TDET` (686-713) is pasted before `main`: `tDetail(p, pxm, vd, col)` adds 2-3 octaves of `vn` noise between about a tenth of the view distance and 4 pixels, as a height `gDH` (turned into a bump by `tBump`, screen-space derivatives) and an albedo mottle. Style per `tKind`: 0 Home soft/craggy · 1 Moon and 5 Pebble pitted · 2 Rust wind ripples, strata on canyon walls, dark dune sand · 3 Frost smooth ice plus **crack lines drawn as iso-contours of value noise** at 420 m and 70 m (this is the doodle artefact, section 12), glossy ice (`gIce`) · 4 Ember blocky lava plus glowing fissures on the low plains (`gGlow`, flickers with `cT`).
6. `#include <roughnessmap_fragment>`: ice gloss. `#include <normal_fragment_maps>`: the bump, then texture normal maps when `hiQ`.
7. `#include <emissivemap_fragment>`: satellites: `lavaK · (tW.w² · orange + gGlow)`; Home: city lights on the night side on grassland, only from 7 km away or more.

Free things already in scope in this fragment shader: `vBd` (body direction), `vHs` (height, slope), `vMw`, `sunB` or `mSun`, `nTex` (a 64³ tileable 3D noise texture: Perlin-Worley in r, Worley cells in g, b, a), `vn`, `fbm3`.

### 4.3 Water (`waterMat`, 793-804)
Dark blue standard material, opacity .97, three scrolling samples of `waveTex`, per-vertex depth `wd`: turquoise and see-through shallows up to 30 m deep, a surf line, cloud shadows and sun reddening through `cloudShadow(sh)`. It uses Home's uniforms (`sunB` in Home's frame): a sea on another body needs its own clone with `IS_MOON` and its own sun uniform. Splashdown checks are `b === PLANET` (flight.js:447, polish.js:47, mission.js:251, flow.js:25).

---

## 5. Sky, air, clouds, light, exposure

### 5.1 Who has what

| | Air in physics | Sky pass | Clouds | Terminator / sunset on ground | Night light |
|---|---|---|---|---|---|
| Home | yes, `PLANET.atmo` 22 km, scale height 3.5 km | `atmoM`, always | volumetric (Medium/High) or shell (Low) | yes (`sunTrans`) | city lights |
| Rust | **none** | `hazeM` dust pass, **Medium/High only**, visual only | no | no | none |
| Moon, Frost, Ember, Pebble | none | none | no | hard edge from normals + horizon maps | none (Ember: lava glow) |

### 5.2 Passes in `render(dt)` (game.js:618-655)
1. World into `POST.main` (HalfFloat + depth texture). Shadow maps every 2nd frame, far cascade every 4th.
2. SSAO (High only).
3. Weather map once (`weatherM` into `WX.rt`, 2048x1024).
4. `cloudM` (Medium/High, camera within 20,000 km of Home): half-resolution ray march of the 1.5-4.3 km layer in **Home's** frame (`bInv`, `R`, `Ra`), then two blurs.
5. `atmoM` into `POST.sky`: Rayleigh + Mie + ozone single scattering round **Home** (`atmoU()`, 278, built from `PLANET.R` and `PLANET.atmo`), aerial perspective from scene depth, cloud composite, the sun disc and glow on sky pixels (any body in front hides the disc through depth). Runs every frame everywhere; far from Home the rays miss the shell and it only copies the colour and draws the sun.
6. `hazeM` (395-414) when `HI()` and the camera is within 12 R of Rust: 10 steps × 3 light samples of dust scattering with `HAZE = {b: RUST, H: 9000, top: 50000, ext, alb}` (397). The uniforms (`hR0`, `hRa`, `hH`, `hExt`, `hSca`) are set once at creation from `RUST`; only `camPos` and `sunDir` change per frame. This is the natural thing to make per-body.
7. Eye adaptation (`lumM` 16x8 log luminance with a floor of .012, `avgM` eased), god rays (High), bloom at 1/4 and 1/16, `compM` (exposure `clamp(.1 / adapted, .02, EMAX)`, ACES, lens flare from depth taps), then TAA + sharpen (Medium/High) or FXAA.

Per level: Low = no shadow maps, no `hazeM`, no `cloudM` (shell clouds), `tOct` 0, no normal maps, 8 air steps. Medium = 10 air steps, 40 cloud steps, 1024 shadows, `tOct` 2, TAA. High = 14 air steps, 64 cloud steps, SSAO, rays, far cascade, `tOct` 3.

### 5.3 Light (`updateLight`, game.js:1235-1262) is entirely Home-relative
- `sunColour(posRel)` (1225): CPU transmittance of the sun through Home's air at the camera, 0 inside Home's shadow. `sunL.color` = that, floored at .002 (satellite materials divide by it).
- Ambient (`amb`, hemisphere light): `(above Home's air ? .004 : .05) + day · .9`, then × .25. Its "up" is `normalize(G.O - PLANET.c)`: on the near side of any moon that points into the ground. It does not matter today because the intensity in space is .001.
- Stars: `scene.backgroundIntensity` fades only by the sun's height over **Home's** horizon. On Rust in full daylight the stars stay on (`shots/rust-05-surface-highsun.jpg`).
- Exposure cap `EMAX`: 3.5 in Home's air, 11 in space, but **1.4 when the outside camera looks at a sunlit ship above about 11-33 km** (1253-1255). On foot on any moon it is 11.
- `updateEnv` (341): PMREM sky reflections from Home's scattering every 3 s.

### 5.4 Clouds
- Volumetric (`cloudM`, 469-505; shared density code `GLSL_CLOUD`, 449): weather map + 64³ noise, light march, far LOD `clLod`. Hard-wired to Home.
- Shell (`makeClouds(b)`, 880-906): a 256x128 sphere at 2.2 km drawn twice (depth where thick, then colour), noise coverage in the fragment shader. Takes `b` but reads Home's `atmoU()`; shown only when `!HI()` (1258). The easiest thing to reuse for a cloud deck on another world.

### 5.5 Sky dome
`bakeSky()` (281-327): Milky Way, nebula and three star layers baked once into a HalfFloat cube map (2048 per face, 1024 on Low), one face per frame, used as `scene.background`. It is inertial and fixed. Anything painted here costs nothing per frame but fades with the stars.

### 5.6 What is not there
No light from Home on a moon's night side, no eclipse shading of any kind, no aurora, no rings, no weather except Home's clouds, no fog on any satellite except Rust's dust pass.

---

## 6. Far views and the map

### 6.1 Far Moon (`MI`, flight.js:1005-1045): the only impostor
- `MI.mesh`: a 256x128 sphere of radius `MOON.R` with its own shader (colour map `mC`, slope map `mN`, Lommel-Seeliger shading, sun from the constant `SUN`).
- `moonBake(budgetMs)` (1028): fills 1024x512 colour (from `colorAt`) and height, a few rows per call, with a per-row crater filter; then derives the slope map and makes two mipmapped `DataTexture`s. Total CPU about 5 s (524k samples × about 10 µs), spread at 1.5 ms per frame.
- `moonFar()` (1044), called from `FLIGHT.visuals`: runs the bake; when the camera is more than 3000 km from the Moon it shows `MI.mesh` and hides `MOON.group`.
- It looks good (`shots/far-01-moon-from-home.jpg`).
- **Rust, Frost, Ember and Pebble have nothing like it.** From far they are their 6 root chunks (vertex colours on a 33x33 grid per face) and from 2-3 radii out they are 21-36 chunks: soft blobs (`shots/rust-01-disc.jpg`, `frost-01-disc.jpg`, `ember-01-disc.jpg`).

### 6.2 Map view (`MAPV`, mission.js:58-190)
- Own scene in km. `MAPV.pl` = Home sphere with the baked map texture and a blue rim; `MAPV.mo` = Moon, textured from `MI`'s colour map once baked; `MAPV.sm[k]` = one sphere per satellite built at load from `SATS` with **only the flat `b.col`** (mission.js:83; the Moon's texture is attached at 119). `shots/map-03-rust.jpg`: a plain orange ball.
- `MAPV.ghost` (wire sphere at the encounter), `MAPV.halo` (Home's air), stars, a 2D canvas on top for orbits, SOI rings ("Moon's pull"), the "Edge of the air" ring (Home only), the predicted path, labels.
- Focus: 0 ship, 1 Home, 2.. satellites (`MAPF`, `mapFocusBody`, 99-100). Tab picks the next world and sets the navigation target `NAVT.b`.
- `mapRender` is wrapped by extras.js:107 (mystery marker), places.js:73 (landmark), nav.js:148 (nodes), station.js:265, net.js:229, world.js:436 (Space Centre label).
- Path colours: `cols = ['#c8f25a', '#5ad1ff']` indexed by frame number, and 2 is also used for "after leaving". Segments inside Rust's pull draw in the "after" orange; inside Frost, Ember or Pebble the colour is `undefined` (canvas keeps whatever was set last). Cosmetic bug.

### 6.3 Home's map texture (`MAPB`)
`mapBuild` is defined in flight.js:954 and **replaced** in world.js:422: 512x256 equirect from `heightAt` + `colorAt` with hill shading (`±.00055` per metre of height difference to the west and north texel) and light shallow seas, baked every 3rd frame with a 1 ms budget (world.js:434), so it takes a few minutes of play to finish (`shots/map-01-ship.jpg` shows it half done). Used by the map, the mission-control globe (`MAPB.tex`) and the `map` screen. **The hill-shaded map looks better than the real planet from orbit**, which is the clue for proposal 1.

---

## 7. Rocks and landmarks

- `moonRocks()` (game.js:1318-1338, every frame): one `InstancedMesh` of up to 1100 lumpy rocks (`rockGeo`), parented to the **nearest satellite's** group when the camera is under 2.5 km. One rock per 6 m cell of a fixed grid on the cube face (hash seeded, so they never move), re-scattered when the camera crosses a 24 m block, placed with `heightAt`. Colour by body through a chain of `B === RUST ? …` (1324). No collision. Never on Home.
- Photoscanned boulders (models.js:117-141; **not loaded with `?noprops`**, so they are in none of my pictures): 4 models × 26 instances (10 on Low) within 250 m of the player on foot, re-scattered every 140 m, tinted by `ROCK_TINT[b.name]`, with push-out collision. Gate: `b !== PLANET && !b.atmo` (models.js:134): **giving a world `atmo` turns these off**.
- Landmarks (places.js): `lmAdd(id, body, dirBodyFixed, name, visitRadius, hint, build(g, L))` puts a Group on the ground in `b.group`. `lmFlat(b, centre, spread)` finds the flattest nearby spot. `lmBuild()` runs after boot: `peak` (Home), `rover` (Rust), `geyser` (Frost, particles through `puff`), `fire` (Ember). `lmStep` sets `FLOG[id]`, `FLOG[id + 'Near']`, `FLOG[id + 'Land']`, shows the pink marker `#lmTag`, and is the model to copy for anything "go there and stand on it". `lmWalk(id, offset)` is the test jump.
- The Moon mystery probe: extras.js:67-110 (`MYS`), Moon only.
- Placement that says "near side" uses the body's state at t = 0 and is body-fixed afterwards.

---

## 8. Physics that depends on a body (flight.js unless said)

| What | Where | Generic? |
|---|---|---|
| Gravity | `gravAt(p, t, out)` 24-28: Home plus every satellite. Outside a satellite's SOI it subtracts the pull Home itself would feel (the indirect term), so what is left is the true tide | yes, any number of satellites |
| Dominant body | `domBody(p)` 29: first satellite in `SATS` order whose SOI contains `p`, else Home. `domAt(p, t)` mission.js:13: same with positions at time `t`, returns the `BODIES` index | yes, but first match wins: SOIs must not overlap |
| SOI | `b.soi` 5 | assumes the satellite is much lighter than Home |
| **Air pressure** | `airAt(alt)` 8: `exp(-alt / 3500)` faded out over the top 30% of `PLANET.atmo` | **Home only** |
| Drag, engine Isp, chute, heat | `rocketStep` 379 (`alt = r - PLANET.R`), 383 (Isp by pressure), 391 (`groundVel(PLANET, …)`), 393-394 (chute opens when `p > .07` and slower than 280 m/s; main canopy 1 km above ground), 395-400 drag, 424-433 aero torque and canopy swing (431 uses `PLANET.c`) | **Home only** |
| Debris drag | `debrisStep` 477-478 | Home only |
| Re-entry glow | `heatStep` mission.js:303 (`groundVel(PLANET, …)`, strength from `sqrt(rho) · v³`) | Home only |
| Smoke, particles | 580 (drag only in Home's air), 623, 629; `boom` 570 | Home only |
| Ground contact | 436-448: loops `BODIES`, any within 12 km; lands or explodes (over 12 m/s, 14 with legs; tilt limits); sets `R.body`, `R.lp`, `R.lq` | yes |
| Latched states | `latch(t)` 329 | yes |
| Step size and rails | `flightStep` 484-498: coasting step from the shortest local orbit time over Home and all satellites | yes |
| Speed reference | `relVel` 472-475: surface speed under 20 km on Home, under 6 km on a satellite | thresholds per kind |
| Ascent guide | `guideDir` 464-470, `guideOn` 471: Home 900 m → 44 km, any satellite 150 m → 9 km | thresholds per kind |
| Landing aid | `landCalc` 512, `radarAlt` 519, `altAbove` 521, `vertSpeed` 517 | yes |
| Orbit maths | `orbitOf(b)` 740, `orbitEl(b, pos, vel, t)` 744 | yes |
| Warp cap | `warpCap` 706: ×4 while burning, in air (`R.p > 0`), or under 12 km | yes |
| "In orbit" tests | flight.js:471, 760, 910, mission.js:160, 173, station.js:141 / 217 / 229, nav.js:57, 214, 217 (Home only by design), extras.js:12: `b === PLANET ? PLANET.atmo : 2000 or 3000` | pattern to replace with `b.atmo || 2000` |
| Walking | `stepPlayer` game.js:1181: gravity `b.GM / r²`, jump 4.6 m/s on Home, 3.2 elsewhere, `groundR` | yes |
| Moon dust | `dustStep` mission.js:322: any non-Home body, engine on under 40 m | yes |
| Sounds | models.js:173-186: wind only on Home, "space" drone above `R.body.atmo`, snow steps on Frost | by name |

---

## 9. Prediction, navigation, saves

- `predict(P_, pos, vel, t0)` (mission.js:14-41): leapfrog with `gravAt`, no drag, up to `PN_MAX` 6000 points. One frame index per point (`f`: 0 Home, k+1 satellite k; `Uint8Array`). **One level only**: from Home's frame it can enter a satellite's SOI; from a satellite's frame it can only go back to Home. Stops after one full turn in the current frame, 9 days, an impact, or `rp > 8e7` m from Home. Records `enc`, `exit`, `imp` (each with `.b`), `air` (**Home only**, line 30), `close` (closest approach to the target), `moonPe`, `homePe`.
- `_rs = new Float64Array(8)` (mission.js:12): **at most 8 satellites**.
- `mkPred()` sizes `anc` from `BODIES.length` at load (mission.js:10).
- nav.js: `stateFrom` (16-21) coasts with the same physics; `nodeBasis` (24) uses `domAt`; `circAt` (49-54) works at any body; **`transferTo(T)` (55-68) only plans from an orbit round Home to a direct satellite** (Hohmann start from `satPhase`, then a search over time, prograde and normal Δv scored on the predicted pass height). `satPhase` (mission.js:47) has a special lead angle for the Moon (186° instead of 180°). `homeWindow` (52) is Moon only. `guideAuto` (nav.js:210-217) is Home only.
- polish.js: `warpGuard` (63-75) slows time before `PRED.air`, `imp`, `enc`, `exit` and nodes; `domCall` (77) announces a change of dominant body.
- Stations (station.js): `V.b` = **index into `BODIES`**, state relative to that body on Kepler rails.
- Saves and net: `ye-flight` stores `body: BODIES.indexOf(R.body)` (extras.js:10), `ye-world` stores station `b`, net snapshots carry `b` (net.js:94, 96). **New bodies must be appended at the end of `SATS`** or old saves point at the wrong world.
- Other users of the lists: telescope in the station (inside.js:178-185, all `BODIES`), science keys by body name (inside.js:168, `SCI = {n, done: {key: count}}` in `ye-sci`), TAA frames (game.js:658, 672), `warpTargets()` (nav.js:227: the list behind "Warp to", easy to extend).

---

## 10. Missions that reference bodies

- Flags are generic (mission.js:249-254): `F[name + 'SOI']`, `F[name + 'Landed']`, `F[name + 'Walk']` with the lower-case world name, set for any non-Home body. The Moon also has hand-written flags (`moonOrbit`, `moonLow`, `moonVeryLow`, `leftMoonGround`, `goHome`, 245-246).
- `MISD` (mission.js:193-227): 15 missions; 8 are Home only, 5 Moon, then `rust`, `frost`. places.js:83-97 appends `peak`, `pebble`, `ember`, `fire`, `rover`, `geyser`. extras.js appends `mystery`; station.js appends 5 station missions.
- A mission = `{id, name, d, bonus?, steps: [[text or fn, F => bool], …], done: F => bool}`. Test-menu flights never count (`FLOG.test`).
- `DV_NEED` (build.js:9) lists only Orbit and four Moon goals.
- There is no notion of a biome or a sample anywhere. The only "science" is the station lab (`SCI`, per body and orbit height).

---

## 11. How to add or change a world

### 11.1 Another satellite of Home (fully supported)
Every one of these is needed; missing any gives a crash or a silent fallback to Moon behaviour.
1. game.js:43-48: define it and **append** it to `SATS` (before line 49). Give it `col` and `desc` (map), `maxL`, `water: false`, `atmo: 0`.
2. game.js:73-76: `X.craters = makeCraters(...)` (or `[]`).
3. `heightAt` line 137: add `if (b === X) return xH(x, y, z);`.
4. `colorAt`: add a branch and set `_wt`.
5. game.js:785: add it to the material loop and extend the kind table (`[0,1,2,3,4,5]`). In `GLSL_TDET` add the style for the new `tKind` (the amplitude chain at 690 and the `if` chain at 695-699).
6. `moonRocks` colour chain (1324) and `ROCK_TINT` (models.js:117).
7. Nothing to do for: gravity, SOI, landing, walking, prediction, map sphere and orbit, Tab targeting, transfers, flags, telescope, saves (it is the new last index), `satOrbit(b)` / `satWalk(b)` test jumps (flight.js:1054-1057).
8. Optional: test buttons (index.html:275-280, or programmatically like places.js:80), missions, landmarks, footstep sound.
9. Keep SOIs apart (`domBody` takes the first hit) and stay within 8 satellites. Keep it inside 60,000 km of anywhere you want to see it from, or raise `FAR`. Prediction stops 80,000 km from Home and after 9 days.

### 11.2 Air on a satellite
Physics is Home-only in about 15 places (section 8, rows marked Home only) and `predict` line 30. Visuals: `hazeM` is hard-wired to Rust through uniforms that are easy to re-target. `updateLight` gives no ambient light, no star fading and no exposure change in another world's air. Side effect to undo: `b.atmo > 0` turns off the photoscanned boulders (models.js:134). Details in proposal 4.

### 11.3 Rings
Nothing exists. A ring is one transparent mesh; the pipeline copes (transparent, no depth write: the air pass and TAA then treat its pixels as sky). Custom shaders need the `logdepthbuf` chunks, as `MI`'s shader shows (flight.js:1010-1017). Details in proposal 2.

### 11.4 A moon of a moon
Not supported: `satPos` / `satVel` / `bodyState` put everything round Home, `domBody` is first-match, `predict` has one frame level, the map draws every orbit round Home, `transferTo` starts from Home orbit. It needs a `parent` field through all of those and a nested frame switch in `predict`. Large, and it touches the navigation code, which is the most fragile and most valuable code in the game.

### 11.5 A planet that orbits the sun, or a giant that Home orbits
- Sun-orbiting planet: no. The sun is a constant direction in every shader; there is no frame to put a second planet in.
- A giant that Home orbits: **the gravity model already allows it.** A heavy body on a circle round the origin plus the indirect term in `gravAt` is exactly the physics of a ship near a moon (Home) of a giant. What breaks is everything that assumes satellites are light: `b.soi` (would exceed its own orbit), `domBody` first-match, `satPhase` / `transferTo`, the 60,000 km far plane, `predict`'s 80,000 km and 9-day limits, the map's zoom. Also the giant's tide has to stay small at Frost's orbit (GM under about 10× Home's at 400,000 km). So: possible as a later, careful project; as a **visual-only** body it is easy now (proposal 8).

---

## 12. Art critique (what I saw)

All Medium, 1280x720, no ship in frame. For orbit views I applied the game's own exposure cap for the outside camera (1.4), since without a ship the code would use 11.

**Home**
- From 1200 km (`home-01-high-orbit.jpg`, `home-02-high-orbit-b.jpg`): reads as a toy globe. Clouds are flat pure white cut-outs with blocky edges; all their shading is clipped. Land is a saturated tan with soft green blobs and no relief. The air is a thin purple-pink rim. The sea glint is good.
- From 80 km (`home-04-low-orbit-80km.jpg`, `home-05-low-orbit-sunward.jpg`): smooth beige gradients, no mountains, no rivers, no texture between 300 m and 30 km. Cloud shadows on the sea and the glint are good. On Low (`x-05-home-low-orbit.jpg`) the softer shell clouds actually look better than Medium's white paint.
- Terminator from orbit (`home-07-night-limb.jpg`): beautiful. Blue limb, pink twilight on the clouds, sun star. **Do not break.**
- On foot: sunset over the western range (`home-14-sunset-west.jpg`) is the best picture in the game: long tree shadows, backlit peaks, lit cloud edges. **Do not break.** Day views (`home-10`, `home-11`, `home-12`) are pleasant but flat; there is a blue halo along the mountain silhouette; horizon clouds are an odd tan at 10 am. The open sea (`home-16`) is good, with a visible repeat in the wave pattern at mid distance.
- The summit landmark sits inside the cloud layer (2.7 km, clouds 1.5-4.3 km): `home-15-peak.jpg` is fog. The "better view from orbit" joke lands by accident.

**Moon**
- Far (`far-01-moon-from-home.jpg`, the impostor): good, crisp. Closer discs on terrain chunks (`moon-01-disc.jpg`): fine, a little lumpy at the limb.
- Low orbit (`moon-03-low-orbit.jpg`): craters are soft, evenly sized dimples in putty. Near the terminator with the 1.4 exposure cap it is murky (`moon-04-low-orbit-lowsun.jpg`).
- Surface: low sun is the strong look, Apollo-like, black shadows, sun star (`moon-07-surface-lowsun-b.jpg`). **Keep.** High sun is a flat grey plain with dark blot rocks. Texture smears on steep crater walls. Home in the sky is a small over-exposed blob (`x-03-earthrise-moon.jpg`): the Earthrise shot does not deliver.

**Rust**
- Disc (`rust-01-disc.jpg`, `rust-02-disc-b.jpg`): the best satellite from afar: dark provinces, bright basins, a polar cap. The dust halo is far too thick (50 km of haze on a 140 km world): it reads as a blur filter, not air.
- Low orbit (`rust-03-low-orbit.jpg`): mush. The canyon network is the advertised feature and I could not find it in any view. The polar cap with troughs and Home in the sky (`rust-04-low-orbit-lowsun.jpg`) is nice.
- Surface, low sun (`rust-06-surface-lowsun.jpg`, `rust-07-surface-lowsun-b.jpg`): evocative. Butterscotch sky, dunes, long shadows. **Keep.** High sun (`rust-05`): flat orange floor, grey-black rocks that do not belong, a dark olive sky with stars showing through it. On Low there is no dust pass at all: black sky, an orange Moon (`x-07-rust-surface.jpg`).

**Frost**
- Disc (`frost-01-disc.jpg`): a pleasant pale blue marble, low detail.
- Low orbit and from 50 m (`frost-04-low-orbit-lowsun.jpg`, `frost-08-surface-50m-up.jpg`): **the worst artefact in the game.** The "cracks" are thin dark closed loops, like marker-pen doodles or contour lines on snow. They are iso-lines of smooth noise, so they can only ever be wobbly loops.
- Surface (`frost-05`): an empty white plain under a black sky. The geyser field at low sun (`frost-10-geyser.jpg`) is lovely: sun glint on ice, a broad dark crack with a bright rim. **Keep the glint.**

**Ember**
- Disc (`ember-01-disc.jpg`): dark ball with orange dashes and yellow sulphur rings. Honest, has identity. The lava is low-resolution dashes and triangles because the mask is per vertex (`ember-03-low-orbit.jpg`).
- Night side from orbit (`ember-11-night-lava.jpg`): a black disc with one orange blob. This should be the money shot and is nothing.
- On foot (`ember-05`, `ember-06`, `ember-10-fire-rim.jpg`): **it is the Moon again.** Auto exposure lifts the black basalt to mid grey, so the one world that should be black and glowing is grey and matte. A distant lava river is the only colour.

**Pebble**
- With Home behind it (`pebble-01-disc.jpg`): charming, the most "wow" composition among the small worlds, though Home itself is blown out and blocky. Surface: soft clay slopes, few features, but the tight horizon and big Home carry it.

**Across all worlds**
1. A "blurred clay" look from orbit: nothing between the chunk grid and the 2-3 shader octaves. Relief only shows near the terminator.
2. Vertex-resolution masks (lava, cracks, crater rays) turn into blobs and dashes from afar.
3. Exposure: the 1.4 cap makes low-sun terrain murky from the chase camera; no cap on foot turns black ground grey.
4. Night sides are black; three of five worlds have nights of 19 hours to 7 days.
5. Every satellite except the Moon is a flat-colour ball in the map and a soft blob on approach.
6. Rocks are the same lumpy grey stone everywhere.
7. Sky: nothing but stars and a dot or two. No world has a "what is THAT" moment in its sky.

---

## 13. Test tools for planets

`node planets-tour.js <set or comma list of name prefixes> <low|med|high> <width> <height>` (in the scratchpad folder; needs `harness.js` beside it). Sets: `home`, `sats`, `far`, `x`, `all` (68 shots, about 12 minutes on Medium). It installs `window.__T` in the page and replaces `placeCamera`, so the whole frame loop runs with a free camera and no ship:
- `__T.hero(bodyIndex, radii, phase, roll, fov)`: whole disc; `phase` = angle from the sub-solar point.
- `__T.low(bodyIndex, altM, phase, roll, azimuthFromSun, pitchDown, fov)`: low orbit.
- `__T.tele(fromIndex, toIndex, fovDeg)`: long lens from one body to another.
- `__T.stand(bodyIndex, sunElevationRad, roll, azimuthFromSun, pitch, metresUp)`: on foot where the sun has that elevation; `__T.face(az, pitch)`.
- `__T.off()`: back to the game camera.
- It also wraps `updateLight` to apply the outside-camera exposure cap (set `__T.raw = true` to see the uncapped picture).
Each shot logs chunks, triangles, draw calls and terrain build time to `shots/tour.log`. `planets-checks.js` produced the cost table, the map pictures and the two bug confirmations.

For physics work on air (proposal 4), the regression set is: `H.launch` + guide to an 80 x 79 km orbit (must still take about 342 s of game time), `YE.TESTS.reentry()` and `chute()` stepped with `YE.FLIGHT.step`, and the Moon landing jump.

---

## 14. Proposals

Costs: CPU numbers are measured (pure JS is valid headless). GPU cost in milliseconds cannot be measured here (software GL); I give draw calls and per-pixel work instead.

### P1. Orbit look pass for every world (S to M; no new draw calls) · build this first
What the player gets: Home and the moons stop looking like smooth clay from orbit, which is the view of every flight.
- **Relief that reads from orbit.** In the terrain fragment shader, at the `#include <normal_fragment_maps>` hook (game.js:769), push the normal away from the body's up by a factor that grows with view distance: `up = normalize(normalMatrix * vBd); normal = normalize(up + (normal - up) * k)`, `k = 1 + 3 · smoothstep(4 km, 80 km, vd)` (per body through a uniform). Continuous across LOD seams because it depends only on distance; about 6 operations per pixel. Do **not** do it per vertex in `Node.build` (it would differ between neighbouring LOD levels and show as patchwork).
- **Scale-aware AO** in `Node.build` (834): the divisor `cell · 1.5` makes the valley darkening vanish on coarse chunks; use `min(cell, 300) · 1.5` with a wider clamp, so ranges and canyons darken from orbit. Zero frame cost.
- **Home palette** (`colorAt`, 153-180): more contrast between biomes; mountain belts coloured from the ridged term itself (recompute `ridged(x·7, …, 3 octaves)`; slope never triggers rock on coarse chunks); varied desert tones; continental shelves in `waterMat` (extend the depth tint from 30 m to about 250 m, game.js:798). Bump the Home far mottle (765-767) with two larger scales.
- **Clouds from orbit**: one uniform in `atmoM` that scales `cl.rgb` (game.js:388) down above about 60 km, so their shading survives instead of clipping. Must be 1 below 20 km: the sunset and site views do not change.
- **Ember**: lava mask per pixel in `GLSL_TDET` (707-709) so rivers are crisp and glow on the night side at any distance; keep the vertex weight as the Low fallback. A per-body exposure key (a uniform beside `eMax` in `brightM` / `compM`, set in `updateLight` from the nearest body) so basalt stays near-black on foot.
- **Frost**: replace the two iso-contour crack layers (704-706) with long, nearly straight lineae: ridged noise on a strongly stretched domain at 2-3 orientations. Same cost, no doodles.
- **Rust**: `HAZE` (397) to about `H 5000, top 30000`; raise the scattering so the midday sky is tan, not olive.
- Files: game.js only. Risk: low to medium; it is all tuning, so it needs before/after pictures of the keep-list (section 12). Bump `game.js?v=`.

### P2. Rings for Frost (S to M; 1 draw call, plus about 8 operations per Frost terrain pixel for the shadow)
What the player gets: the farthest world becomes the prize. A bright tilted ring from the approach, an arc across the black sky from the surface (which today is an empty white plain), a ring shadow line on the ice, and a mission to fly through the ring.
- New mesh: `RingGeometry(1.5 R, 2.6 R, 160, 1)` turned into the XZ plane, `ShaderMaterial` (transparent, `depthWrite: false`, double sided, `logdepthbuf` chunks), density from a 256x1 `DataTexture` (bands and a gap), lit by `SUN` with a back-lit term, Frost's shadow across it by a ray-sphere test.
- Tilt it about 25° from Frost's equator and keep it fixed in the inertial frame. Frost's landmarks are near its equator: an equatorial ring would be edge-on (invisible) from the geysers. Parent it to `FROST.group` and set `ring.quaternion = FROST.q⁻¹ · ringQ` each frame in a `FLIGHT.visuals` wrapper (the pattern every later file uses).
- Shadow on the ground: in `TERR_OBC` (satellite branch) intersect `p + mSun · t` with the ring plane and darken `gSunT` by the same density lookup; per-material uniforms `ringN`, `ringR`, `ringOn` (all satellites share the program, so the others pay one branch).
- Map: a flat ring mesh in `MAPV.scene`. Mission: `FLOG.ringCross` when the ship crosses the ring plane between the two radii; ice-grain ticks and sparkles through `sfx` and `puff`.
- Risk: low. Watch TAA ghosting on the ring (it is reprojected as sky) and sorting against the plume.

### P3. Real globes for every world, far and in the map (M; no frame cost)
What the player gets: Rust, Frost and Ember look like places in the map and through the approach, not flat balls and blobs; Ember's night side glows from afar.
- Generalise `MI` / `moonBake` / `moonFar` (flight.js:1005-1045) into a per-body record `b.far = {W, H, row, col, h, mesh, ready}` and a queue (navigation target first, then nearest). Sizes: Moon 1024x512 (as now), Rust and Ember 1024x512 (1.9 s and 1.2 s of CPU), Frost 512x256 (0.35 s). Skip Pebble's impostor (it is not a sphere); give it only a map texture.
- Put a lava mask in the colour texture's alpha and add emission in the impostor shader.
- `MAPV.sm[k]`: set `map` / `has` when the body's bake is ready (as line 119 does for the Moon) and add the slope map to the map `body()` shader for relief.
- Switch each body to its impostor beyond about 15 R (the Moon's 3000 km).
- Raise `FAR` to 2e8 (fixes bug 15.2).
- Risk: low to medium. The bake is background work at 1.5 ms per frame; keep one body baking at a time.

### P4. Air on other worlds, starting with Rust (M; touches the flight core)
What the player gets: a new kind of landing. Rust gets thin real air: aerobraking on arrival, a capsule can land on its parachute alone (about 6 m/s with `p0` .12 in 1.1 m/s² gravity), dust-pink sky on every graphics level. It is also the groundwork for any later thick-air world.
- Data: `RUST.atmo = 35000, p0: .12, pH: 6000` and `RUST.haze = {H, top, ext, alb}`.
- flight.js: `airAt(alt, b = PLANET)`; a helper `airBody(p)` = the dominant body if it has air, else Home; `rocketStep` 379, 383 (clamp the Isp blend), 391, 431; `debrisStep` 477-478; `relVel` 475; `guideDir` 467 and `guideOn` 471 from `b.atmo`; 570, 580, 623, 629; the "in orbit" thresholds (section 8).
- mission.js: `heatStep` 304; `predict` 30 (air entry for the frame body, with `.b`); 160, 173, 182. Also flight.js:910, station.js:141/217/229, extras.js:12, models.js:134 (keep boulders), 173-176 (wind).
- Visuals: make `hazeM` per body (set its five uniforms from the nearest body with `haze` in `render`, 634). In `updateLight` add sky ambient, star fading and exposure for a camera inside that air. For Low, add a cheap analytic tint for the haze body inside `atmoM` (which always runs) so the sky is not black.
- Risk: medium. With Home as the air body the numbers must be bit-for-bit what they are now: run the regression set in section 13.

### P5. Night sides you can play on (S)
What the player gets: landing at night on the Moon, Rust or Frost stops being a black screen.
- Home-shine: in `updateLight` (1245-1250), when the camera is near a satellite and the sun is below its horizon there, add ambient from the direction of Home, scaled by how much of Home is lit as seen from there and by `(R_home / distance)²`, cool blue. Also point the hemisphere light's "up" at the local vertical of the nearest body, not Home's.
- A small starlight floor on airless worlds.
- A lamp would need a light that exists from boot (adding a light later recompiles every material); leave it unless there is time.
- Risk: low. Check that the Moon's black day-side shadows stay black (the term must be zero when the sun is up).

### P6. Biomes you can read and sample (S; the hook for career science)
- `biomeAt(b, x, y, z) → {id, name}` beside `colorAt`, reusing its variables. Suggested sets: Home: Sea, Shallows, Beach, Desert, Grassland, Forest, Tundra, Ice cap, Mountains, Space Centre. Moon: Maria, Highlands, Big crater, Rays, Poles. Rust: Dunes, Canyon floor, Highlands, Basalt plains, Polar cap. Frost: Ice plains, Lineae, Chaos, Dust patches, Geyser field. Ember: Lava plains, Ash heights, Sulphur fields, Fire Mountain, Lava. Pebble: The Lump, Crater, Boulder field.
- Show it in `#hLoc` on foot (game.js:1274) and in the landing hint and flight report. F on foot takes a sample: `SCI.done['ground:' + body + ':' + id]` in the existing `ye-sci` store, 10 points the first time (the lab already works this way, inside.js:168).
- Evaluated a few times a second: no frame cost. Risk: low. The career work decides what science buys.

### P7. Cheaper terrain builds on the moons (S; a lag fix that belongs to planets)
- In `Node.build`, skip the horizon maps (and the 8-cell margin) on the 3 finest levels on Medium/High, where the real shadow map covers the ground anyway; write the constant -.3 into `hz0/hz1`. That removes half the `heightAt` calls for the chunks that are built most.
- Or keep them everywhere and cut the margin to 4 cells.
- Expect the Moon's 8-9 ms per chunk to drop to about 5. On Low there is no shadow map, so keep the horizon maps there or the near shadows vanish.
- Risk: low; compare `moon-07-surface-lowsun-b.jpg` before and after.

### P8. A giant in the sky (S to M; 2 draw calls) · optional, and a tease
What the player gets: a huge ringed planet hanging over the pad at dusk and behind every moon. It answers "nothing is ever big in the sky".
- Visual only: a sphere and a ring at a fixed inertial direction, placed each frame at camera + direction × (just inside `FAR`) and scaled to a fixed angular size (8-10°), banded shader lit by `SUN` at a fixed phase. Because it has depth, the air pass washes it out by day like a daytime moon, clouds cover it, and the sun flare is blocked by it.
- It is not in `SATS`: no gravity, no map entry, cannot be visited. Say so in the game ("too far, for now"), or players will try.
- Making it real later is the project in 11.5.

### P9. Per-world ground scatter (M)
Generalise `moonRocks` to a per-body set `b.scat = {geo, mat, density, big}`: blue ice shards on Frost, black spires and small glowing vents on Ember, flat slabs on Rust, house-size boulders on Pebble. Same grid and hash, one extra instanced mesh. Also fixes "the same grey stone everywhere".

### P10. Events: aurora (S), eclipse (M)
- Aurora: two additive curtain strips at 68-78° latitude over Home, visible on the night side from orbit. A reward for the polar-orbit mission. 2 draw calls.
- Eclipse: needs the constants changed so one can happen (put `SUN` in the Moon's orbital plane by tuning `MOON.lan` and lowering `SUN.y`), then darkening in `sunTrans`, `sunColour`, the cloud pass and the sky pass, and a "Next eclipse" entry in `warpTargets`. A 12-minute totality at the Space Centre every few days would be memorable, but it touches five shaders.

### What I would build
P1, P2, P3, P5, P6 and P7 with one engineer; add P4 with a second. P8 only if the lead accepts an unreachable body. Not this round: a new landable world, a moon of a moon, a reachable giant.

---

## 15. Bugs found on the way

1. **Tab to the Moon in the map throws** (confirmed in the harness): `mission.js:104` calls `fb.desc.split(':')` and `MOON` has no `desc`. The target is set but the hint never shows and the rest of that key handler is skipped. Fix: give `MOON` a `desc`.
2. **Worlds more than 60,000 km from the camera are not drawn** (confirmed): `FAR = 6e7`. Frost and Ember were 71,480 km apart at t = 0.
3. Map path colour is wrong inside Rust's pull and undefined inside Frost's, Ember's and Pebble's (`cols` defined at mission.js:148, used as `cols[f]` at 151). Read from the code, not seen.
4. The summit cairn is inside the cloud layer and can be fogged in.
5. The hemisphere light's "up" is Home-relative, so on a moon's near side sky and ground colours are swapped (invisible today at intensity .001; matters for P5).
6. Stars stay at full brightness in Rust's daytime sky.

---

## 16. Not verified

Second pass (same day): re-read against the code and nine of the pictures. The body table, `bodyState`, `FAR`, the `heightAt` dispatch, the material loop, `airAt`, `gravAt` / `domBody`, `predict`, `Node.build`'s margin, `updateTerrain`'s "at least one" loop, `MI` and the Tab bug all match. Six line citations in mission.js were off by a few lines and are corrected above (map spheres 83, air entry 30, in-orbit test 173, path colours 148/151). The art critique matched every picture checked.

- Any GPU frame time. Software GL here says nothing about a laptop GPU; the cost notes above are structural.
- The photoscanned boulders (`?noprops` was on for every picture).
- The geysers' ice spray and other particles in motion (stills only).
- High graphics (all pictures are Medium or Low).
- That the sums in 11.5 (tide, Hill sphere) hold up in play; they are estimates.
- The chute-only landing speed on Rust in P4 is a hand calculation.
