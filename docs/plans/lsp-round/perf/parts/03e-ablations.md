### 3.5 What each piece costs: ablations (proxy; % change of the pass named, cpu / wall)

`p11-cpu.js ... abl`: switch one thing off (or patch one shader), measure the same pass before, during and after. Medium, spawn view, main pass, unless the row says otherwise. Base main pass ~5000 cpu-ms. Changes inside +-5% are noise.

| Change | cpu | wall | Meaning |
|---|---|---|---|
| **What is in the picture** | | | |
| all terrain (and sea) hidden | -68% | -64% | terrain is two thirds of the main pass |
| terrain fragment shader -> vertex colour only (same triangles, varyings, vertex shader, depth write) | -62% | -62% | **nearly all of it is per-pixel work**; terrain geometry is ~5% |
| every lit material -> one unlit colour (same triangles) | -74% | -72% | shading is 3/4 of the pass, triangle throughput 1/4 |
| whole space centre hidden (buildings, grounds, town, forest) | -33% | -34% | |
| forest and plants hidden | -21% | -22% | |
| forest -> unlit material (same triangles) | +2% | +2% | the forest's cost is triangles, not shading |
| sea meshes hidden / sea shader -> constant | +4% / +6% | | no sea in this view |
| every other terrain chunk hidden | -33% | -32% | sanity check: half the terrain = half its cost |
| **Hidden work** (`p13-hidden.js`) | | | |
| skirts off (6144 of 7680 indices drawn) | -38% | | see 3.6; -43% east, -49% west, -44% hangar, -29% at 2 km |
| sea floor under deep water hidden | -11% | -14% | -46% at 2 km up, -43% in orbit |
| horizon cull by the chunk's own height | -9% | | 244 chunks; mostly a draw-call saving |
| all three | -38% | | -48% at 2 km |
| **Terrain shader parts** | | | |
| all 12 near texture taps off | -38% | -34% | |
| 8 colour taps off (normal maps kept) | -32% | -32% | |
| 4 normal-map taps off | -4% | -5% | |
| 64 m second-scale tap dropped (4 taps) | -13% | -13% | |
| anisotropy 8 -> 1 on the ground textures | -34% | -35% | almost the whole texture cost is the filtering |
| **taps only for materials with weight over 1%** | **-26%** | **-27%** | the proposed change (6.3), same picture |
| per-pixel sun transmittance (6-step march) -> constant | -5% | -5% | upper bound for a LUT or a per-vertex version |
| cloud shadow lookup off | -4% | -4% | |
| far-field noise off | -2% | -3% | |
| per-pixel relief `tDetail` + bump off | 0% | -18% | noisy pair; small |
| **Lighting** | | | |
| branch around lights whose colour is zero | +4% | +2% | no gain |
| the three zero-intensity lights removed (shaders recompiled) | +4% | +2% | no gain |
| sun shadows off (cast and receive) | -3% | -3% | receiving shadows is cheap |
| PCFSoft -> PCF | -4% | -6% | inside the noise |
| sky reflections off (`scene.environment = null`) | -17% | -14% | cube-UV lookups; the proxy overstates branchy maths |
| **Shadow maps** (main + shadow maps, ~5250) | | | |
| terrain casts nothing | -2% | -1% | |
| flat and underwater chunks cast nothing (all 318 terrain casters here are flat) | -5% | -5% | same thing as the row above here; the two bracket the noise |
| site casts nothing | -2% | +1% | |
| **Other passes** (% of that pass) | | | |
| atmosphere: steps 10 -> 5 | -25% | -25% | half the pass is fixed cost |
| atmosphere: sun march 4 steps -> 1 (what a LUT tap would leave) | -16% | -18% | -6% in orbit |
| atmosphere: no march for view rays under 60 m, pilot seat | -31% | -29% | |
| composite: 25 sun-visibility taps per pixel -> 1 | -54% | -50% | |
| clouds, overcast, looking up: steps 40 -> 20 | -26% | -25% | |
| clouds: light march 5 -> 2 steps | -21% | -15% | |
| clouds: 8-step sun transmittance -> constant | -1% | | |
| clouds: clear sky instead of overcast | **+197%** | +195% | an empty sky is the march's worst case: it never exits early (game.js:494) |
| **Other scenes, main pass** | | | |
| 80 km orbit: terrain hidden | -87% | -83% | |
| 80 km orbit: terrain fragment shader -> vertex colour | -50% | -48% | |
| 80 km orbit: sea shader -> constant | -21% | -22% | |
| 80 km orbit: sea floor under deep water hidden | -43% | -41% | 102 of 176 chunks |
| pilot seat on the pad (cabin view): terrain hidden | -79% | -78% | the cabin frame costs as much as standing outside (5910 vs 6050), for a view that is mostly cabin wall |

### 3.6 Hidden terrain: fragments shaded per screen pixel (exact)

`p13-hidden.js`. "Shaded today" = every rasterised terrain fragment (depth test off; with `gl_FragDepth` written that is what the GPU shades). "Covered" = share of screen pixels with at least one terrain fragment. H = horizon cull by chunk height, D = no floor under deep water, S = no skirts.

| View | covered | shaded today | H | D | S | H+D | H+D+S | if early-Z worked (today's draw order) | main calls today -> H+D | main cpu today -> H+D+S |
|---|---|---|---|---|---|---|---|---|---|---|
| spawn view | 0.42 | 1.43 | 1.23 | 1.15 | 0.45 | 1.15 | 0.44 | 0.44 | 615 -> 420 | 5000 -> 3100 |
| looking east to the pads | 0.50 | 1.62 | 1.43 | 1.34 | 0.52 | 1.31 | 0.50 | 0.54 | 670 -> 462 | 4305 -> 2230 |
| looking west to the mountains | 0.62 | 2.12 | 1.92 | 1.87 | 0.75 | 1.87 | 0.73 | 0.67 | 525 -> 348 | 4830 -> 2150 |
| inside the hangar | 0.47 | 1.48 | 1.28 | 1.20 | 0.50 | 1.19 | 0.49 | 0.50 | 600 -> 405 | 4850 -> 2725 |
| 2 km up, chase view | 0.45 | 0.83 | 0.74 | 0.34 | 0.48 | 0.33 | 0.27 | 0.47 | 497 -> 339 | 1890 -> 985 |

- On foot the terrain is shaded 3.2-3.4 times per pixel it covers. Remove the skirts and that is 1.04-1.2: **the skirts are the overdraw**.
- At 2 km the sea floor is the bigger half (0.83 -> 0.34).
- The rest of the scene ("other": buildings, interior, rocket) is 4.0 fragments per pixel at the spawn view and 8.0 inside the hangar (26 layers at worst); early-Z in today's order would only bring those to 3.3 and 7.5, because the order is by material, not by depth, and many are see-through.
- Indoors (`p14-indoor.js`): see 3.6b.
