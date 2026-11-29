# Lucas Space Program: headless test harness

Files (all in `/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/`):

- `harness.js`: the module. Only needs `playwright` (preinstalled; never run `playwright install`).
- `smoke.js`: proof run. `node smoke.js <repoRoot> [outDir]`, about 30 s, exit code 1 on any failure.
- `example.js`: the script below.
- `out/smoke-*.jpg`, `out/example/*.jpg`: pictures from the last runs.

Line numbers below are for the repo as of 29 Nov 2026 (`/home/user/jjfanwars.github.io`).

## Copy-paste example (run and checked: 34 s)

```js
// node example.js <repoRoot> [outDir]
const path = require('path');
const H = require('/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp/harness.js');
const ROOT = path.resolve(process.argv[2] || process.cwd());            // your worktree root (the folder that holds space/)
const OUT = path.resolve(process.argv[3] || path.join(ROOT, '..', 'lsp-out-' + path.basename(ROOT)));

(async () => {
  const bad = H.syntaxCheck(ROOT).filter(r => !r.ok);                    // node --check space/*.js
  if (bad.length) { console.log('SYNTAX', bad); process.exit(1); }
  const g = await H.open({root: ROOT});                                  // serves ROOT, boots ?noprops on Low, rAF under test control
  const p = g.page;
  try {
    await H.start(p);                                                    // menu -> on foot at the space centre
    console.log('site', await H.shot(p, path.join(OUT, 'site.jpg')));    // canvas only; mean < 2 = blank frame

    await H.launch(p);                                                   // real flight: pad 1, Pilot seat, SAS guide (ascent autopilot), engine lit
    let st;
    for (let i = 0; i < 60; i++) {                                       // 5 s of frames per call, at x4 while the engine burns
      await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); });
      await H.sim(p, 5);                                                 // whole frame loop, no GPU: missions, saves, autopilot all run
      st = await H.state(p);
      if (st.st !== 'fly' || st.pe > 70000) break;
    }
    console.log('orbit', st.st, 'ap', st.ap, 'pe', st.pe, 'game t', st.t, 'missions done', st.done);

    await p.evaluate(() => { YE.setWarp(0); C.view = 'out'; });          // chase camera
    await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);  // camera, terrain for the new place, exposure
    console.log('orbit shot', await H.shotPage(p, path.join(OUT, 'orbit-hud.jpg')));  // canvas + HUD
    console.log('info', await H.getInfo(p));                             // draw calls / triangles of one whole frame

    await H.jump(p, 'moonWalk');                                         // any YE.TESTS key (sets FLOG.test: missions stop counting)
    console.log('moon', await H.shot(p, path.join(OUT, 'moon.jpg')));
    console.log('errors:', g.errors);                                    // console.error, pageerror, failed requests, HTTP >= 400
  } finally { await g.close(); }                                         // always: closes the browser and the server
})().catch(e => { console.error(e); process.exit(1); });
```

Result of that run: orbit 80.1 x 79.1 km at game time 347 s, missions `hop`, `space`, `orbit` done for real, no console errors.

## API

| Call | What it does |
|---|---|
| `serve(root, port)` | Static server for a repo root (`/space/index.html`, `/three-r170.js`). Port 0 or missing = any free port. Returns `{url, port, hits, missing, close()}`. No caching, range requests, correct MIME types. |
| `open(opts)` | Launches headless Chromium, loads the game, waits for `boot()`. Returns `{browser, context, page, errors, warnings, logs, url, bootMs, peakMB, minFreeSeenMB, killed, close()}`. Give `url` (from `serve`) or `root` (then it serves by itself and `close()` stops the server too). |
| `start(page, {gfx, play, sky})` | Menu to play, on foot at the space centre. `gfx` `'low'` (default), `'med'`, `'high'`. Runs the sky bake, builds terrain, renders one frame, settles exposure. `play` = selector of the button to click (default `#play`). `sky: false` = no star map, faster. |
| `tick(page, n, {dtMs, render})` | Runs `n` whole game frames now. `render: false` skips the GPU world render (everything else runs). Returns wall ms. |
| `sim(page, seconds)` | `tick` without rendering, 50 ms frames. Game time moved = seconds x `G.warp`. |
| `stepFlight(page, seconds, dt, {warp})` | The notes' recipe: `G.t += dt*warp; bodyState; FLIGHT.step(dt)`. Physics, autopilot and warp guard only. No missions, saves or HUD (those live in `FLIGHT.visuals`: use `sim`). Returns `state`. |
| `state(page)` | Plain numbers: `t, warp, st, body, stage, fuel[], alt, speed, ap, pe, sas, seat, view, test, mission, done[]`. |
| `launch(page, {guide, ship})` | A real flight (not test mode): new rocket on pad 1, Pilot seat, engine lit, SAS guide unless `guide: false`. `ship` = a `SHIP_PRESETS` name. |
| `jump(page, name)` | `YE.TESTS[name]()`, then camera, terrain and exposure. |
| `buildTerrain(page, ms)` | Builds terrain for the current camera (on foot or flight). `YE.prebuild()` only does the on-foot camera. |
| `settle(page)` | One `render(10)`: auto exposure snaps to the view. Use after a teleport or a time-of-day change. |
| `shot(page, file, {frames, canvas})` | Renders 1 frame and saves the canvas (`toDataURL` in the same task). Returns `{file, w, h, mean, max, dark, ms}`. `canvas: '#bldC'` for the builder preview. |
| `shotPage(page, file, {frames})` | Canvas plus DOM (HUD, menus, map labels). `frames: 0` = no new render (DOM-only change, 60 ms). |
| `getInfo(page)` | Draw calls, triangles, geometries, textures, programs, `frameMs` for ONE whole frame (see pitfalls). |
| `bench(page, n)` | `YE.bench(n)`: ms per world render. |
| `setGfx(page, v)` | Same as the menu buttons. |
| `key(page, code)` | Dispatches keydown/keyup with `e.code` (`'KeyM'`, `'Digit5'`, `'Space'`, `'Escape'`). |
| `memMB()` | `{chromeMB, gpuMB, rendererMB, procs, freeMB}` for the machine. |
| `syntaxCheck(root)` | `node --check` on every `space/*.js`. Returns `[{file, ok, err}]`. |
| `evalJS(page, fn, arg)` | `page.evaluate`. |

