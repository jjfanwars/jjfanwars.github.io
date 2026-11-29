## 2. Anatomy of one frame

Line numbers are for the repo at commit `4a75adc` (29 Nov 2026). All files are in `space/`.

### 2.1 `frame(ts)` (game.js:1281-1307), in order

| Step | Code | Notes |
|---|---|---|
| clock | game.js:1283 | `rdt = min(.05, real dt)`: under 20 fps the game runs in slow motion. `fps = lerp(fps, 1/rdt, .05)`: this average can never read below 20. `dt = 0` when `G.paused`. |
| bodies | game.js:1286 | `bodyState` for 6 bodies. |
| player | game.js:1287 | `stepPlayer` in 20 ms substeps, on foot only. |
| flight | game.js:1288 | `FLIGHT.step(dt)` (flight.js:1088; wrapped by station.js, polish.js). |
| camera | game.js:1289 | `FLIGHT.camera` or `placeCamera` (game.js:1213). Sets `G.O` (camera position, inertial). |
| groups | game.js:1290 | every body group moved to `b.c - G.O` (floating origin). |
| visuals | game.js:1291 | `FLIGHT.visuals(dt)` = flight.js:1090 under 12 wrappers: mission.js:354 (misPoll), extras.js:113, world.js:412 and :434, nav.js:250, station.js:305, places.js:99, net.js:324, inside.js:199, flow.js:89, models.js:189, polish.js:82. It also runs the background bakes: `moonFar` -> `moonBake(1.5)` (flight.js:1044, 1028), `mapBuild(1)` every 3rd frame (world.js:434), `updateScreens` (flight.js:960), `worldCull` 4x a second (world.js:414). |
| sky bake | game.js:1292 | `G.skyBake` (game.js:325): one cube face per frame for the first 6 frames. |
| terrain | game.js:1293 | `updateTerrain(HI() ? 4 : 3)` (game.js:925) then `moonRocks()` (game.js:1318). |
| light | game.js:1294 | `updateLight` (game.js:1235): sun colour (16-step CPU march), shadow cameras texel-snapped, ambient, exposure cap, `updateEnv` (PMREM, every 3 s of game time, game.js:341). |
| HUD | game.js:1295 | `FLIGHT.hud(dt)` in the rocket, else `updateHud` (5x a second). |
| governor | game.js:1296-1305 | every 2 s of unpaused time, not in the map. See 2.4. |
| draw | game.js:1306 | `render(rdt)`. Wrapped: inside.js:207 (exposure in stations) -> build.js:325 (returns at once while the builder is open) -> mission.js:190 (map view draws `mapRender` instead of the world) -> game.js:618. |

There is no early-out anywhere in this chain for "nothing changed": a paused game, the main menu and a still camera all pay the full frame.

### 2.2 `render(dt)` (game.js:618-655): every pass

Sizes: `w x h` = canvas pixels = CSS size x `basePR() * G.rs` (game.js:594-597). `basePR` in Auto: High `min(dpr, 1.5)`, Medium `min(dpr, 1.25)`, Low `1`. Fixed choices 75% / 100% / Native. All colour targets are HalfFloat unless noted. Made in `setupPost` (game.js:596-615), which disposes and recreates every target (and both shadow maps) each time it runs.

