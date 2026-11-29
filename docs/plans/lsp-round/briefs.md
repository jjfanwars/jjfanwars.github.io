# Decision briefs from the mapping agents (unreviewed)

## harness

Harness built and proven: `smoke.js` passes in 27 s with zero console errors, and I viewed all three PNGs (hangar on foot, ship over the planet, orbit with HUD). The repo is untouched.

Files, in D = /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp
- D/harness.js
- D/HARNESS.md (full API, every YE hook and flag with file:line)
- D/smoke.js, D/example.js
- D/out/smoke-1-site.jpg, D/out/smoke-2-orbit.jpg, D/out/smoke-3-orbit-hud.jpg

EXAMPLE (`node example.js <worktreeRoot> <outDir>`, 34 s)
```js
const H = require(D + '/harness.js');
(async () => {
  const g = await H.open({root: ROOT});   // serves ROOT; ?noprops, Low, 800x450
  const p = g.page;
  try {
    await H.start(p);                      // menu -> on foot
    await H.shot(p, OUT + '/site.jpg');    // canvas; returns mean/max/dark
    await H.launch(p);                     // real flight, ascent guide on
    for (let i = 0; i < 60; i++) {
      await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); });
      await H.sim(p, 5);                   // whole frame loop, no GPU
      const s = await H.state(p); if (s.st !== 'fly' || s.pe > 70000) break;
    }
    await p.evaluate(() => { YE.setWarp(0); C.view = 'out'; });
    await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
    await H.shotPage(p, OUT + '/orbit-hud.jpg');   // canvas + HUD
    console.log(await H.getInfo(p), g.errors);
    await H.jump(p, 'moonWalk');           // any YE.TESTS key
  } finally { await g.close(); }
})();
```
Also: `stepFlight(page, seconds, dt)`, `serve`, `setGfx`, `key`, `bench`, `memMB`, `syntaxCheck(root)`.

TIMINGS (Low / Medium / High, 800x450)
- open 6 s; start 12 / 27 / 28 s
- frame on foot 1.4 / 1.8 / 2.0 s; orbit 0.28 / 0.35 / 0.4 s; Low at 1280x720 2.5 s
- shot = one frame; shotPage with `frames: 0` 60 ms
- stepFlight: 5 s of physics in 5 ms; sim: 7 ms per frame
- real launch to 80 x 79 km orbit, hands-free: 15 s wall; missions hop, space, orbit complete
- memory 1.3 / 1.7 / 1.8 GB
- draw calls / triangles on foot: 630 / 1.46 M, 1091 / 2.19 M, 1784 / 3.63 M; props add about 650 calls and 1.6 M triangles

PITFALLS
1. Pointer lock caused the notes' "out of memory" and "screenshot times out". `page.evaluate` carries a user gesture, so `lockPointer()` really locks; headless Chromium then redraws flat out (10+ GB, kill after 10 minutes). The harness removes `requestPointerLock` before load. Never click the canvas with `pointerLock: true`.
2. GPU work is asynchronous: in-page timings read 20 ms for a 1.4 s frame. Use `tick`/`getInfo`, or `__H.sync()`.
3. `RND.info` resets per pass; only `getInfo` gives whole-frame numbers.
4. The adaptive-quality code (game.js:1296) reacts to slow frames; manual rAF mode (default) neutralises it.
5. `TAA.gap = 1e9` is set by `start`; set it again after a reload.
6. `YE.TESTS` jumps set `FLOG.test` (flow.js:72): missions do not count. Use `launch()` for career work.
7. `stepFlight` skips `FLIGHT.visuals` (missions, saves); use `sim`.
8. 800x450 is the narrow layout and HUD panels overlap; use 1280x720 for UI.
9. Toasts and hints use real-time timers, so they linger after a fast `sim`.
10. Call `settle` after teleports, or exposure is wrong.
11. Flags: only `?noprops` (models.js:11) and `?relay=` (net.js:14). No `?notrack` in space/.
12. `open` waits for 3 GB free RAM and one of 3 slots; a watchdog closes the browser under 1.5 GB free. Always `g.close()` in `finally`.
13. If you change the main menu: `start(page, {play: '#button'})`.

CONSOLE ERRORS ON A CLEAN BOOT: none (no console.error, page errors, failed requests or 404s; all three levels, with and without props).
Warnings already there, verbatim:
- `THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.`
- `[.WebGL-0x…]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels`

