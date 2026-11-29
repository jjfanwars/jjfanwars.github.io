## 8. Spec: frame-time overlay, governor, presets

The owner has asked for less lag four times and no pass was ever measured on a real GPU (notes, lag pass 3: "Not measured"). The overlay is what ends the guessing. Build it first; it is small.

### 8.1 Overlay (new, e.g. `space/perf.js`, loaded before polish.js; or the tail of game.js)

- **Key:** `F3` (free today; check `keydown` handlers in flight.js:680 and the capture handlers in build.js / net.js) and a line in the pause card. Also `?perf` in the URL to start with it open. State in `SET.perf`.
- **Element:** one fixed `<pre id="perf">` top left, monospace 11 px, plate colours from the UI contract (`--plate`, `--ink`), `pointer-events: none`. Written at most 4x a second with `textContent` (one DOM write).
- **Lines:**
  1. `fps 58 · frame 17.2 ms (p95 24.1, worst 61)` over the last 120 frames, from raw `ts` deltas in `frame` (not the smoothed `fps`, which cannot read below 20).
  2. `cpu 6.1 ms (logic 0.6, terrain 0.1, draw 5.4)`: `performance.now()` around the whole `frame` body, around `updateTerrain`, around `render`.
  3. `gpu 14.8 ms (shadow 1.1, main 9.6, clouds 0.9, air 1.4, post 1.8)` when `EXT_disjoint_timer_query_webgl2` exists (Chrome and Edge desktop normally have it; Safari and Firefox mostly not; headless here does not, so it is untested): `gl.beginQuery(ext.TIME_ELAPSED_EXT, q)` / `endQuery` around the groups of passes in `render` (one query active at a time, a small pool, results read 2-3 frames later with `QUERY_RESULT_AVAILABLE`, dropped when `gl.getParameter(ext.GPU_DISJOINT_EXT)`). The shadow maps render inside `RND.render(scene, cam)`, so time them by wrapping `RND.shadowMap.render` (it is a plain method on the instance; the perf scripts do exactly this, `perf/lib.js`). Without the extension print `gpu n/a`.
  4. `draw 1091 calls · 2.19 M tris`: set `RND.info.autoReset = false` once, call `RND.info.reset()` at the top of `render`, read `RND.info.render` at the end (today `RND.info` resets on every one of the ~15 passes, so the last value read is always a full-screen quad).
  5. `1920x1080 · Medium · scale 100% (rs 1.0) · lite off · TAA` and `chunks 842 shown / 1326 built · built 3 this second (worst 9.4 ms)` (wrap `Node.prototype.build`).
  6. `hitch: 41 ms at 12:03:07 (chunk build x2)`: the last frame over 33 ms and the largest timed section in it.
- **Copy:** `Shift+F3` copies a text report (the lines above for the last 10 s, `navigator.userAgent`, the `WEBGL_debug_renderer_info` string, screen size and `devicePixelRatio`) to the clipboard, so the owner can paste real numbers into a chat. This is the measurement this round could not make.
- Cost when closed: nothing (no queries, no timers). When open: the queries cost well under 0.1 ms.
- `YE.bench(n)` (game.js:1366) stays as it is.

### 8.2 Governor (replace game.js:1296-1305)

Keep the idea (quality follows the frame rate), fix the four faults listed in 2.4.

1. **Input:** median of the last 45 raw frame times (ignore single spikes: one chunk build must not lower the resolution). Decide every 1 s, and 0.5 s after the first frame of play.
2. **Step size:** aim, do not creep. `want = rs * sqrt(target / median)` clamped to +-0.25 per decision, with `target` = 15 ms going down and 12.5 ms going up (hysteresis), then snapped to 0.05. Only move when the change is at least 0.1.
3. **Remember:** store `{rs, lite}` per graphics level in `ye-set` (`SET.rsMem = {high: .8, med: 1, ...}`) and start from it on the next load and after `setGfx`. Optionally keep one value per scene class (on foot on Home / flying low / space), picked by the same test `worldCull` uses, because on foot costs 3-5x what orbit costs.
4. **Cheaper change:** today every step runs `setupPost()`, which rebuilds 20 targets and both shadow maps. Split it: `resizePost(w, h)` calls `setSize` on the existing targets (three keeps the object, reallocates storage) and leaves the shadow maps and the 16x8 / 1x1 targets alone; only a change of level (`setGfx`) or of `LITE()` runs the full rebuild. Keep `TAA.reset = true`.
5. **CPU-bound guard:** if the overlay's `cpu` time is over 70% of the frame time, do not lower the resolution (it will not help); show nothing. (With `EXT_disjoint_timer_query_webgl2` the governor could steer on GPU time directly; fall back to frame time without it.)
6. Leave the rule that only a player who never picked a level is stepped down, and never stepped up.

### 8.3 Presets

- Keep Low / Medium / High, add **Auto** as the default for new players: start on Medium, let the governor above find the scale, and step the level as today. That is what the code already half does; the difference is that it remembers.
- A fourth "Performance" level is only worth adding after the main-pass fixes in section 6, and should then mean: Low + 75% scale with the sharpen in `fxaaM` + terrain anisotropy 2 + no cloud shell noise octaves beyond the first + the forest's far version from 300 m. Today Low is not much cheaper than Medium where it matters (3.4), so a new label on top of it would not fix anything.
- Frame cap: on 120/144 Hz laptop panels the game renders every refresh. Add "Limit to 60 fps" (on by default) = skip `render` when less than 15 ms have passed since the last drawn frame. Halves the GPU load on those machines for no visible change in a slow-moving game.