| # | Pass | Line | Target, size | Runs when | Per-pixel work | Low | Medium (and High when `G.lite`) | High |
|---|---|---|---|---|---|---|---|---|
| 0a | near shadow map (`sunL`, +-260 m, depth 1200 m) | 619, three | 1024² / 1024² / 2048², RGBA depth packing | every 2nd frame (`G.frameN % 2`), `RND.shadowMap.enabled = HI()` | depth only, all casters in the box | off | 1024² | 2048² |
| 0b | far shadow map (`sunL2`, +-3 km, depth 9 km) | 619 | 2048² | every 4th frame, `SET.gfx === 'high' && !LITE()` | depth only | off | off | on |
| 1 | main scene | 623 | `POST.main` w x h + depth texture (UnsignedInt), no MSAA | always | all materials write `gl_FragDepth` (log depth, see 5.2); terrain shader see 4.2; shadows = PCFSoft, 16 taps per cascade (three-r170 `SHADOWMAP_TYPE_PCF_SOFT`) | yes | yes | yes |
| 1b | transmission pre-pass (three.js internal) | three-r170 `Gt` | viewport size, **4x MSAA**, HalfFloat, full mip chain | whenever a material with `transmission > 0` is in the frustum (some GLTF props; see 5.1) | the whole opaque scene drawn again | yes | yes | yes |
| 2 | SSAO `ssaoM` | 354, 624 | `POST.ao` w/2 x h/2, RGBA8 | `HI() && !LITE()` | 3 + 12 depth taps (1 tap and out beyond 220 m) | off | off | on |
| 3 | weather map `weatherM` | 434, 625 | `WX.rt` 2048x1024 RGBA8 | once (first frame) | 20-step cyclone loop + 26 noise octaves | once | once | once |
| 4 | clouds `cloudM` | 469, 626-628 | `POST.cl` 0.5w x 0.5h (0.6 on High non-lite) | `HI()` and camera under 20,000 km from Home's surface (**this is true on the Moon**: orbit radius 12,000 km) | up to `steps` x (weather 1-5 taps + 1 3D tap, density 1-4 3D taps, 5-step light march of 1-3 3D taps each); pixels whose ray misses the layer or hits the ground first leave early; + one 8-step sun transmittance | shell meshes instead (game.js:880) | 40 steps | 64 steps |
| 5 | cloud blur x2 `cloudBlurM` | 507, 629 | `POST.cl2`, `POST.cl` | with 4 | 5 taps each | off | on | on |
| 6 | atmosphere `atmoM` | 367, 631-633 | `POST.sky` w x h | **always, every level, every world** | `steps` x (2 exp + ozone + planet-shadow test + 4-step sun march with 2 exp + ozone each) = 8/10/14 x 4; split in two halves around the cloud layer where a cloud is in front; 4 AO taps on High; sun disc | 8 steps | 10 steps | 14 steps |
| 7 | Rust dust `hazeM` | 398, 634-635 | `POST.hz` w x h (swapped with `POST.sky`) | `HI()` and camera within 12 Rust radii | 10 x (1 exp + 3-step sun march) | off | on | on |
| 8 | luminance `lumM`, average `avgM` | 509-511, 637-638 | 16x8 Float, 1x1 Float | always | 16 taps; 128 taps | yes | yes | yes |
| 9 | god rays `raysM` + 4 blurs | 540, 642-645 | `POST.r`, `POST.b` w/4 x h/4 | sun in front and near the screen, `HI() && !LITE()` | 56 steps x 2 taps | off | off | on |
| 10 | bloom: bright, 2 blurs (1/4), down, 4 blurs (1/16) | 514-518, 647-650 | `POST.a/b` w/4, `POST.c/d` w/16 | always | 2-5 taps | yes | yes | yes |
| 11 | composite `compM` | 520, 651-652 | `POST.ldr` w x h RGBA8 | always | 3-4 taps, exposure, ACES, gamma, vignette, dither; when the sun is in the front hemisphere (on screen or not): **25 depth taps per pixel** for one screen-wide number (sun visibility) + flare maths | yes | yes | yes |
| 12a | FXAA `fxaaM` | 549, 653 | screen | Low, or `SET.aa !== 'taa'` | 9 taps | yes | optional | optional |
| 12b | TAA `taaM` + sharpen `sharpM` | 561, 585, 656-674 | `POST.hA/hB` w x h, then screen | `TAA.on()`: Medium/High with `SET.aa` taa | 9 + 1 + 5 taps; 5 taps | off | on | on |
| - | sky reflections `updateEnv` | 341-347 | new PMREM cube-UV target each time | every 3 s of game time, all levels | `envScene` (10-step scatter per pixel) x 6 faces + blur chain; `scene.environment` swapped | yes | yes | yes |
| - | star map `bakeSky` | 281-329 | cube 2048 (Low 1024) HalfFloat + mips | first 6 frames, 1 face each | heavy noise shader, one-off | yes | yes | yes |