Syntax check: `cd space && for f in *.js; do node --check "$f"; done` (all 16 pass).

## map:ships

DECISION BRIEF: MORE CUSTOMISABLE SHIPS

Full map: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/map-ships.md
Test scripts and pictures: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/ships/

FACTS THAT CONSTRAIN THE DESIGN
1. Paint is broken in flight today. world.js:399 wraps shipApply with two parameters and drops paint, so the launched rocket, the capsule colour, ye-ship, flight saves and crew sync always carry the default scheme, and the builder forgets your paint when reopened. Reproduced: red chequers in the builder, white rocket on the pad.
2. A design is a flat list of parts, top to bottom, under one fixed capsule. Decouplers split stages; one engine per stage; side sets are 2-4 identical stacks on a host part; fins, legs and RCS are flags drawn four times. Physics reads only per-stage sums. No lift, heat damage, electricity or crossfeed.
3. The capsule cannot change shape this round: y 21.6-26.1 and the cabin (CAB, SEATS) are hard-coded in about 55 places across 6 files; walking, the Pilot-seat authority, docking and station entry stand on them. Only its outside, the top slot and its constants are free.
4. Compatibility: unknown fields on a part or in paint are safe everywhere (partOk passes them, PAINT0 fills defaults). An unknown part key rejects the whole design silently (saved designs, flight saves, crew sync): never rename or remove keys, and bump every ?v= tag. The same parts list must keep giving the same stages, because saves and snapshots index fuel by stage. New per-part options must be added to stripD (build.js:175).
5. Tank textures leak: TANKM is keyed by the whole paint and never pruned. Five keystrokes in the name box took it from 23 to 58 textures, 149 MB of canvas.
6. Big fins have no physics effect; the docking port part does nothing; legs cannot reach under engines taller than 2.45 m and the warning gives wrong advice (the Deep Space preset ships with it); undo ignores paint.
7. The catalogue is one 3327 px column with Paint at the bottom. The action bar (bldActs) is the ready place for per-part options.
8. Lag: the cabin is 111 of the rocket's 157 meshes and is drawn in every view. Hiding it cut an orbit frame on Low from 258 to 162 draw calls.

PROPOSALS, RANKED
1. Make paint work: the colours you picked, in flight, in saves, in the crew. world.js:399 (forward all arguments); flight.js tankMat (prune the cache); build.js bldPush/bldUndo. S. No risk.
2. Paint shop: four more patterns, finish (paint, gloss, steel), a badge and the name drawn once, fin and adapter colours, parachute colours, flame colour, Parts and Paint tabs. flight.js PAINT0, tankMat, shipLayout, partMeshes, plumeSet, applyCapPaint; build.js bldInit (environment map: without one steel renders charcoal, tested), bldCatalog, bldPaintUI; index.html CSS. S-M. Low risk; keep #bldPaint inside #bldParts (station.js:279 needs it).
3. Per-part options: colour (d.c), flame per engine (d.fx), thrust limit (d.lim), 6 side boosters (fits every pairing tested; 8 overlaps). build.js bldActs, stripD, bldPlace; flight.js stageEngine, partMeshes, sideStage; station.js:74. M. Low risk.
4. Legs that fit: leg length follows the engine under the tank. flight.js shipLayout, legSet; build.js:146. S-M. Low risk.
5. Three parts, data only, already run through layout, stats, meshes and the catalogue: 5 m nose cone, Rhino 3.8 m vacuum engine (420 kN, Isp 215/348, 1.9 t), small cargo bay (station.js must test cat === 'cargo', not k === 'bay'). S. Risk: stale tabs in a crew.
6. Share a design as a text code, plus "keep the crew ship". build.js, index.html. S. No risk.
7. Hide the cabin when the camera is outside. flight.js buildCapsule, flightVisuals. S. Low risk.
8. Escape tower and Abort (Backspace twice): top-slot part, abort() built on dropStage, parachute armed. flight.js. M. Low risk, nothing new to sync. A stretch, but the best new toy: a failed launch becomes a saved crew.
9. Small fixes: big fins count, docking port text, pattern buttons overflow.