`open` options: `query` (default `'noprops'`), `viewport` (default 800x450), `gfx` (written to `ye-set` before load, default `'low'`), `storage` (`{key: object}` seeded once per tab, so `page.reload()` keeps what the game saved), `clearStorage`, `raf` (`'manual'` default, or `'timer'`), `pointerLock`, `minFreeMB`, `needFreeMB`, `slots`, `args`.

In the page, `__H.tick(n, dtMs)` and `__H.sync()` (waits for the GPU) are available inside your own `page.evaluate` calls.

## Chromium flags

`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --no-proxy-server --autoplay-policy=no-user-gesture-required --mute-audio --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows`

WebGL2 also works here with no flags (Playwright's headless shell already passes `--use-angle=swiftshader-webgl --enable-unsafe-swiftshader`). Renderer string: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`, max texture 8192, float colour buffers available. Chromium 158 headless shell, Playwright 1.63, Node 22.

## Query flags in the game

- `?noprops` (`space/models.js:11`): skips the GLTF site props and boulders. Default in the harness.
- `?relay=ws://127.0.0.1:8787` (`space/net.js:14`): relay override, localhost only.
- There is no `?notrack` in `space/` (that flag belongs to the main game's `index.html`); `space/` has no tracker.

## Timings measured here (4 CPUs, software GL, 800x450, `?noprops`)

| What | Low | Medium | High |
|---|---|---|---|
| `open` (boot to menu) | 6 s | 6 s | 6 s |
| `start` (first frame compiles shaders) | 11-12 s | 27 s | 28 s |
| One frame, on foot at the space centre | 1.4 s | 1.7-1.8 s | 1.8-2.2 s |
| One frame, 80 km orbit chase view | 0.28 s | 0.35 s | 0.4 s |
| One frame, walking on the Moon | 0.65 s | 0.8 s | 0.85 s |
| `shot` | one frame + 0.05 s | same | same |
| `shotPage` | one frame + 0.1 s (60 ms with `frames: 0`) | same | same |
| Chromium memory (all processes, RSS) | 1.3 GB | 1.7 GB | 1.8 GB |
| Draw calls / triangles, on foot | 630 / 1.46 M | 1091 / 2.19 M | 1784 / 3.63 M |
| Draw calls / triangles, orbit | 257 / 0.34 M | 379 / 0.25 M | 498 / 0.29 M |

- Low at other sizes, on foot: 480x270 0.94 s, 1280x720 2.5 s per frame.
- `jump`: orbit 4 s, moonWalk 7 s (5.7 s of that is building Moon terrain).
- `stepFlight`: 5 s of flight in 5 ms; 60 s in 33 ms.
- `sim`: about 7 ms per frame, so 5 s of frames (100 frames) in 0.2-0.7 s.
- Real launch to an 80 km orbit with the ascent guide, through `sim` at x4: 15 s wall, 127 s of frames, 342 s of game time.
- Without `?noprops` (Low, on foot): 34 `.glb` files, 1278 draw calls / 3.08 M triangles (the props add about 650 calls and 1.6 M triangles), 1.6 GB.
- `smoke.js` end to end: 27 s. `example.js`: 34 s.

## Console errors on a clean boot

None. Zero `console.error`, zero page errors, zero failed requests and zero 404s, with and without `?noprops`, on Low, Medium and High, through boot, start, jumps, a launch to orbit, the map and the builder.

Warnings that are already there (not errors, ignore them):

- `THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.` (three-r170.js:6), once at boot.
- `[.WebGL-0x…]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels` (up to 4 times). Comes from `readPixels`, which the harness and `YE.bench` use to wait for the GPU.

## Useful hooks

Every top-level `const`, `let` and `function` in `space/*.js` is a global of the page (classic scripts), so `page.evaluate(() => TAA.gap)` works with bare names. `YE.*` is the documented subset:

- `space/game.js:1366`: `YE.bench(n)`, `YE.prebuild(ms)`, `YE.placeAt(x, y, z, yaw, pitch)` (site coords: x east, y up, z south), `YE.G`, `YE.P`, `YE.SET`, `YE.RND`, `YE.POST`, `YE.cam`, `YE.scene`, `YE.site`, `YE.PLANET`, `YE.MOON`, `YE.heightAt`, `YE.spawnPlayer`, `YE.setupPost`.
- `space/flight.js:1096`: `YE.TESTS`, `YE.testMenu`, `YE.FLIGHT` (`step/camera/visuals/hud`), `YE.R` (rocket), `YE.C` (crew), `YE.STAGES`, `YE.stage()`, `YE.board()`, `YE.getOut()`, `YE.resetRocket()`, `YE.setWarp(i)` (index into `WARPS`, `flight.js:9`), `YE.setSas(m)`, `YE.rocketStep`, `YE.flightStep`, `YE.explode`, `YE.landCalc`, `YE.radarAlt`.
- `YE.TESTS` keys (`flight.js:1058`, plus `places.js:79` and `inside.js:245`): `pad cabin orbit reentry chute moonOrbit moonLand rustOrbit frostOrbit rustWalk frostWalk moonWalk mc deck centre sunrise noon sunset night fuel cloudsMore cloudsLess emberOrbit pebbleOrbit emberWalk pebbleWalk peakWalk roverWalk geyserWalk stationIn`.
- `space/mission.js:358`: `YE.MISD` (mission list, `mission.js:193`), `YE.MIS` (`done`, `cur`, `best`; saved as `ye-mis`), `YE.FLOG` (per-flight log the mission checks read), `YE.misPoll`, `YE.predict`, `YE.PRED`, `YE.orbitEl`, `YE.mapToggle`, `YE.MAPV`. `YE.setPause(on)` (`mission.js:351`, wrapped at `flow.js:52`).
- `space/build.js:326`: `YE.bldOpen()`, `YE.bldClose()`, `YE.bldLaunch()`, `YE.bldAdd`, `YE.BLD`, `YE.shipStats`, `YE.shipLayout`, `YE.shipApply(parts, name, paint)`, `YE.SHIP`, `YE.PARTS`. Globals: `SHIP_PRESETS` (`flight.js:151`), `cloneParts` (`flight.js:167`).
- `space/flow.js:98`: `YE.revertLaunch`, `YE.recoverVessel`, `YE.endFlight`, `YE.toMenu`, `YE.backToPad`, `YE.LAUNCH`.
- `space/extras.js:118`: `YE.flightSave`, `YE.flightLoad`, `YE.flightSaved`.
- `space/nav.js:274`: `YE.nodeAdd`, `YE.circAt`, `YE.transferTo`, `YE.stateAt`, `YE.navRem`, `YE.NODES`, `YE.NAVT`, `YE.SATS`, `YE.warpToT`.
- `space/station.js:307`: `YE.VES`, `YE.MODULES`, `YE.vesNew`, `YE.cargoRelease`, `YE.dockToggle`, `YE.meetStation`, `YE.DK`.
- `space/places.js:101`: `YE.LM`, `YE.lmWalk(id, off)`. `space/world.js:418`: `YE.WLD`, `YE.hangarRocket`, `YE.boardDraw`. `space/models.js:197`: `YE.MDL`, `YE.siteProps`. `space/net.js:326`: `YE.Net`, `YE.NET`. `space/polish.js:85`: `YE.repShow`, `YE.REP`, `YE.warpGuard`.
- Handy globals: `G.noGrav = true` freezes the player (`game.js:1287`), `G.shadowEvery = true` redraws shadow maps every frame (`game.js:619`), `TAA` (`game.js:590`), `fps` (`game.js:1280`), `render` (`game.js:618`, wrapped at `mission.js:190`, `build.js:325`, `inside.js:207`), `updateTerrain(budgetMs)` (`game.js:925`), `toPilot()`, `onFoot()`, `flyFrom(drop)` (`flight.js:1051-1053`), `setHour(h)` (`flight.js:1049`).
- localStorage keys: `ye-set` (`game.js:20`), `ye-mis` (`mission.js:228`), `ye-ship` (`flight.js:213`), `ye-ships` (`build.js:7`), `ye-flight` (`extras.js:6`), `ye-world` (`station.js:4`), `ye-boom` (`world.js:210`), `ye-sci` (`inside.js:9`).

## Pitfalls

1. **Pointer lock is what made headless runs blow up.** `page.evaluate` carries a user gesture, so the game's `lockPointer()` (`game.js:1177`) really gets the lock. From then on headless Chromium redraws flat out: three threads at about 100% CPU, first frames 13-16 s, memory climbing to 10 GB and more within a few frames, then an out-of-memory kill after about 10 minutes of thrashing. This is the cause of the "runs out of memory" and "page.screenshot times out" lines in the notes. The harness removes `Element.prototype.requestPointerLock` before load, so the game uses its drag-to-look path. Only pass `pointerLock: true` if you are testing the lock itself. Do not call `canvas.requestPointerLock()` or `page.mouse.click` on the canvas with the lock enabled.
2. **Memory.** With the fix a page is 1.3-1.8 GB. `open()` still guards: it waits for 3 GB free, takes one of 3 slots (`.locks/` next to the harness), and a watchdog closes the browser if free RAM drops under 1.5 GB (`g.killed`, and an entry in `g.errors`). Always `await g.close()` in a `finally`. One page per browser.
3. **GPU work is asynchronous.** WebGL calls return at once, so timing a frame in the page reads 10-40 ms when it really costs seconds; the cost lands on the next call that touches pixels. `tick`, `settle`, `getInfo` and `shot` already wait (`__H.sync()`). Do the same in your own timing code.
4. **`RND.info` resets on every `RND.render()`** and a frame is about 15 passes, so reading it after a frame gives the last full-screen quad (1 call). Use `getInfo`, which turns `autoReset` off for one whole frame. Shadow maps redraw every 2nd frame (4th for the far cascade); `getInfo` forces them on so numbers are stable.
5. **Adaptive quality reacts to test frames.** The frame loop (`game.js:1296-1305`) lowers resolution, turns High into lite and steps the graphics setting down when `fps < 40`. Manual mode feeds 60 fps timestamps and resets `fps`, and `open` seeds `ye-set` with `pick: 1, scale: '1'`. In `raf: 'timer'` mode real fps is under 1, so High drops its SSAO and god rays (`G.lite`).
6. **`TAA.gap`** (Medium/High): set to `1e9` by `start` and `setGfx`. If you reload the page or build your own flow, set it again, or TAA resets every frame.
7. **Screenshots.** The WebGL back buffer is gone once the task ends, so `toDataURL` must follow the render in the same `page.evaluate` (`shot` does this). `page.screenshot` works when the page is idle (40 ms) and shows the last rendered frame plus DOM. After a teleport or a change of time of day, call `settle` or the picture is over- or under-exposed. The sky cube bakes during the first 6 frames; `start` runs them.
8. **800x450 is the narrow layout.** HUD panels overlap at that size. For UI work use `viewport: {width: 1280, height: 720}` (2.5 s per frame on foot).
9. **Test jumps are not real flights.** Every `YE.TESTS` jump except the sky ones sets `FLOG.test` (`flow.js:72`): missions stop counting and flights are not saved. Use `launch()` for career and mission work.
10. **Real-time timers.** Toasts, hints and the two-press staging confirm use `setTimeout` and `performance.now()`, not game time. After a fast `sim`, a toast from minutes of game time ago is still on screen.
11. **`stepFlight` skips `FLIGHT.visuals`**, which holds `misPoll` (`mission.js:354`), the flight save, heat, stations and the launch snapshot. Use `sim` when any of those matter.
12. **Audio.** `sndInit` (`flight.js:720`) creates the AudioContext on the first keydown (`flight.js:680`), so `key()` starts it. The browser is muted and autoplay is allowed; no errors come from it.
13. **Long one-liners.** Never add `//` comments in the middle of a line in these files (notes, line 156). Bump the `?v=` tags in `space/index.html:320-334` when you change a script; the harness server sends `no-store`, so tests always get the new file.
14. **Changed menu.** If your work changes the main menu, `start` may no longer find `#play`: pass `{play: '#yourButton'}`, or set the state up yourself with `page.evaluate`.

## Syntax check

```bash
cd <repoRoot>/space && for f in *.js; do node --check "$f" || echo "FAIL $f"; done
```

or `H.syntaxCheck(root)` from a script. All 16 files pass on the current repo. `space/index.html` has no inline scripts.