What the graphics level changes, in full (grep `HI()`, `LITE()`, `SET.gfx`): render scale cap (594), cloud buffer scale and step count (604, 612), atmosphere steps (612), SSAO (612, 624), shadows on/off and size (614), far cascade (614, 619), volumetric clouds vs shell meshes (626, 1258), Rust haze (634), god rays (642), TAA (590), terrain shader uniforms `hiQ` (4 normal-map taps), `tOct` (0 / 2 / 3 noise octaves) and `CLOUDU.cOn` (cloud shadows) (754, 1261), star cube size (322), building normal maps (947), tree count at build time 700 / 1500 (1154; world.js `flora` then plants its own 3200 + 1800 at every level), GLTF props with `min: 1` skipped on Low (models.js:28), boulders 10 vs 26 per kind on Low (models.js rocks).

What it does NOT change: the terrain triangle budget and LOD rule, the terrain shader's lighting core (4 analytic lights, sky light, reflections, 8 colour taps, far-field noise, per-pixel sun transmittance), the site and forest geometry, the atmosphere pass (8 vs 10 steps), bloom, eye adaptation, composite. Low even adds work in the main pass: two cloud shell spheres (130k triangles, a procedural shader with 9 noise lookups per pixel, twice, plus an 8-step loop).

### 2.3 Lights in the main scene (they set the cost of every lit pixel)

| Light | Where | State |
|---|---|---|
| `sunL` DirectionalLight | game.js:240 | intensity 3.4, casts the near shadow map on Medium/High |
| `sunL2` DirectionalLight | game.js:242 | **intensity 0 at all times**; exists only so three makes its shadow map (High). Still counted: `NUM_DIR_LIGHTS = 2`, so every lit pixel runs the full BRDF for it and adds zero |
| `amb` HemisphereLight | game.js:244 | on |
| `flameL` PointLight | flight.js:318 | intensity 0 unless an engine burns; always in the scene so adding it later does not recompile every material |
| `cabL` PointLight | flight.js:897 | intensity 0 unless you are in the cabin |
| `scene.environment` | game.js:346 | PMREM sky, sampled by every standard material (IBL diffuse + specular) |

So a standard-material pixel (terrain, water, buildings, trees, rocket) evaluates 2 directional + 2 point lights + hemisphere + IBL + a 16-tap shadow lookup (32 near the cascade edge on High). On foot in daylight, 3 of the 4 analytic lights contribute nothing. Measured in 3.5.

### 2.4 The governor (game.js:1296-1305)

- Runs every 2 s (`G.rsT`), only when `G.on && !MAPV.on`. Input: the smoothed `fps` only.
- `fps < 40`: High goes lite first (`G.lite`), then render scale `G.rs` drops 0.1 per check down to `rsMin` (Auto only: 1/basePR on HiDPI but not under 0.7; 0.8 on 1x screens; 0.7 on Low); after two more slow checks, and only if the player never picked a level (`SET.pick`), the level steps down for good (High -> Medium -> Low).
- `fps > 56`: scale climbs 0.1 per check, then lite is switched off.
- Every change calls `setupPost()`: all render targets and shadow maps are thrown away and rebuilt, TAA history and eye adaptation restart. That is a visible hitch plus a flash of un-antialiased image.
- Nothing is remembered: `G.rs` and `G.lite` start at 1 / off on every load, on every `setGfx`, and are shared by all scenes. A session on a slow laptop starts with 4-10 s of slow frames while it steps down, climbs again in orbit (light scene), and is too high again on the next landing (heavy scene).
- It cannot tell a GPU-bound frame from a CPU-bound one (draw calls, chunk builds), so it lowers resolution for hitches that resolution does not fix.
