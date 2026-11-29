## 5. Waste and bugs found (work that buys no pixels)

Ordered by how much they cost. "Main pass" = pass 1 in 2.2, which is 82-88% of the frame on foot.

### 5.1 One glass material makes three.js draw the whole scene twice (props on = the real game)

- `polyhaven/portable_generator` has a material `portable_generator_glass` with `transmission: 1` (GLTF `KHR_materials_transmission`; MeshPhysicalMaterial). Three placed: by the pads and in the workshop (models.js `siteProps`). It is the only transmissive material in the game (`p12-props.js` census).
- Whenever one of its meshes is inside the camera frustum (no occlusion test: behind a wall counts), three r170's `renderTransmissionPass` (minified `Gt`) draws **every opaque object a second time** into a viewport-sized HalfFloat target with **4x MSAA**, then builds its full mip chain, every frame, and only then draws the frame proper.
- Measured, Medium, 800x450: spawn view main pass 1336 calls / 2.98 M triangles / 18540 proxy-cpu with it; 752 / 1.53 M / 5235 with `transmission = 0` on that one material (**-72%**, -584 draw calls). Pad chase view: 1681 calls / 17695 -> 956 / 4655 (-74%). Inside the hangar looking at the stand the generator is out of view and nothing changes (644 calls either way), which is why the cost comes and goes as you turn your head.
- The software rasteriser overstates the MSAA part (it pays 4x; a GPU pays extra bandwidth, resolve and mips instead). The doubled draw calls, triangles and shaded pixels are exact.

### 5.2 Terrain skirts: two thirds of all terrain shading is spent on walls nobody can see

- Every chunk hangs a skirt `max(2 m, 2% of the chunk size)` below each edge (game.js:851), drawn in both windings (game.js:681). From eye height the camera-facing copy of a skirt is far larger on screen than the ground it belongs to: a 42 m chunk 100 m away shows 0.4° of ground and 1.1° of skirt; at 1 km the ratio is 12:1. The skirts sit under the ground, so the depth test throws their pixels away, but only **after** the full terrain shader has run (5.3).
- Measured (`p13-hidden.js`, exact): terrain fragments shaded per screen pixel, today vs with no skirts: spawn view 1.43 -> 0.45 (terrain covers 0.42 of the screen), looking east 1.62 -> 0.52, looking west at the mountains 2.12 -> 0.75, inside the hangar 1.48 -> 0.50, 2 km up 0.83 -> 0.48.
- Proxy cost of the main pass with skirts off: **-38% (spawn), -43% (east), -49% (west), -44% (hangar), -29% (2 km up)**. About four fifths of that is pixel work (the skirts are also 20% of terrain triangles).
- Skirts are only needed where two neighbouring chunks of different detail leave a crack, and only their outward face can ever show. See 6.2 for the fix that keeps them.

### 5.3 The log depth buffer switches early-Z off for the whole game

- `new THREE.WebGLRenderer({logarithmicDepthBuffer: true})` (game.js:227). In three r170 that makes every material write `gl_FragDepth` (confirmed: 104 of the 106 compiled programs contain the write; the other two are the sky background and a blur). A shader that writes depth cannot be depth-tested before it runs, so **every rasterised fragment is fully shaded**, hidden or not, and front-to-back sorting buys nothing.
- That is why 5.2, 5.4 and "terrain behind the hangar wall" cost what they do. Inside the hangar terrain is shaded on 47% of the screen while almost none of it is visible, and the interior itself averages 8 layers per pixel (26 at worst: light-shaft cones, trusses, racks).
- three also sorts opaque objects by material id before depth (terrain first, buildings later), so even with early-Z the order would be poor.
- Not proposed for this round (6.12): fixing 5.2 and 5.4 removes most hidden terrain outdoors without touching the depth buffer.

### 5.4 The sea is shaded twice, and its floor is tessellated like land

