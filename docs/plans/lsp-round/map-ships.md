# Lucas Space Program: ship customisation map (understand phase, 29 Nov 2026)

Scope: everything that defines, draws, simulates, edits, saves and syncs a ship design. Line numbers are for the repo as it stands today (`/home/user/jjfanwars.github.io/space/`). All files are classic scripts sharing globals; lines are long one-liners (never add `//` mid-line).

Test scripts and pictures from this pass: `/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/ships/` (`bld1.js` .. `bld4.js`, `perf1.js`, `out/*.jpg`).

Contents
1. Bugs found (verified in the harness)
2. Data shapes (PARTS, RADIAL, CAPSULE, MODULES, presets, paint, a design)
3. Layout: how parts become stages (`shipLayout`, `sideStage`)
4. Meshes
5. Physics that reads stage data
6. Builder (build.js) and what wraps it
7. Saves and multiplayer: what must stay compatible
8. The capsule and cabin: what is fixed and what that forbids
9. What a player cannot customise today (feasibility table)
10. Recommended package, with exact data shapes
11. How to test ship work headless
12. Notes-file corrections

---

## 1. Bugs found (all reproduced headless; no repo edits)

| # | Bug | Evidence | Fix size |
|---|---|---|---|
| B1 | **Paint never reaches the real rocket.** `world.js:399` wraps `shipApply` as `function (parts, name) { a0(parts, name); hangarRocket(); }` and drops the third argument (`paint`). Every caller after world.js loads goes through this wrapper: `bldLaunch` (build.js:293), `flightLoad` (extras.js:18), `revertLaunch` (flow.js:20), net `ship` / `wel` / `ownEnd` (net.js:176, 247, 256). So `SHIP.paint` stays whatever `ye-ship` held at page load (default for everyone, because `bldSaveCur` then writes the unchanged `SHIP.paint` back). Symptoms: the pad rocket is always white roll-marks, the capsule colour resets on `bldClose` (`applyCapPaint`), the builder forgets your paint each time it opens (`bldOpen` copies `SHIP.paint`), flight saves and crew sync carry the default paint. Only the hangar rocket shows the paint, by accident (`hangarRocket` runs while `BLD.on`, so `partMeshes` falls back to `BLD.paint`). | `ships/bld2.js`: set red chequers + blue capsule, `bldLaunch()` → `SHIP.paint` still default, `localStorage['ye-ship'].paint` default, `RM.cap` colour `#dcdfe3`; picture `out/pad-after-red-launch.jpg` (white rocket) vs `out/bld-4-red.jpg`. `ships/bld1.js`: `String(shipApply)` is the 2-argument wrapper. | S: `shipApply = function (...a) { a0(...a); hangarRocket(); }` |
| B2 | **Tank texture cache leaks.** `TANKM` (flight.js:217) is keyed by `h|r|style|kind|JSON.stringify(paint)` and never pruned. Every swatch click and every keystroke in the name box (350 ms debounce, build.js:270) makes a new canvas texture for every tank size on the rocket. | `ships/bld3.js`: typing 5 letters on Mega Lifter took the cache from 23 to 58 materials, 149 MB of canvas pixels (512 x up to 2048 px each). | S: prune on `bldRebuild`/`bldClose` (dispose map + material, delete key) for every key whose paint is not `BLD.paint`, `SHIP.paint` or `PAINT0`. Disposal is safe: three re-uploads a disposed texture when it is used again. |
| B3 | **Landing legs cannot reach under long engines, and the warning lies.** Leg length is fixed (`legFoot = hinge - 3.42`, `hinge = min(y1 - .3, y0 + .95)`, flight.js:171), so under any engine taller than ~2.45 m (Mule 3.6, Vector 3.3, Atom 4.0, Titan 4.6, Mammoth 4.4) the feet hang above the bell. build.js:146 then says "put them on the lowest tank" even when they are on the lowest tank. The shipped preset **Deep Space (nuclear)** opens with this warning. Physics still lands on the bell (`botY` takes the lower of the two), with the wider leg tolerances. | `ships/bld3.js` `PRESET WARN`, and `[{tL, fins, legs}, {mule}]`: stage y0 11.8, legFoot 12.93. | S-M: size the legs to the stage (see 10.F3). |
| B4 | **Big fins do nothing extra.** `S.bigfins` is set (flight.js:170) and never read; `stackFins()` is a boolean; the aero area term is `4 * rS` whatever the fins are (flight.js:426). Big fins only cost 170 kg more and look bigger. | grep: only flight.js:170 and the mesh scale at 285. | S |
| B5 | **Undo does not undo paint.** `bldPush` (build.js:172) stores `JSON.stringify(BLD.parts)` only. | `ships/bld1.js` `PAINT`: history length 0 after two paint changes. | S |
| B6 | **Docking port part is decoration.** Docking always uses the capsule nose at y 26.1 (`dockGoal`, station.js:174, 181); nothing reads `k === 'dock'` except the mesh (flight.js:281). Its catalogue text says "Docks with stations and other ships". | grep | S (reword, or make it matter) |
| B7 | **Name on the hull only on tanks at least 4.5 m long and wider than 2 m** (`h >= 4.5 && r > 1`, flight.js:230). A rocket of Tank M or Mini tanks never shows its name; one with two Tank L shows it twice. | code | S |
| B8 | Paint pattern buttons overflow the 260 px column ("Chequers" and "Plain" overlap); `#bldTip` runs under the Undo button. | `out/bld-7-catalogue-bottom.jpg`, `out/bld-1-open.jpg` | S (CSS) |
| B9 | Paint is hard to find: the catalogue is one 3327 px column (664 px visible): 35 parts, 4 stick-ons, 6 side sets, 8 cargo modules (always listed, greyed unless a bay is selected), then Paint at the very bottom. | `ships/bld3.js` `CAT` | S-M (tabs) |
| B10 | Adapters are always `RM.white`, fins always `RM.black`, whatever the paint (flight.js:259, 285). A red rocket has white adapter rings. | code, `out/bld-4-red.jpg` | S |
| B11 | Shift-click "place another" and the catalogue re-hold copy only `{k}` (build.js:245), so per-part options are lost on the copy. Harmless today (no per-part options except radial flags), matters once there are some. | code | S |
| B12 | `YE.shipApply`, `YE.resetRocket`, `YE.stage`, `YE.explode`, `YE.rocketStep`, `YE.bldAdd` are the functions as they were when `YE` was filled (build.js:326, flight.js:1096), that is, **without later wrappers**. `YE.shipApply(parts, name, paint)` works with paint while the game's own `shipApply` does not: tests through `YE.*` can pass while the real flow fails. Use the bare globals in tests. | `ships/bld1.js` | n/a |

Not a bug but a lag fact for whoever owns performance: **the capsule group is 111 meshes / 28 materials / 47k triangles** (Lucas I total: 157 meshes / 64k). The whole cabin interior is drawn in every view. Orbit chase view on Low: 258 draw calls; hiding the interior children of the capsule group gives 162 (−96 calls, −36k triangles); with no rocket at all 121 (`ships/perf1.js`). On Medium/High each of those meshes also goes into the shadow pass (`mesh()` sets `castShadow`). Hiding the interior when the camera is outside and more than ~20 m away is a small change in `buildCapsule` + `flightVisuals` (see 10.L1).

---

## 2. Data shapes

### 2.1 `PARTS` (flight.js:89-130), post-processed at flight.js:143

Key = part id (`k`). After the literal, line 143 sets for every part: `p.k = key`; tanks `dry = round(fuel * .08 / 10) * 10` (ball tank `.1`); solids `dry = fuel * .16`; engines `h = mount + bl`. **New parts must be inside the literal (before line 143)** or repeat that step.