Build 1-7 and 9 in the session, 8 if time allows. Say no to other capsules, wings, rovers, heat shields, struts, action groups, a staging editor, tank sliders and crossfeed. A satellite payload for the small bay is worth doing only if career gets satellite jobs (M, station.js).

NOT VERIFIED
- Nothing is implemented. Six boosters, the new parts, the steel finish and the cabin saving were tried with page-only patches; items 2-4 and 8 are designs.
- GPU cost of the builder on a real laptop (it renders every frame, antialiased, at up to 2x pixels).
- The cabin saving on Medium and High (measured on Low only).
- Stale-client behaviour in a crew: read from the code, not run.
- Six boosters were drawn, not flown or dropped.

## map:career

CAREER / GAMEPLAY LOOP: decision brief

Full map: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/map-career.md (553 lines). Repo untouched. Prototype scripts and logs sit beside it (career-inpage.js, career-proto.js, career-proto2.js, career-probe.js, out/career/).

FACTS THAT CONSTRAIN THE DESIGN
1. Nothing is earned today: all 35 parts are free, the default Lucas I already flies to the Moon and back, and 34 missions (not 30) pay nothing.
2. Every world costs about the same delta-v (fly by 4.1-4.3 km/s, land 4.6-5.2; the Moon is the dearest round trip at 6.2). Distance only adds coast time. Progression must come from part unlocks, payload and pay, not "bigger rocket, farther world".
3. Orbit really needs 3.4-3.7 km/s of builder delta-v with lift-off TWR over 1.3 (10 rockets flown on the ascent guide). build.js:9 DV_NEED says 2.9: a Tank M + Hopper lights "Orbit" green and falls back. The first four rows are 0.4-0.6 km/s short.
4. A capsule on one Flea reaches 45 km and lands on its chute 3.6 km from the pad, so First hop, Touch space and Safe return all complete on flight one.
5. Sandbox saves can stay untouched with zero edits: remapping five keys (ye-mis, ye-ship, ye-flight, ye-world, ye-sci) through Storage.prototype works; verified byte-for-byte. Plain wrapping cannot do it: misSave, partOk and SAVE_K are consts.
6. Clean choke points exist: stage() is the only way to light an engine on the pad (launch gate); the pad-to-fly edge happens once (charge); LAUNCH and FLOG are saved whole, so career data on them survives revert and Continue. resetRocket has 17 call sites: never charge at roll-out.
7. There is no startGame: all seven ways in end in $('play').click().
8. Multiplayer: every client runs its own mission poll on the mirrored rocket; Net.on keeps one handler per type (wrap, don't re-register); host-to-all messages need no relay entry.
9. Leaving pointer lock pauses the game unless the overlay is #misL or #test: career screens must pause on purpose, like the builder. Hangar F-prompts only work within 30 m of the hangar; a desk in mission control works with a second hideHud wrapper (proven).

PROPOSALS, RANKED
1. Two quick fixes, do regardless (S, no risk). DV_NEED to 3500 / 4300 / 4600 / 5300 / 6500 (build.js:9). world.js:399 drops shipApply's paint argument, so builder paint never reaches the rocket: pass all arguments.
2. Money loop (M, low risk; prototyped end to end). New space/career.js plus one script tag before polish.js. Menu segment Career | Sandbox; storage remap; prices by formula (new parts priced automatically); start 3,000; starter "Flea Hopper" 1,060; pad gate in stage(); charge at lift-off; automatic refund of whatever is still attached at the first safe Home touchdown, scaled by distance; the 34 missions pay as "Firsts"; payday block on the flight report; funds line in #hud; cost in the builder (wrap partStat, bldPanels). Revert returns the money; a top-up to 1,500 means no dead ends. First flight measured: 3,000 → 4,140 and 21 science.
3. Science and tech tree (M, medium: balance). Science from first-time discoveries (place × situation, banked at once), Firsts, and the existing station lab. 11 nodes, 554 science of about 820 available. First three: Staging 8 (Decoupler, Hammer, Mini tank XL), Rocketry 18 (Tank S, Tank M, Hopper), Upper stages 30 (Swift, Tank L, Mule). Locks in the builder only (wrap bldCatalog, bldAdd, bldHold, bldRadial, bldSide, bldCargo, bldLaunch). Measured: orbit is just possible at Staging (1,910, 115 m/s spare), comfortable at Rocketry (2,110), Moon at Upper stages (3,130-3,990).
4. Contracts (M, medium). Three offers, two active, no deadlines; eight templates built on existing flags (tourist, altitude record, precision landing, fly-by, sample return, satellite, resupply). Same shape as missions, so the card and toasts work. One "Program" overlay on J with Contracts / Research / Firsts; F at the mission-control reception desk.
5. End goals (S). Two new Firsts: Outpost (a station around another world) and Grand tour. Stations are the mid-game money sink (about 10,000 per module launch).
6. Host-owned career in rooms (M, high risk: untested). Host's save; guests get a copy and write to a scratch prefix; only the host changes the books; guests send small requests (on-foot flags, research, own-ship cost and refund). Until this lands, rooms should run sandbox rules.

First six Firsts: hop 300, space 500, safe return 600, orbit 2,000, lap 800, come home 1,500 (science 2, 3, 3, 8, 4, 6).

Tight spot: one unreverted crash on the orbit rocket leaves 1,670, exactly one tourist hop short. Start at 4,000 if playtests pinch.

NOT VERIFIED
- Multiplayer: code reading only.
- Hand flying: all orbit numbers are autopilot; teenagers need more margin.
- Economy past flight three is arithmetic, not played.
- Contract templates beyond the tourist ones were not run.
- In-memory mode switch needs a default-ship fallback when a key is missing (the prototype missed it).

Also seen: joining a room overwrites the guest's saved stations (net.js:248); hangar sign still says "YE SHIP"; inside.js is missing from the notes.

## map:planets

PLANETS: DECISION BRIEF

Full map: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/map-planets.md (P-numbers below refer to its section 14)
Pictures: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/shots/

This pass re-checked the map against the code and nine pictures. The substance held; six mission.js line citations were a few lines off and are fixed in the file. The repo is untouched.

FACTS THAT CONSTRAIN THE DESIGN

1. Home sits at the origin for ever and every other body is a circular-orbit satellite of Home (bodyState game.js:56; the same orbit maths is repeated in satPos/satVel, flight.js:14-16). The sun is a constant direction (SUN, game.js:40) used in every shader. There is no sun frame, so no second planet and no moon of a moon without rewriting predict (one frame level, mission.js:14-41), domBody (first match, flight.js:29) and transferTo (Home orbit only, nav.js:55).
2. Another satellite of Home is cheap. Gravity, SOI, landing, walking, prediction, map, Tab targeting, transfers, mission flags and saves all loop over SATS. It needs: append to SATS (saves store the BODIES index), a craters array, a heightAt branch (game.js:137, otherwise it silently gets the Moon's terrain), a colorAt branch, the material loop and tKind (game.js:785), and a rock tint. Limits: 8 satellites (mission.js:12), no overlapping SOIs.
3. Only Home has air. airAt (flight.js:8) and about 15 call sites hard-code PLANET (rocketStep 379/391/431, debrisStep 477, heatStep mission.js:303, predict mission.js:30). Rust's "atmosphere" is a visual-only post pass (hazeM, game.js:395-414) on Medium/High; on Low its sky is black.
4. All satellites share one compiled terrain program, so new looks cost no shader compile.
5. Only the Moon has a far impostor (MI, flight.js:1005-1045). The other four are flat-colour balls in the map (mission.js:83) and blurred blobs on approach. FAR = 6e7 (game.js:229), so a world more than 60,000 km away is not drawn at all (confirmed: Ember from Frost).
6. Nothing is ever big in a sky: the Moon is 21 px wide from Home, the rest 2-7 px. No eclipse is geometrically possible with the current constants.
7. Chunk builds exceed the per-frame budget on every world: Home 2.5-3.1 ms, Moon 8-9 ms, others 4-6.6 ms against 3-4 ms, and updateTerrain always builds at least one (game.js:925-931). Satellites compute 2401 heights per chunk for an 8-cell horizon margin (game.js:815). This is CPU stutter on approach and landing, independent of the GPU.
8. Art, keep: Home's terminator from orbit, the site sunset, low-sun surfaces on Moon and Rust, Frost's sun glint, the far Moon.
9. Art, fix:
   - Home from orbit is a toy globe: clipped white cloud cut-outs, beige land with no relief.
   - Frost's cracks are marker-pen loops, the worst artefact in the game.
   - Ember on foot is a grey Moon (auto exposure lifts the basalt), and its night side is one orange blob.
   - Rust from low orbit is mush under olive haze.
   - Night sides are black, with nights of 19 hours to 7 days.
10. There is no biome concept. Science exists only in the station lab (SCI, inside.js:168).

PROPOSALS, RANKED

1. P1, orbit look pass. Size S-M, risk low-medium, game.js only, no new draw calls. Every flight's main view stops looking like clay.
   - Distance-scaled normal exaggeration at the normal_fragment_maps hook (769), plus scale-aware AO in Node.build (834).
   - Home palette in colorAt (153-180) and deeper shelf tint in waterMat (798).
   - Cloud brightness scaled down above 60 km in atmoM (388).
   - Frost cracks replaced by stretched ridged lineae (GLSL_TDET 704-706).
   - Ember lava mask per pixel (707-709) and a per-body exposure key.
   - Thinner, tan Rust haze (HAZE, 397).
   - Needs before/after pictures of the keep-list.
2. P7, cheaper moon chunk builds. S, low. Skip the horizon margin on the 3 finest levels on Medium/High, or cut it to 4 cells: Moon 8-9 ms to about 5. Real lag relief.
3. P3, real globes for every world, far and in the map. M, low-medium, no frame cost. Generalise MI/moonBake/moonFar into a per-body bake queue, with a lava mask in alpha for a glowing Ember night side; texture MAPV.sm; raise FAR to 2e8.
4. P2, rings for Frost. S-M, low, 1 draw call. A tilted inertial ring mesh, a ring shadow on the ice in TERR_OBC, a map ring and a "fly through the ring" flag. Makes the farthest world the prize.
5. P6, biomes and ground samples. S, low. biomeAt beside colorAt, shown in #hLoc; F takes a sample into the existing ye-sci store. This is the hook career science needs.
6. P5, playable night sides. S, low. Home-shine ambient and a starlight floor in updateLight (1245-1250); fix the hemisphere light's up vector.
7. P4, real thin air on Rust. M, medium, touches the flight core. airAt(alt, b) and the ~15 Home-only sites; per-body hazeM; aerobraking and chute landings. Only with a second engineer, and Home's numbers must stay bit-identical.
8. P8, a ringed giant in the sky. S-M, visual only, unreachable. Optional tease.

Build 1-6 with one engineer; add 7 with a second. Defer scatter (P9), aurora and eclipse (P10), and a sixth landable world: five under-delivered worlds beat six.

Free fix: Tab to the Moon in the map throws (mission.js:104 reads fb.desc; MOON has none).

NOT VERIFIED

- Any GPU frame time: software GL only, so GPU costs are structural estimates.
- High graphics, and the photoscanned boulders (?noprops was on for every picture).
- Particles in motion.
- The Rust chute-landing speed and the giant-planet tide sums, which are hand calculations.
- The map path-colour bug, which is read from code and not seen.

## map:loop

LOOP PLAYTEST: DECISION BRIEF

Full map: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/map-loop.md
Screenshots (33, all viewed): /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/shots-loop/
Scripts and logs: /tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/loop/
Repo untouched; no browser of mine left running.

FACTS THAT CONSTRAIN THE DESIGN (played headless through the real frame loop unless marked "code")
1. The first 90 s work: First hop at T+0:31, Touch space at T+1:27. Then silence. Safe return takes 14:00 at ×1; 12 minutes are passive and 5:51 is under the parachute. Nothing teaches `.` until mission 5. With warp the same flight is 2:05.
2. Three first-flight traps:
   - Obey "Out of fuel. Space: next stage" and let the upper stage burn: by T+8:56 you are at 798 km on an escape path. Lost for good, no warning.
   - The card says "pad, east of you" with no compass or marker. The hangar rocket straight ahead (10 s walk, F seats you as Pilot) is the better route and is never mentioned.
   - After a splashdown 31 km out, "F: get up" leads through the hatch onto the sea. The exits (B, Esc then Recover, Backspace in the seat) are not on screen.
3. Nothing is earned: a toast, a chime, a tick. Stars and stats are computed and thrown away. All parts, 10 presets and the Test-mode teleports are free from second 0.
4. Flight end has no "next". The report hides after 14 s, and its buttons cannot be clicked while the mouse is grabbed (code). The best relaunch, Backspace in the seat, is hidden.
5. Every orbital flight repeats a 5:36 ascent, 76 s at the ×4 cap. At ×10 the guide reaches the identical orbit with identical fuel (80.1 × 79.2 km, 6,604 kg; Hopper, Heavy and Sparrow also fine). At ×50 it gets sloppy. A parachute descent at ×50 lands at the same 5.6 m/s.
6. Past orbit the game is good: Home orbit to Moon orbit is 5 clicks and about 80 s (Transfer, Auto-burn, Next pull, Circularise).
7. The mission card reads the per-flight log and switches mission mid-flight. After landings it shows wrong steps, and "best so far 3 of 4" for missions never tried.
8. Seats 2 and 3 have no job. Missions tick separately on every client (from map-career.md, not retested).

PROPOSALS, RANKED
1. Fix three real bugs (S each, low risk).
   - Warp-bar click before re-entry sends the capsule to 1e43 m. `flightStep` (flight.js:484-498) integrates a whole frame with coast steps; the guard (polish.js:64) runs one frame late.
   - Delete, Circularise or Transfer during an auto-burn leaves the engine at 100% (nav.js:38-43).
   - A rocket with TWR under 1 says "Liftoff!", then after staging the upper stage hovers 15 m over the pad (flight.js:349, 372, 386).
2. First-ten-minutes fixes (S each, low risk).
   - New players start in the Pilot seat: wrap `$('play').onclick` (game.js:1352), then `resetRocket/board/toPilot`.
   - Hangar step text and a pad marker (mission.js:195; `#rTag` flight.js:633).
   - Escape guard, and "X: engine off" in Safe return (mission.js:199, 234).
   - Warp coach hint; fill the empty NEXT cell with "Lands in …".
   - No hatch at sea (`cabinAct`, flight.js:1003). Mash guard (`stageKey`, flight.js:355).
3. Lift the ×4 cap where the computer flies (S, low to medium risk). In `warpCap` (flight.js:706): ×10 under guide or auto-burn, ×50 under a full canopy. Ascent 76 s becomes 34 s; the parachute 91 s becomes about 5 s.
4. Debrief card that answers "what next" (M, low risk). Replace the auto-hiding report (`repShow`, polish.js:43, wrapped at boot like flow.js:55). It frees the mouse and gives every action a key: Fly again (same rocket, pad, seat), Next mission (with a time badge), Builder, Space Centre. Show it after a crash too, instead of the 4 s eject (flight.js:526, 534). Career payouts land here.
5. Mission repairs (S). Pin the card to the mission the flight started with (`FLOG.cur`), write step numbers into the markup, rewrite the Orbit steps for the guide, add time badges to `MISD` (mission.js:261-277).
6. Records and a collection (M, low risk). New `ye-rec`, written from `FLOG` in `repShow` and `misComplete` wrappers. Stars per mission in the J list, a records board in the hangar (world.js:209 pattern), patches on the mission-control wall, chapters in the list.
7. Career (L). Build map-career.md's design on top of 4-6. The loop needs: a first flight under 3 minutes, payout and first spend on the debrief, Test mode hidden in Career, contracts sized 5-10 minutes plus long ones, a free "undo this flight", and `DV_NEED` fixed (build.js:9).
8. Launch to orbit (M, medium risk). Once proven, time-lapse the real guide ascent (`FLIGHT.step` loop, `guideAuto` per substep, nav.js:210) through the real lift-off path. Try proposal 3 first; it may be enough.
9. Space Centre hub screen (M, low risk). A DOM page after Play, Recover or a crash: next goal, pad, hangar, missions, records, crew, career.
10. Things left behind (M, medium risk). Flags and landers in `ye-marks`, rebuilt with `lmAdd` (places.js:13). Then seat jobs: Engineer stages, Navigator plans.

Ten smaller bugs are in section 7 of the map.

NOT VERIFIED
- Real-browser feel, sound, pointer lock (the harness removes it), trackpad use of the builder.
- Hand landings on other worlds, docking, how a multiplayer flight ends.
- ×10 for side-booster or high-TWR ships: Atlas Pro ended 127 × 124 km with no baseline.
- One auto-burn Moon transfer missed its planned pass by about 1,000 km; cause not investigated.