- A chunk gets a water mesh when its lowest point is under 4 m (game.js:860) and always keeps its terrain mesh. Under open ocean the floor is drawn with the full terrain shader, then the water (opacity .97) with the full water shader on top.
- Census (`p10-misc.js`): chunks whose **highest** point is more than 10 m under water: 328 of 842 shown at the space centre (113 of the 278 in view), 339 of 500 at 2 km up (119 of 157 in view = 76% of the terrain triangles in view), 102 of 176 in orbit (26 of 49 in view).
- Hiding those floors: main pass proxy **-46% at 2 km up**, -11 to -14% at the spawn view (looking inland), terrain fragments per pixel 0.83 -> 0.34 at 2 km.
- The quadtree also keeps splitting over open ocean down to the finest level near the coast, building and drawing 2560 + 512 triangles per chunk for a flat blue surface.

### 5.5 Four ground textures are sampled at every pixel, whatever their weight, with 8x anisotropic filtering

- `tdet()` x 4 materials x 2 scales + 4 normal maps = 12 taps (game.js:760-772), all `anisotropy = 8` (game.js:235), on ground seen at grazing angles (the worst case for anisotropic filtering: up to 8 trilinear probes per tap). Most pixels have one or two materials with any weight.
- Measured on the main pass, spawn view: all 12 taps off -38%; colour taps off -32%; normal taps off -4%; the 64 m second-scale tap off -13%; **anisotropy 8 -> 1: -34%**; **sampling only materials with weight over 1% (same picture): -26%**.
- The software rasteriser pays the full 8 probes; hardware is adaptive, but 12 anisotropic taps per pixel at 2 M pixels is a real load on a laptop GPU too. The direction is safe to trust; the size has to be read off the overlay.

### 5.6 Nothing ever stops drawing

- The main menu draws the spawn view behind the card: exactly the on-foot frame (1091 calls, 2.19 M triangles), the heaviest in the game, at full rate while the player types a name.
- Paused (`G.paused`): `dt = 0`, world frozen, and the identical frame is rendered again every refresh (measured: same cost as unpaused).
- No frame cap: a 120/144 Hz laptop panel renders 2-2.4x the frames of a 60 Hz one.
- The builder and the map do stop the world render (build.js:325, mission.js:190). Good; do not regress that.

### 5.7 Horizon cull keeps a 9 km allowance for every chunk