| Field | On | Meaning | Read at |
|---|---|---|---|
| `cat` | all | `'tank' | 'engine' | 'srb' | 'struct' | 'cargo'` | flight.js:143, 169, 263-283; build.js:107-108, 114 (catalogue sections), 160, 174, 183, 216, 224-225; ui.js:23-28; world.js:229-230 |
| `name`, `desc` | all | catalogue text | build.js:115, 133-139, 159-161; world.js:128 (shelf labels); flight.js:187, 203 (warnings), 700-701 (hints) |
| `r` | all (`dec` has 0 = takes the stack's radius) | radius, m | layout flight.js:174-183, 199-200; meshes 264-266; build.js:115, 180, 201, 209 |
| `h` | all (engines: derived) | height, m | layout 180, 183, 200; `tankMat` key 267-268, 279; station.js:73-74 (bay); build.js:115, 176, 201; ui.js:25; world.js:124 |
| `fuel` | tank, srb | kg | flight.js:143, 183, 200; build.js:107-108, 119 |
| `dry` | all (tanks/srb derived) | kg | flight.js:181, 183, 200; build.js:107-108 |
| `ball` | ball tank | sphere mesh, 10% dry | flight.js:143, 264 |
| `thrust` | engine, srb | N, vacuum. A part with `thrust` is "an engine" for layout | flight.js:169, 180 (decoupler under it becomes an interstage), 187, 203; build.js:100, 107-108, 119 |
| `ispS`, `ispV` | engine, srb | s, sea level / vacuum | flight.js:169; build.js:100, 107-108 |
| `gim` | engine, srb | gimbal angle, rad | flight.js:410 only (`A.eng.p.gim ?? .06`) |
| `mount`, `bl` | engine (`bl` also srb) | height of the thrust structure above the bell, bell length | flight.js:143, 252-255, 268-277, 295; ui.js:23, 26; world.js:230 |
| `rT`, `rE` | engine, srb | throat and exit radius. `rE` becomes `S.exit` (plume size) | flight.js:169, 252-255, 269-277; ui.js:23-26; world.js:230 |
| `hot` | engine, srb | 0 = pale violet vacuum plume, 1 = orange with shock diamonds, 2 = solid (longer, brighter). Also drives flame-light strength, smoke heat, crackle sound | flight.js:169 → `S.hot` → 300, 302, 610-625; net.js:203, 221; models.js:172 |
| `noz` | twin, mammoth | extra nozzles `[[x, z], ...]`; missing = one bell on the axis | flight.js:169 (`S.noz`), 208, 252, 277, 308; ui.js:23 |
| `aero` | spike | aerospike mesh | flight.js:271 |
| `nuke` | atom | blue plume, reactor mesh | flight.js:169 (`S.nuke`), 275, 300 |
| `nose` | cone, coneL, coneH | nose cone; with `r <= .65` it may sit on the capsule | flight.js:174, 182, 279; build.js:180, 209; ui.js:25 |
| `torque` | wheel | N·m added to `S.torque` | flight.js:186 → `stackTorque` 343 |

Today: 35 parts. Tanks 13 (`sS sL sXL ball tS tM tL tXL hS hM hL xM xL`), engines 11 (`ant cricket swift hopper spike twin mule vector atom titan mammoth`), solids 4 (`flea hammer thumper kraken`), structure 6 (`dec cone coneL coneH wheel dock`), cargo 1 (`bay`).

Numbers to stay consistent with (measured, `ships/bld1.js`):

- Tank fuel density: 397-439 kg per m³ of cylinder (`fuel / (π r² h)`): mini 435, 2.5 m 407, 3.8 m 397, 5 m 407. Dry 8% of fuel.
- Solids: 444-565 kg/m³, dry 16% of fuel, Isp 200-215 / 225-240, thrust-to-own-weight 3.1-6.
- Liquid engine thrust / (dry × g): vacuum engines 17 (Ant), 23.5 (Cricket), 27 (Swift), 41 (Hopper), 24 (Spike); boosters 48 (Twin), 118 (Mule), 65 (Vector), 116 (Titan), 74 (Mammoth); nuclear 2.5.
- Isp: boosters 262-290 sea level / 300-315 vacuum; vacuum engines 210-265 / 320-345; Atom 190 / 850.
- Gimbal: 0.03 (Atom) to 0.18 (Vector).
- Diameters in use: 1.3 (r .65), 1.8 (ball), 2.5 (r 1.25), 3.8 (r 1.9), 5.0 (r 2.5). Gaps: no 3.8 m or 5 m vacuum engine, no 5 m nose cone, gyro ring and cargo bay in one size only.

Preset totals for reference (vacuum Δv, lift-off TWR): Lucas I 6925 / 1.33; Hopper 3853 / 3.48; Lander 7152 / 1.02; Heavy 8767 / 1.46 (upper stage TWR 0.26); Sparrow 7662 / 1.87; Atlas Pro 9420 / 2.44; Deep Space 16730 / 1.53; Mega Lifter 12287 / 2.01; Station Hauler 5898 / 2.22; Depot Hauler 6363 / 2.40. `DV_NEED` (build.js:9): Orbit 2900, Moon flyby 3800, Moon orbit 4100, Moon landing 4800, There and back 6500.

### 2.2 `RADIAL` (flight.js:144-145)

`{fins, bigfins, legs, rcs}`, each `{name, dry, desc}`. A radial is a **truthy flag on the part's data** (`d.fins = 1`), always drawn as 4 copies at fixed angles.

- `sumRadial(S, it)` (flight.js:170-171): adds `RADIAL[k].dry` for every key of `RADIAL` set on the part (so a new key gets its mass for free); sets `S.fins` (fins or bigfins), `S.bigfins` (unused, B4), `S.rcs` (count of parts with RCS), `S.legs`, `it.hinge`, `S.legFoot`.
- Meshes: flight.js:285 (fins: `finGeo`, scaled by `clamp(r / 1.25, .6, 1.4)`, ×1.7 for big), 286 (`legSet`), 287-288 (RCS blocks).
- Builder rules: `bldRadial` (build.js:183-185) and the `rad` candidate (build.js:224, 239): not on decouplers or the capsule-top part; **legs only on a core tank, one set per rocket** (adding legs clears them everywhere else); fins and bigfins exclude each other. Tags in the stack list: build.js:137-138 (hard-coded list). Remove buttons: `bldActs` iterates `RADIAL` (build.js:257).
- Side stacks keep only `fins`, `bigfins`, `rcs` (`stripD`, build.js:175); `sideStage` forces `S.legs = false` (flight.js:207).
- Physics: fins → `stackFins()`; rcs → `stackTorque()` (9000 N·m per part with RCS, flight.js:343); legs → `legStage`, `botY`, `legsStep`, contact tolerances.

### 2.3 `CAPSULE` (flight.js:146)

`{name: 'Capsule', dry: 2200, fuel: 0, y0: 21.6, y1: 26.1, chute: true, cap: true}`. `shipLayout` pushes a copy as the **last** stage with `parts` = the optional top part, `r: 2.5`, `warn: []`, and `dry` + the top part's mass (flight.js:193-194). No thrust, no fuel: a lone capsule cannot change its orbit. Reaction wheels are constants in `rocketStep` (14000 N·m pitch/yaw, 9000 roll, flight.js:411). Drag `cdA 16` (flight.js:395), aero area 14 / lever .9 (426), main canopy `+ R.chA * 1100` (398).

### 2.4 `MODULES` (flight.js:132-142)

Station modules a cargo bay can carry: `hub hab lab solar depot green cupola tele`, each `{name, m, L, w, desc, k}`. Read by `shipLayout` (`S.cargoM`, flight.js:186, default `'hab'`), `partOk`, `bayMeshes` (station.js:71-78; scales the module to fit the bay), the builder's cargo list (station.js:279-283), `modMesh` / `modPorts` / `modIn` (station.js, inside.js).

### 2.5 Presets

- `SIDE_PRESETS` (flight.js:147-150): `{flea, hammer, thumper, kraken, liquid, liquidXL}`, each `{name, parts: [{k}, ...]}` top to bottom. `sideOf(k)` (build.js:176) copies it into `{n: BLD.sideN, pre: k, parts}` and gives the last part fins when it is taller than 3 m.
- `SHIP_PRESETS` (flight.js:151-160, plus `Station Hauler` and `Depot Hauler` added at station.js:284-285): name → parts array. Used by the builder's Load menu (build.js:167, 303), the rocket garden (world.js:265), `H.launch({ship})`.

### 2.6 Paint

- `PAINT0` (flight.js:162): `{base: '#f1f0ec', acc: '#17191d', trim: '#ff8a1e', pat: 'roll', text: 'LUCAS', cap: '#dcdfe3'}`.
- `PAINT_PATS` (flight.js:163): `[['roll', 'Roll marks'], ['band', 'Bands'], ['stripe', 'Stripe'], ['check', 'Chequers'], ['plain', 'Plain']]`.
- One scheme per ship: `SHIP.paint` (flying), `BLD.paint` (builder). Everyone reads it as `Object.assign({}, PAINT0, saved)`, so **new keys are filled with defaults on old saves**.
- Consumers: `tankMat` (flight.js:218-233: base fill, panel lines, grime, pattern in `acc`, name in `acc`, bottom trim line in `trim`); `partMeshes` picks the scheme at flight.js:258 (`paint` argument, else `BLD.paint` when `preview && BLD.on`, else `SHIP.paint`); nose cones (279) and bay doors (station.js:74) use `tankMat`; `applyCapPaint` (212) sets the one shared `RM.cap` colour; `bldRebuild` sets `RM.cap` to `BLD.paint.cap` (build.js:59) and `bldClose` restores it; net ghosts clone `RM.cap` per ship (net.js:200).
- Builder swatches: `SWATCH` (build.js:109-111): 10 body, 10 marks, 8 trim, 8 capsule colours. UI: `bldPaintUI` (build.js:264-270).
- Not painted: adapters (`RM.white`), decouplers, engines, fins (`RM.black`), legs, RCS, gyro ring, docking port, the capsule's band, chute (`RM.chute`, one fixed orange/white canvas, flight.js:51-52).

### 2.7 A design

```js
SHIP = {name, parts: [d, ...], paint}            // flight.js:164. parts run TOP to BOTTOM, under the capsule
d = {k,                                          // PARTS key (required)
     fins|bigfins|legs|rcs: 1,                   // radial flags
     top: 1,                                     // a small nose cone on top of the capsule (kept at index 0 by the builder; layout finds it anywhere)
     cargo: 'hub',                               // module in a cargo bay (k === 'bay')
     side: {n: 2..4, parts: [{k, fins|bigfins|rcs}], pre: 'hammer', dy: -1.5, a: 0.3927}}
```

- `side.n` copies; `side.parts` top to bottom (no decouplers, no cargo: `sideOk`, build.js:174); `side.pre` = the ready-made set it came from (dropped once edited); `side.dy` = slide from the top of the host part (m, negative = down); `side.a` = angle of the first booster (rad; default 0, or 45° when n = 4).
- `partOk(d)` (flight.js:166): `PARTS[d.k]` exists, `d.cargo` (if any) is a `MODULES` key, `d.side.parts` (if any) is an array of known parts. **Unknown extra fields pass.** An unknown `k` fails the whole design.
- `cloneParts(parts)` (flight.js:167): shallow copy of each part plus a copy of `side` and its parts. New scalar fields survive; a new nested object would be shared by reference (use scalars, or extend `cloneParts`).
- Builder cap: 40 top-level parts (build.js:178, 197). Net `od` rejects more than 60 (net.js:239).

---

## 3. Layout: parts → stages

`shipLayout(parts)` (flight.js:172-195) returns a new array of stages, **bottom to top, capsule last**. `shipApply` (211) copies the parts into `SHIP.parts`, refills the const array `STAGES` in place, and calls `applyCapPaint`.

How it walks the list (top to bottom, `y` starts at 21.6 = capsule base):

1. Top parts (`d.top`) are skipped here.
2. An adapter `{k: 'adapt', rT, rB, y0, y1, dry}` is inserted under the capsule when the first part is not 2.5 m radius (height `clamp(1.2 * (2.5 - r0) / 1.25, .4, 1.7)`, 100 kg), and wherever the radius changes (0.5 m, 60 kg). Not under a nose cone that is the first part.
3. A decoupler (`p.k === 'dec'`) **closes the current section and starts a new one**, and belongs to the lower one. Directly under an engine it becomes an interstage (`it.inter`, spans the bell plus 0.25 m, adds no height of its own); otherwise it is 0.35 m tall. Its radius is the stack's.
4. Every other part becomes an item `it = {k, p (PARTS entry), d (the design entry, same object), i (index in parts), r, y0, y1, dry, fuel}`.
5. Sections are reversed into stages. Per stage `S = {parts: [items], dry, fuel, y0, y1, thrust, legs, fins, r, torque, warn: [], name}` plus, when present: `eng, ispS, ispV, exit, hot, plumeY, srb, nuke, noz` (from `stageEngine`, flight.js:168-169), `bigfins, rcs, legFoot, cargoM`.
6. **Engine rule:** a part with `thrust` is the stage's engine only when it is the last item of its section; otherwise `it.blocked = true` and a warning. So one engine per stage (multi-nozzle engines come from `PARTS[k].noz`).
7. Side sets: for each item of the section with `d.side`, `sideStage(at, S, allItems)` (flight.js:198-210) makes a stage of its own and it is pushed **before** the core stage (lowest set first). Shape: `{side: {n, items, off, cr, at (host part index), ang(k)}, parts: [], dry, fuel, y0, y1, thrust, r, rs, noz, eng..., name: 'Side boosters'}`. `n = clamp(sd.n | 0 || 2, 2, 4)`; totals are multiplied by `n` (dry + 80 kg of struts each); `off = cr + rs + .12` where `cr` is the widest core part the set passes; `S.noz` holds every nozzle of every booster in rocket coordinates; items carry `si` (index in `side.parts`) and `side: true`.
8. Names: `Main stage` (one), else `Booster`, `Stage n`, `Upper stage` (side stages are always `Side boosters`).
9. The capsule stage is appended; a top part becomes `{..., y0: 26.1, y1: 26.1 + h, top: true, r: .75}` in its `parts`.

Invariants other code relies on:

- `STAGES[i]`, `R.fuel[i]`, `R.sg[i]` (mesh group), `R.cargoM[i]` are parallel. `R.bot` = index of the lowest stage still attached. `STAGES[STAGES.length - 1].cap` is always true.
- A side stage sits directly below the core it hangs on: `burnSet()` (flight.js:332) = `R.bot` plus every following stage while the current one is a side stage.
- Rocket coordinates: y up, capsule at 21.6-26.1, the stack hangs below, so `S.y0` can be negative. `lowY(from)` (338) = lowest non-capsule y; `resetRocket` puts that on the pad.
- **The same parts array must keep giving the same stage count and order**, or flight saves (`d.fuel[]`, `d.bot`, `d.cargoM[]`, `d.cargoOut['si:pi']`) and net snapshots (`fu[]`, `bot`, `cm[]`, `co{}`) point at the wrong stages.

---

## 4. Meshes

| Function | Where | What |
|---|---|---|
| `RM` | flight.js:32-53 | shared materials: `white, black, grey, gold, shield, win, cap, bellM, bell2, blackDS, chute` |
| `mesh`, `cylY`, `bellGeo`, `finGeo`, `noseGeo` | flight.js:54-58, 256 | helpers; `mesh()` sets cast + receive shadow |
| `pgeo(key, make)` | flight.js:250 | shared geometry cache (`keep: true`, never disposed by the builder). Key must include every dimension the shape depends on |
| `tankMat(h, r, style, paint, kind)` | flight.js:218-233 | painted tank material: 512 × `clamp(h * 190, 128, 2048)` canvas + `tankNormal`. `style` 0/1 alternates the roll marks; `kind` `'srb'` = segment bands, no name. Cached in `TANKM` (leak: B2). Roughness .36, metalness .05 |
| `tankNormal(ph, srb)` | flight.js:235-244 | normal map (weld seams, stringers / SRB joints), cached in `TANKN` |
| `partMeshes(g, it, si, preview, paint)` | flight.js:257-289 | all meshes of one placed item, added to `g`. Branches: adapt (259), dec (260-261), tank (263-267), srb (268-269), engine (270-277), struct (278-282), cargo → `bayMeshes` (283), then radials (284-288). `preview` = share `RM.bellM` instead of cloning it. Bell material per stage group: `g.userData.bellM` |
| `bellSet(g, p, y0, bm)` | flight.js:251-255 | bells + pump boxes per nozzle |
| `legSet(g, it, out)` | flight.js:245-249 | four hinged legs; hinge groups are pushed to `g.userData.legs` (posed by `legsStep`) |
| `bayMeshes(g, it, preview, paint)` | station.js:71-78 | clamshell doors + scaled `modMesh`; pushes `{it, doors, mod, open, want, out, k}` to `g.userData.bays`; `bayPose` |
| `sideMeshes(g, S, si, preview, paint, tag)` | flight.js:290-296 | `n` wrapper groups (rotation = `ang(k)`), each with a child group at `x = off` holding the items, plus struts. `g.userData.sides` = wrappers (peeled off one by one by `dropStage`) |
| `stageMeshes(g, S, si, preview, paint, tag)` | flight.js:297-298 | side → `sideMeshes`, else `partMeshes` per item. `tag(mesh, it)` is optional (nobody passes it today) |
| `capTops(g, S, si, preview, paint, tag)` | flight.js:196-197 | the top part + a base ring; `g.userData.tops` (hidden when the chute opens, flight.js:620). Must be called wherever the capsule is drawn |
| `plumeSet(g, S, noz)` | flight.js:299-304 | two additive cones per nozzle; colours from `S.hot` / `S.nuke`; returns `[[core, outer], ...]` |
| `buildStage(i)` | flight.js:305-310 | flight meshes of one stage: capsule = `buildCapsule(g)` + `capTops`; else `stageMeshes`; plumes into `g.userData.plumes` (pairs) and `.plume` (flat) |
| `buildCapsule(g)` | flight.js:840-896 | outside (first 13 children) + the whole cabin + chute (`g.userData.chute`) |
| `capsuleLook(g)` | build.js:52-56 | cheap outside-only capsule for the builder, hangar model and net ghosts |
| `rocketModel(parts, paint)` | world.js:31-33 | whole rocket for the hangar stand and the rocket garden (`shipLayout` + `stageMeshes` + `capsuleLook` + `capTops`), then `bakeByMat` merges per material |
| `ghostBuild(sh, d, sn)` | net.js:199-204 | other players' ships: same builders, own capsule material, one simple plume |
| `stkDraw` | ui.js:8-36 | flight HUD side drawing from stage items (handles adapt, dec, engine, nose, srb, tank; anything else is a plain box) |
| `boardDraw` | world.js:217-236 | hangar status board drawing (tank, engine, fins, legs only) |
| Hangar shelves | world.js:118-141 | **fixed list** of 15 shown parts; new parts do not appear by themselves |

Flight visuals that read stage data: `flightVisuals` (flight.js:602-637): plume size from `st.exit`, colour mode from `st.hot`, bell glow per stage, flame light from `S.hot`, chute + tops, smoke.

---

## 5. Physics that reads stage data (all flight.js)

| Function | Line | Reads | Notes |
|---|---|---|---|
| `rocketMass` | 321 | `S.dry`, `R.fuel[i]`, `cargoAt(i)` | from `R.bot` up |
| `comOf` | 322 | same + `(S.y0 + S.y1) / 2` | each stage is a point at its middle (side stages too) |
| `resetRocket` | 323-328 | `STAGES`, `lowY(0)` | rebuilds all meshes, fuel, cargo. Wrapped 4 times (nav.js:185, station.js:191, net.js:130, inside.js:196) |
| `burnSet` / `actS` | 332-336 | `S.side`, `thrust`, `ispS`, `ispV`, `srb`, `hot`, `eng`, `plumeY` | the firing group as one engine. `actS().eng` is the core's engine when there is one |
| `lowY`, `botY`, `legStage` | 338-340 | `S.y0`, `S.cap`, `S.legs`, `S.legFoot` | `botY` uses the feet only when `R.legs > .9` |
| `stackR` | 342 | `S.r`, `S.side.n`, `S.rs` | frontal radius for drag: widest core + side boosters by area |
| `stackTorque` | 343 | `S.torque`, `S.rcs` | gyro rings + 9000 per RCS part |
| `stackFins` | 344 | `S.fins` | boolean |
| `stage` / `stageKey` / `dropFull` | 347-357 | `S.thrust`, `S.chute`, `S.fuel`, `S.name` | launch → drop → ... → arm chute (capsule only) |
| `dropStage` | 358-373 | `S.side` (n, off, ang), `S.y0/y1`, `S.dry` | debris; shifts `R.comY` |
| `rocketStep` engine | 381-385 | `thrust`, `srb`, `ispS/ispV`, `side` | `F = thrust * (srb ? 1 : thr) * spool * isp(p) / ispV`; each stage burns its own fuel (no crossfeed) |
| lift-off | 386-389 | | thrust / weight > 1.02 |
| parachute | 393-394, 398 | `R.chute`, `R.chA` | capsule only; opens only in Home's air (`airAt` of the height over Home) |
| drag | 395-397 | `S.cap`, `stackR()`, `lowY(R.bot)` | `cdA = cap ? 16 : 4.5 * (R / 1.25)²`, transonic bump, side-on term from length × radius |
| torque | 408-412 | `Lst = 26.1 - lowY(R.bot)`, `stackR()`, `A.eng.p.gim`, `A.plumeY`, `stackTorque()` | `tP = 14000 + F sin(gim) arm + tX`; `tR = 9000 + .08 tG + .7 tX` |
| aero torque | 424-428 | `stackFins()`, `S.cap`, `R.chA` | lever `+(.14 L + 1.2)` with fins, `−.035 L` without |
| ground contact | 436-448 | `botY()`, `legStage()`, `R.legs`, `R.chA` | limit 12 m/s (14 on legs); tilt limits .55 / .8 legs / 1.2 chute |
| `legsStep` | 506-510 | `legStage()`, `R.sg[li].userData.legs` | auto-deploy under 2.5 km falling; G toggles (key handler 690) |
| `landCalc`, `stageDv`, `maxAcc`, `burnTime` | 512, 752-753, mission.js:45 | `actS()`, `rocketMass()` | |
| `explode` | 524-533 | `R.sg` | every remaining stage group becomes debris |
| `heatStep` | mission.js:303-307 | `STAGES[R.bot].cap`, `stackR()` | **visual only: there is no heat damage** |
| `shipStats(st)` | build.js:95-104 | `S.fuel, dry, thrust, ispS, ispV, side, cap, cargoM` | Δv per stage with parallel staging; `twrM` uses Moon g 1.63 |

What the model does **not** have: lift, structural loads, heat damage, electricity or any resource but one generic fuel per stage, fuel crossfeed, more than one engine part per stage, radial engines, landing anywhere but upright on the tail, chutes on anything but the capsule, chutes off Home.

---

## 6. Builder (build.js) and its wrappers

State: `BLD` (build.js:6): `on, parts, paint, sideN, name, sel, ss, held, hist[], yaw, pitch, dist/tdist, cy/tcy, drag` plus at run time `rnd, scene, cam, sun, floor, ringM, hl, hls[4], ghost, nodeG, nodeM/nodeM2/nodeGeo, ray, g (rocket group), st (layout), y0, lo, hi, anchor, reanchor, base (JSON of parts while holding), bst (layout of base), origin, cand, nodes[], press, hov, sel0/ss0, tT`.

Selection: `BLD.sel` = index in `BLD.parts` (−1 = capsule, −9 = nothing while holding); `BLD.ss` = −1 the part itself, −2 its whole side set, ≥ 0 one part of the side stack.

| Piece | Lines | Notes |
|---|---|---|
| `bldInit` | 12-51 | own `WebGLRenderer` on `#bldC` (antialias, pixel ratio up to 2, ACES, PCFSoft 2048 shadow), scene, lights (no environment map: metals look dark), floor, 4 highlight cylinders, pointer handlers. **Wrapped by ui.js:40-44** (light drafting-board look, runs once) |
| `capsuleLook` | 52-56 | |
| `bldRebuild` | 57-68 | disposes non-`keep` geometry, `shipLayout(BLD.parts)` → `BLD.st`, `stageMeshes(..., true, BLD.paint)`, legs posed out, floor/anchor, shadow camera, then `bldHl()` + `bldPanels()`. 2.3 ms for Mega Lifter (93 meshes, 23k triangles) |
| `bldHl` | 69-74 | highlight around the selection (one cylinder per booster copy: only 4 exist) |
| `bldHit(e, st)` | 76-84 | analytic ray vs upright cylinders. Returns `{i, si, it, S | side, top, t, y, hx, hz}`; capsule = `{i: -1}` (cylinder r 1.9, y 21.6-26.1) |
| `bldRender` | 85-92 | rAF loop while open (renders every frame), handles the queued hover once per frame |
| `shipStats` | 95-104 | |
| `partStat`, `SWATCH` | 107-111 | |
| `bldCatalog` | 112-129 | rewrites `#bldParts` on every open: sections from `cats`, `RADIAL`, side count `[2, 3, 4]`, `SIDE_PRESETS`, then `<div class="bt">Paint</div><div id="bldPaint">`. Press = hold, double-click = quick add. **Wrapped by station.js:279-280**, which inserts the "Cargo bay module" list before the Paint heading (it looks for `#bldPaint` inside `#bldParts` and returns silently when it is not there: keep that element where it is, or move the cargo list too) |
| `bldPanels` | 130-165 | stack list (133-141, tags hard-coded at 137-138), numbers + warnings (143-152), catalogue highlights (154-158), status line `#bldSel` (159-161), `bldActs()`, Launch enabled state (163), `bldShips()`. **Wrapped by station.js:281-282** (cargo list state) and **net.js:171** (Launch button for guests) |
| `bldPush` / `bldUndo` | 172, 276 | history = JSON of `BLD.parts`, 60 deep |
| `bldSelect` | 173 | |
| `sideOk`, `stripD`, `sideOf` | 174-176 | `stripD` keeps only `k, fins, bigfins, rcs`: **add every new per-part option here** or it is lost when a part goes into a side stack |
| `bldAdd(k)` | 177-182 | quick add under the selection (also from the hangar shelves, world.js:134). **Wrapped by station.js:286** (a new bay gets `cargo: 'hab'`) |
| `bldRadial(k)` | 183-185 | toggle a radial flag on the selection |
| `bldSide`, `bldSideN`, `bldSideMove` | 187-192 | ready-made set on the selected part; count; slide by 0.5 m |
| `bldHold(h, origin)` | 196-204 | `h = {kind: 'part', d} | {kind: 'rad', k} | {kind: 'side', side}`; builds the ghost, `bldNodes()`, `bldApply(null)` |
| `bldNodes` | 205-213 | green dots: `{c: 'm', idx}` main stack gaps, `{c: 't'}` capsule top (small nose only, one per ship), `{c: 's', at, idx}` side stack gaps |
| `bldHover` → `bldSurf` | 215-229 | candidate under the mouse: `{t: 'ins', c, at, idx}`, `{t: 'top'}`, `{t: 'side', i, dy, a}` (a held tank or solid on the side of a part starts a side set), `{t: 'rad', i, si}` |
| `bldApply(cand)` | 230-242 | rebuilds from `BLD.base` with the held thing attached (fast path when sliding boosters) |
| `bldPlace`, `bldCancel`, `bldDrop`, `bldGrab`, `bldRelease` | 243-251 | |
| `bldActs` | 252-263 | **the per-part action bar `#bldAct`** (bottom left of the view): Move, Slide up/down, 2×/3×/4×, remove a radial, select the side set, Remove. Rebuilt only when its HTML changes. This is the natural home for per-part options |
| `bldPaintUI` | 264-270 | swatch rows (Body, Marks, Trim, Capsule), pattern buttons, name box |
| `bldDel`, `bldMove`, `bldSet` | 271-277 | |
| `bldOpen` / `bldClose` | 280-287 | open: pause, exit pointer lock, `bldCatalog()`, copy `SHIP` → `BLD`. Works from the main menu with the world not started |
| `bldSaveCur` | 288 | writes `ye-ship` = `{name, parts, paint}` from `SHIP` |
| `bldLaunch` | 289-299 | needs Δv on the bottom stage; `shipApply(BLD.parts, nm, BLD.paint)` (paint lost: B1), `bldSaveCur`, `flightClear`, close, start the game if needed, `clearDebris`, `resetRocket`, `warmShaders`, `board`, `toPilot`. **Wrapped by net.js:162-168** (crew ship vs own ship) |
| Buttons | 300-309 | Save writes `ye-ships[name] = {parts, paint}`; Load takes presets (`p:`) or saved (`s:`), silently does nothing when `partOk` fails |
| Keys | 311-322 | capture phase; Esc, B, PageUp/Down, Del/Backspace, arrows, Ctrl+Z, Enter |
| `render` wrap | 325 | world not drawn while the builder is open |

DOM: `#bld` (index.html:301-308), CSS index.html:170-201, narrow layout at 209 (`max-width: 860px`). Grid: 260 px catalogue, preview, 340 px stack + numbers.

Other things that follow the design: `hangarRocket` + `boardDraw` (world.js:217-244, via the `shipApply` wrapper), `stkDraw` (ui.js), net ghosts.

---

## 7. Saves and multiplayer

| Store / message | Shape | Written | Read, and what it checks |
|---|---|---|---|
| localStorage `ye-ship` | `{name, parts, paint}` | `bldSaveCur` (build.js:288) | flight.js:213 at load: `Array.isArray(parts) && parts.every(partOk)`, paint merged over `PAINT0` |
| localStorage `ye-ships` | `{[name]: {parts, paint}}`; old entries are a bare parts array | Save button (build.js:302) | Load (build.js:303): `parts.every(partOk)` or nothing happens |
| localStorage `ye-flight` | `{v: 1, ..., bot, fuel[], ship: {name, parts, paint}, cargoM[], cargoOut{}, launch: {t, ves, ship}, dock}` | `flightSave` (extras.js:8-13), patched by station.js:289 and flow.js | `flightLoad` (extras.js:16-24): `shipApply`, `resetRocket`, `dropStage` × `bot`, then `R.fuel = d.fuel` |
| `LAUNCH.ship` | `{parts, name, paint}` | `flowSnap` (flow.js:12) | `revertLaunch` (flow.js:20) |
| net `ship` | `{t, parts, name, paint, g}` | crew launch (net.js:163) | net.js:247: `parts.every(partOk)`, else ignored |
| net `wel` | `ship: {parts, name, paint}` + `rs` | host on join (net.js:261) | net.js:254-258 |
| net `od` | `{name, parts, paint, g, sl}` every 5 s | own-ship guests (net.js:102) | net.js:239-240: also `parts.length <= 60` |
| net `rs` / `os` | `rocketSnap()` (net.js:96-98): `g, T, wi, wt, st, b, bot, pos, vel, q, w, lp, lq, fu[], thr, lit, F, p, sp, ch, chA, lg, lgs, fe, sas, mach, qd, co{}, cm[]` | authority, 15 Hz | `applySnap` (net.js:111-122): `resetRocket` on a new `g`, `dropStage` until `bot`, copies the rest |

Rules that follow:

1. **Never remove or rename a `PARTS` key, a `MODULES` key or a `SIDE_PRESETS` key.** A design with an unknown key is rejected whole, silently (saved designs do not load; a flight save keeps the wrong ship and then drops stages on it).
2. **New part keys break stale tabs in a crew.** A client still running the old scripts ignores a design that uses a new part, keeps its own `STAGES`, and then applies snapshots whose `fu[]` and `bot` do not match. Bump every `?v=` tag (index.html:320-334); worth adding a hint in the three net handlers when `partOk` fails ("Your crew has newer parts: reload").
3. **New fields on a part or in `paint` are safe** for old saves and old clients as long as leaving them out means "as before": they pass `partOk`, survive `cloneParts` (scalars), and old code ignores them. A field that changes mass or geometry (a thrust limit, a 6th booster) only makes a stale client draw or weigh the ship a little differently; fuel comes from the snapshots.
4. **Do not change how an existing parts array turns into stages** (count, order, which stage a part is in). Changing a stage's numbers (dry mass, foot height) is fine.
5. New live state (anything the pilot can toggle) must go into `rocketSnap` + `applySnap`, and into `flightSave` + `flightLoad`. State that follows from what is already synced (air pressure, time, `R.chute`, `R.legs`, `R.bot`) needs nothing.
6. Only the authority simulates. net.js:158 blocks flight keys for everyone else with a capture-phase keydown and a key list (`Space, Digit1-8, Numpad1-8, KeyT, KeyZ, KeyX, KeyR, KeyG, KeyN, KeyK, KeyH, Backspace, CapsLock`): a new flight key must be added there.

---

## 8. The capsule and cabin

- Geometry constants: `CAB = {y0: 21.85, y1: 25.45, rb: 2.5, rt: 1.0, wall: .09, floor: 22.0, ceil: 25.15, hatchA: π}` (flight.js:791), `rOut(y)` / `rIn(y)` (792), windows `CWIN` (794), hatch `CHATCH` (795), `SEATS` (839: Pilot a 0, Navigator −1.15, Engineer 1.15), `shellGeo` (799).
- `buildCapsule` (840-896) writes y values straight in (21.6, 21.85, 22.15-22.97, 24.18-24.82, 25.45-26.1, ...).
- The numbers 21.6, 25.45, 26.1 (and 23.6) are hard-coded in about 55 places across flight.js (146, 172-173, 193, 198, 396, 409, 633, 661, 670, 842, 848, 892), build.js (53-54, 60, 66, 81, 103, 192, 208-209, 229), ui.js (13, 31), world.js (31, 33, 225-226), station.js (174, 181), mission.js (307).
- Things that stand on the cabin: walking and floating (`cabinStep` 970-986), seats and the hatch (`cabinNear`/`cabinAct` 995-1003), boarding (`board` 670, `toPilot` 1051), the cabin camera and light (988-993), live screens, the Pilot seat = flight authority in a crew (net.js), crew avatars in cabin coordinates, **station interiors entered through the roof hatch** (inside.js:118-120, 250), docking nose-first at y 26.1 (station.js:174-181), re-entry glow geometry (mission.js:307).
- `STAGES[last].cap` is assumed everywhere (drag, aero, chute, heat, the HUD, `shipStats`, `stkDraw`).

What that forbids this round: a second capsule shape (1-seat pod, lander can), a probe core with no cabin, a capsule that is not on top, two capsules. Each needs the hard-coded numbers turned into per-capsule data and the cabin rebuilt: several sessions and a high risk of regressions in walking, docking and station entry.

What stays possible without touching any of it: colour (exists), trim and decals on the outer shell, the top slot (`{k, top: 1}`: nose cone today; anything small with `nose: true` and `r <= .65` passes `isTop`, flight.js:174), parachute looks, and capsule numbers that are plain constants (dry mass, wheel torque, canopy size).

---

## 9. What a player cannot customise today

Feasibility is against the current model: one stack on one axis + side sets + radial flags + one paint scheme. Size: S under 1 hour, M 1-3 hours, L more than a session. Fun = fun per effort for this audience (owner + friends, kids' taste, KSP as the reference).

| Want | Today | Feasible? | Where | Size | Save / net risk | Fun |
|---|---|---|---|---|---|---|
| Paint that shows in flight | broken (B1) | yes | world.js:399 | S | none | highest |
| Colour per part | one scheme per ship | yes: `d.c` → `tankMat` with `base` swapped | flight.js:264-279, station.js:74; build.js `bldActs`, `stripD` | S-M | none (old clients show the ship colour) | high |
| More patterns, finishes (gloss, steel) | 5 patterns, one finish | yes: canvas code in `tankMat`; steel needs an environment map in the builder scene (PMREM of a gradient: 31 ms, looks right, `out/bld-11-steel-env.jpg`; without it metal is charcoal, `out/bld-10-steel-noenv.jpg`) | flight.js:218-233, 162-163; build.js:12-51, 264-270 | S-M | none | high |
| Flag / emblem / number / name anywhere | name on big tanks only (B7) | yes: draw once on a marked tank | flight.js `shipLayout` (mark), `tankMat` | S-M | none | high |
| Fin, adapter colour | fixed (B10) | yes | flight.js:259, 285 | S | none | medium |
| Flame colour | by engine type | yes: `d.fx` on the engine → `S.fx` → `plumeSet` colours | flight.js:169, 299-304 | S | none (cosmetic; ghosts use a plain plume) | high (kids) |
| Parachute colours | fixed orange/white | yes: repaint the `RM.chute` canvas | flight.js:51-52, 212 | S | none | medium |
| Engine tuning (thrust limiter) | none | yes: `d.lim` in `stageEngine` | flight.js:169; build.js `bldActs` | S | low | low-medium (solids, landers) |
| Tank length slider | S/M/L/XL of each width already | yes (`d.len` scales `h`, `fuel`, `dry` at flight.js:183, 200) but adds little; every use of `p.h` must follow (meshes, ghost, bay, shelf) | several | M | medium (stale clients lay it out differently) | low |
| More side boosters / symmetry | 2-4 per set, one set per host part | **6 fits every tested pairing** (smallest gap 0.12 m); 8 overlaps when booster and core are the same width (`ships/bld4.js` `SIX`, `out/bld-9-sixpack.jpg`) | flight.js:198 clamp; build.js:32 (6 highlights), 118, 256 | S | low | high |
| Fuel crossfeed (asparagus) | none | possible: side fuel drains first in `rocketStep` 383-384 + `shipStats` | flight.js, build.js | M | medium (stats accuracy) | low for kids |
| Radial count / angle of fins, legs, RCS | always 4, fixed angles | 3 or 4 is cosmetic only | flight.js:285-288 | S | none | low |
| Capsule choices (pod, 3-seat, probe, lander can) | one capsule | **no** (section 8) | | L+ | high | high but out of reach |
| Capsule trim | colour only | yes: outer shell stripe / decal; top slot options | flight.js:842-850, build.js:52-56 | S-M | none | medium |
| Wings, control surfaces, spaceplanes | none | **no**: no lift, landing is tail-down only, no runway roll | | L+ | | |
| Lights | none | nav beacons as emissive blinkers are cheap; a real landing light is not (adding lights recompiles every material) | flight.js RADIAL, 284-288, a visuals wrapper | S | none | medium at night |
| Solar panels, antennas | none (and no electricity) | cosmetic radial that unfolds above the air | same | M | none | medium (looks) |
| Science instruments | station lab only (`SCI`, inside.js:9, 168) | radial + a key; belongs to the career work | | M | new save field | depends on career |
| Heat shields | no heat damage exists | pointless unless damage is added (against the calm tone) | | | | no |
| Parachute choices for stages | capsule only, Home only | no recovery mechanic for dropped stages | | M-L | | low |
| Landing gear that fits | fixed length (B3) | auto-length legs | flight.js:170-171, 245-249; build.js:146 | S-M | none | medium (fixes a preset) |
| Rover wheels | none | **no**: a new vehicle | | L+ | | |
| Struts, fairings | none; cargo bay and nose cone cover it | no structural model | | | | no |
| Action groups | G legs, R engine, K cargo | nothing much to group | | | | no |
| Staging order editing | from decoupler positions; side sets always drop first | no | | L | high | low |
| Escape tower / abort | none | yes: top-slot part + `abort()` built on `dropStage` | flight.js (isTop, partMeshes branch, new fn, key), net.js key list | M | low (`bot` and `ch` already sync) | high |
| New engines / sizes | gaps: 3.8 m vacuum engine, 5 m nose, small bay | data only; ran through the existing code unchanged (`ships/bld4.js` `NEWPARTS`) | flight.js:89-130 | S | rule 2 | medium |
| Satellite payload | bay carries station modules only | `MODULES.sat` + `modMesh`/`modPorts`/release path | flight.js:132, station.js | M | new vessel kind in `ye-world` | high if career has satellite jobs |
| Share a design with friends | Save is local only | export / import a text code; "keep the crew ship" button | build.js, index.html | S | none | high for this group |
| Astronaut suits | colour index handed out by the host (`NET.col`) | suit colour pick, sent in `po` | net.js | S-M | low | medium, multiplayer only |

---

## 10. Recommended package (one engineer, one session)

Order = build order. Everything keeps old saves and stale clients working under the rules in section 7.

### F1. Make paint work (B1, B2, B5). S

- world.js:399 → `shipApply = function (...a) { a0(...a); hangarRocket(); };`
- flight.js: `tankGC(keep)` = for each key of `TANKM` whose paint part is not in `keep` (JSON strings of `BLD.paint`, `SHIP.paint`, `PAINT0`), `m.map.dispose(); m.dispose(); delete TANKM[key]`. Call at the end of `bldRebuild` when not holding, and in `bldClose`. Store the paint JSON on the material (`m.userData.pj`) so the key need not be parsed.
- Build the `TANKM` key from only the paint fields `tankMat` draws (`base, acc, trim, pat, text` + new `finish, badge`), so capsule, chute and flame changes do not clone every tank texture.
- build.js: history entries become `JSON.stringify({p: BLD.parts, c: BLD.paint})`; `bldUndo` accepts both shapes; paint clicks call `bldPush()` first.
- Test: the flow in `ships/bld2.js` must end with `SHIP.paint.base === '#c9302c'`, the same in `ye-ship`, and a red rocket in the pad picture.

### F2. Paint shop. S-M

```js
const PAINT0 = {base: '#f1f0ec', acc: '#17191d', trim: '#ff8a1e', pat: 'roll', text: 'LUCAS', cap: '#dcdfe3',
  finish: 'paint',   // 'paint' | 'gloss' | 'steel'   (roughness / metalness: .36/.05, .16/.05, .30/.9)
  badge: '',         // '' | 'star' | 'bolt' | 'planet' | 'rocket' | 'heart' | 'paw' | 'shark'   (drawn once, on the marked tank)
  chute: 'orange',   // 'orange' | 'red' | 'blue' | 'rainbow'
  flame: ''};        // '' = by engine type | 'blue' | 'green' | 'pink' | 'white'   (ship-wide default; an engine's d.fx wins)
const PAINT_PATS = [...existing, ['half', 'Two-tone'], ['flame', 'Flames'], ['candy', 'Candy stripe'], ['hazard', 'Hazard']];
```

- `tankMat`: new pattern branches (canvas only); finish sets roughness / metalness; `opt` argument `{mark: 1}` draws the badge near the top and the name (horizontal when the tank is shorter than 4.5 m). Key gains `finish`, `badge`, `mark`.
- `shipLayout`: mark one item (`it.mark = 1`): the topmost core tank with `h >= 2.4`, else the longest tank. `partMeshes` passes it to `tankMat`. Name drawn only on the marked tank (fixes B7 and the double name).
- Adapters use a cached base-colour material (`paintMat(pt.base)`), fins use `paintMat(pt.acc)`; do not recolour the shared `RM.white` / `RM.black` (the capsule and RCS use them).
- `applyCapPaint` also repaints the `RM.chute` canvas (`needsUpdate`).
- `plumeSet`: `const FX = {blue: [[.7, .85, 1], [.25, .45, 1], [.15, .2, .9]], green: [[.8, 1, .8], [.2, .9, .35], [.1, .5, .15]], pink: [[1, .8, .95], [1, .35, .8], [.7, .15, .5]], white: [[1, 1, 1], [.8, .85, 1], [.5, .55, .7]]}`; use `FX[S.fx || paint.flame]` when set (core, outer-inner, outer-edge), else today's colours. `plumeSet` has no paint argument today: read `SHIP.paint` (flight only; the builder draws no plumes).
- Builder: `BLD.scene.environment` from a PMREM of a small gradient dome in `bldInit` (code that worked is in `ships/bld4.js`). Left column gets two tabs, **Parts** and **Paint**, as a class on `#bldParts` that hides the other sections with CSS; keep `<div class="bt">Paint</div><div id="bldPaint">` inside `#bldParts` (station.js:279 depends on it). Show the cargo module list only while a bay is selected. Fix the pattern buttons (wrap to two rows) and the tip under the Undo button.

### F3. Legs that fit (B3). S-M

In `shipLayout`, after a stage's items are summed: if `S.legs`, find the item with `d.legs`, `need = it.hinge - (S.y0 - .25)`, `it.legK = clamp(need / 3.42, 1, 2.4)`, `S.legFoot = it.hinge - 3.42 * it.legK`. `legSet` scales each hinge group by `it.legK`. Warning at build.js:146 only when `legK` hit the clamp, reworded ("Legs can't reach past the engine: use a shorter engine"). Check: Lucas I and Lander unchanged (`legK` = 1); Deep Space and Hopper + legs lose the warning; a landing on legs still works (`H.jump(p, 'moonLand')` with a Mule lander).

### F4. Per-part options in the action bar. M

```js
d.c   = '#c9302c'   // colour of this part (tanks, solids, nose cones, bay doors). Missing = the ship's base colour
d.fx  = 'green'     // this engine's flame. Missing = paint.flame, else by engine type
d.lim = 0.6         // thrust limit 0.2-1 for this engine or solid. Missing = 1
side.n = 2 | 3 | 4 | 6
```

- `bldActs`: for the selected part add a swatch strip (tank, srb, nose, bay), a flame strip + a limit stepper 100 / 80 / 60 / 40% (engine, srb), and `6×` for side sets. Count buttons parse `a[1]`: fine for one digit.
- `stripD` keeps `c, fx, lim`; `bldPlace` (Shift copy) copies the whole `d`.
- `stageEngine`: `thrust: it.p.thrust * clamp(+it.d.lim || 1, .2, 1)` and `fx: it.d.fx || ''`.
- `partMeshes`: `const pc = it.d && it.d.c ? Object.assign({}, pt, {base: it.d.c}) : pt` for the `tankMat` calls (264, 267, 268, 279) and station.js:74.
- `sideStage` clamp `2, 6`; `BLD.hls` gets 6 cylinders (build.js:32); catalogue count row `[2, 3, 4, 6]` (118).
- Stack list tags (137-138): add "60% thrust".

### F5. New parts. S (data), verified through layout, stats, meshes and the catalogue

```js
coneX: {cat: 'struct', name: 'Nose cone XXL', r: 2.5, h: 4.6, dry: 520, nose: true, desc: '5 m nose cone'},
rhino: {cat: 'engine', name: 'Rhino', gim: .05, r: 1.9, mount: 1.2, bl: 2.6, rT: .34, rE: 1.25, dry: 1900, thrust: 420000, ispS: 215, ispV: 348, hot: 0, desc: 'Big upper stage engine, 3.8 m'},
bayS:  {cat: 'cargo', name: 'Small cargo bay', r: 1.25, h: 3.4, dry: 420, desc: 'Carries a small payload. K releases it in orbit'},
```

- Rhino: thrust / weight 22.5 (Swift 27, Spike 24), same vacuum Isp class as Swift. Heavy with a 3.8 m upper (`hM` + Rhino): upper stage TWR 1.12 and a 146 s burn, against 0.26 and 635 s with Swift; total Δv 8017 (8767 with Swift).
- `bayMeshes` is already parametric in `r` and `h` (it scales the module to fit). Decide whether the small bay may carry the big modules (mass is unchanged); simplest rule: offer only modules with `w <= 1.5` when a small bay is selected.
- Station code that says `k === 'bay'` (station.js:281, 283, 286, 295; flight.js:186) must become `PARTS[k].cat === 'cargo'`.
- Optional, with the career work: `MODULES.sat = {name: 'Satellite', m: 900, L: 2.4, w: .9, desc: ...}` needs `modMesh('sat')`, `modPorts('sat')` returning no ports, and a release path that starts a satellite, not "Station <name>" (station.js:138-150, `vesNew`).

### F6. Escape tower + Abort. M (stretch, but the best new toy)

```js
tower: {cat: 'struct', name: 'Escape tower', r: .5, h: 3.4, dry: 380, nose: true, les: true, desc: 'On the capsule. Backspace twice in flight: pulls the capsule clear'},
```

- Passes `isTop` as is (`nose` + `r <= .65`), so the builder's capsule-top dot already takes it. Add a mesh branch before the `p.nose` branch in `partMeshes` (lattice mast + small nozzle ring), and keep it out of the main stack (`bldNodes`: only the `'t'` node when `p0.les`).
- `abort()`: only when `R.st === 'fly'` and `R.bot < STAGES.length - 1`: `while (R.bot < STAGES.length - 1) dropStage();` then `R.vel.addScaledVector(nose, hasTower ? 45 : 8)`, `R.lit = false`, `R.thr = 0`, `R.chute = 1`, `FLOG.abort = true`, hint. Two presses of Backspace within 2.5 s (same pattern as `stageKey`; Backspace does nothing in flight today, flight.js:692). Backspace is already in the net.js:158 list of keys that only the authority may use.
- Snapshots already carry `bot` and `ch`; nothing new to sync or save.

### F7. Share a design. S

Two buttons in `.btop`: **Copy code** (`'LSP1.' + btoa(unescape(encodeURIComponent(JSON.stringify({n: name, p: parts, c: paint}))))` to the clipboard, with a text box fallback) and **Paste code** (decode, `Array.isArray(p) && p.length <= 60 && p.every(partOk)`, then `bldSet`). In a crew, a "Keep the crew ship" button saves `NET.crewShip` into `ye-ships`. Add a hint when Load or Paste fails `partOk`.

### Small fixes to fold in

- B4: `stackFins()` returns a strength (0, 1, 1.6 with big fins); area term `4 * rS * k`, lever `+ .5` for big. Re-run a guide ascent of Mega Lifter and Atlas Pro after it.
- B6: reword the docking port ("Looks the part: the capsule's nose does the docking").
- B11 with F4.

### L1. Cabin interior only when you can see it (lag; hand to whoever owns performance). S

`buildCapsule`: add everything after the "inside:" comment (flight.js:852 on) to a sub-group `gi` (`g.userData.inside = gi`), not the chute. `flightVisuals`: `gi.visible = (R.on && C.in && C.view === 'in') || G.O.distanceTo(R.pos) < 20`. Crew avatars are children of `scene` (net.js:76) and the cabin light is its own object (flight.js:897), so neither is affected; `explode` moves the whole group, fine. The first 13 children of the capsule group are the outside (shield, shell, window frames, glass, hatch frame and detail, nose rings, band, 4 RCS blocks). Measured: 258 → 162 draw calls in the Low orbit chase view; more on Medium/High (shadow pass).

### Left out on purpose

Second capsule types, wings, rovers, heat shields, struts, action groups, staging order editing, tank length slider, crossfeed, science instruments (career's call), suits.

---

## 11. Testing ship work headless

- The builder opens from the main menu without starting the world: `document.getElementById('menuBld').click()`, then `H.tick(p, 2)`; one preview frame costs little. `H.shot(p, file, {canvas: '#bldC'})` for the preview, `H.shotPage` for the whole editor. Use a 1280x720 viewport.
- Real mouse flow works with `page.mouse` (press a catalogue button, move, click a dot); call `H.tick` after moves, because hover is handled once per frame in `bldRender`. See `ships/bld3.js`.
- `bldLaunch()` from the menu builder starts the game in about 1.2 s without rendering; then `H.tick(p, 8, {render: false}); H.buildTerrain(p)` before a picture.
- Read `BLD.st` (layout), `shipStats(BLD.st)`, `#bldNum .bwarn div` (warnings), `STAGES` after `shipApply`.
- Use the bare globals (`shipApply`, `resetRocket`), not `YE.*` (B12).
- Checks worth scripting after the work: every `SHIP_PRESETS` entry lays out with no warnings; `shipStats` totals for the presets match the table in 2.1 (unless a preset was changed on purpose); a `ye-ships` entry saved before the change still loads; a design with every new field survives `cloneParts`, `JSON` round trip and `partOk`; an old-shape design (no new fields) gives the same `STAGES` numbers as before; `H.launch(p, {ship})` to orbit for one preset with boosters; `TANKM` size stays flat while clicking swatches.
- Bump the `?v=` tags of every changed script (index.html:320-334).

## 12. Notes-file corrections (`docs/notes/yeship.md`)

- Line 118 says the builder selects "via raycast on `userData.pi`": picking is analytic (`bldHit`); only the capsule look sets `userData.pi` and nothing reads it.
- Line 176 says 30 parts: there are 35.
- Line 179 says paint is saved in `ye-ship`, designs and flight saves: true for saved designs only, because of B1.