- `updateTree` (game.js:911-912) hides a node only when it is beyond the horizon of a 9 km mountain. On foot that keeps every chunk out to ~104 km although flat ground and sea beyond ~1.4 km (plus the chunk's own height) are below the horizon.
- With the chunk's own highest point instead: 244 of 842 chunks culled on foot (main pass 615 -> 455 calls, -0.25 M triangles), 91 of 500 at 2 km. Exact same picture (the mountains to the west stay). Those chunks would also never be built (boot is 72% chunk building, 5.11).

### 5.8 Shadow maps: casters that cast nothing, updates that light nothing

- At the space centre all 318 terrain casters have a height range under 2% of their size: flat ground, which cannot shadow anything. They are ~214 draws / ~0.55 M triangles of the 459 / 0.87 M drawn into the 1024² map every second frame on Medium.
- The map is redrawn when the sun is below the horizon (sun colour clamped to 0.002, game.js:1236) and in the planet's shadow.
- In flight on High the far map (+-3 km, 3 m per texel) still draws the forest at full detail (118 calls, 0.49 M triangles at 2 km up) for shadows smaller than a texel.
- Rocket: ~130 casters, drawn into each cascade (266 calls on High) even when it stands on the pad out of view.
- Proxy says the whole shadow pass is 5-10% of the frame on Medium and 14-18% on High; it is vertex-bound, so a real GPU likely cares less. Cheap to fix all the same.

### 5.9 Background jobs overrun their budgets or run for nobody

- `moonBake(1.5)` (flight.js:1028): budget checked per row, a row is 1024 samples = 4.2-4.9 ms here. Every frame for the first ~512 frames after boot (menu and pause included).
- `mapBuild(1)` (world.js:434): 2.3 ms every 3rd frame until 256 rows are done.
- `updateScreens` (flight.js:960-964): 6 of the 8 live screens redrawn in one frame every 0.35 s whenever you are within 120 m of mission control (the spawn point is 85 m away) or seated in the cabin: +4.6 ms of JS (the ground-track map alone 3.9 ms: 8192 `fillRect` calls for the night side) plus 6 canvas uploads with mipmaps (one 1024x512, five 512x256). Nobody is looking at those screens from the car park.
- Sky reflections (`updateEnv`): every 3 s, 32 extra draws, a new render target, and +9-17% on that frame in the proxy, even when the sun and the camera have not moved.

### 5.10 Low is not low

- Same canvas size, spawn view, proxy cpu per frame: Low 5490, Medium 6050 (-9%). The main pass is the same size on both (4840 vs 4935-5595).
- Low keeps the full terrain shader core (all 8 colour taps with 8x filtering, sun march, far noise), the same forest (flora plants 3200 + 1800 trees at every level), the same chunk count, and adds two cloud shell spheres with a 27-noise-lookup shader.
- What Low really buys on a laptop is the render scale (1x CSS pixels instead of 1.25x): 36% fewer pixels on a 125%-scaled 1080p screen, nothing on a 100% screen.

### 5.11 Chunk building is the hitch source, and it is all noise maths

- Home 3.2 ms per chunk (noise 75%: `noise3` + `hsh` + `fbm`), airless worlds 9.0 ms (heights on a 49x49 grid with craters 5.4 ms, `colorAt`/`mareAt` 2.0 ms, horizon scan 1.4 ms), worst single chunk 26.6 ms. `updateTerrain` always builds at least one per frame when any is wanted.
- Arriving at the Moon: 27% of frames over 8 ms of terrain work for 20 s; landing approach 18%; stepping out 68% for 7 s. Launch: 10% of frames in the first 20 s. Warp x10 in orbit: 8.5%.
- 289 of the 1514 `heightAt` calls of a Home chunk are the water grid re-sampling points the terrain grid already has (game.js:862).
- `free()` throws geometry away at once and there is no hysteresis on the split distance, so hovering at a boundary or coming back rebuilds: 562 frees against 218 builds in the first 20 s of a launch.
- Boot: 6.0 s to the menu here, 4.3 s of it (72%) is the synchronous prebuild of ~1300 chunks (game.js:1347).

### 5.12 Smaller ones

- `compM` computes the sun's visibility with 25 depth taps **per pixel** (game.js:529) although the result is one number per frame; runs whenever the sun is in the front hemisphere, on screen or not. -54% of that pass with one tap.
- `atmoM` marches `steps` x 4 samples for view rays of any length (game.js:389): a wall 3 m away, the cabin, the rocket in close-up.
- The cloud pass and its two blurs run in full within 20,000 km of Home (game.js:626), which includes the Moon's surface, where Home is a 6° disc.
- `sunL2` (intensity 0) and two point lights at intensity 0 are evaluated in every lit pixel. Measured: no gain from skipping them (+-4%, inside the noise). Listed so nobody spends time there.
- Props: 100 placements = 720 meshes, never merged (they would be 198 draws merged per material; the six floodlights are 450 meshes with 2 materials), and every one of them casts shadows (+720 shadow draws when in range).
- 24 shader programs are compiled on first use after the 106 at the start (mission control 6, boarding the cabin 6, chase view 2, parachute 2, explosion 2, Moon walk 2, ...). On Windows (ANGLE/D3D) a program compile can take 50-300 ms; here it showed as +1.0 s on the first mission-control frame.
- `c.bInv` allocates a Matrix4 every frame (game.js:628); `updateLight` allocates ~10 small objects per frame (game.js:1238-1262). Harmless (see 3.8).
