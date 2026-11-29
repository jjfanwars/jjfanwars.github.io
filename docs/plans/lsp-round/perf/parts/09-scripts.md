## 9. Scripts (re-run them after each change)

All in `perf/` next to this file; they need `../harness.js`. One browser at a time. Output goes to `perf/out/`. Typical run 2-12 minutes each on this machine.

| Script | Call | What it gives |
|---|---|---|
| `lib.js` | (module) | `install(page)` wraps `RND.render` and `RND.shadowMap.render` to label and time every pass; `passTable(page, n)`; `cpuProfile(page, cdp, fn)` (CDP sampling profiler, self and inclusive time per function, three-r170 frames shown with a source snippet) |
| `p1-passes.js` | `node p1-passes.js <low\|med\|high> [scenes]` | per pass: target size, draw calls, triangles, wall ms; scenes site, hangar, fly2km, orbit, moon, moonOrbit |
| `p2-jsprofile.js` | `node p2-jsprofile.js med` | JS profile per scene (menu, site, paused, hangar, fly2km, orbit, moon, map, builder) and logic-only variants |
| `p3-dom-alloc.js` | `node p3-dom-alloc.js` | DOM mutations per frame by element, heap bytes per frame, top allocating functions |
| `abl.js` + `p4-ablate.js` | `node p4-ablate.js med site [regex]` | ablations timed by wall clock (superseded by p11 when the machine is shared) |
| `p5-tris.js` | `node p5-tris.js <gfx>` | who owns the draw calls and triangles, main pass and shadow pass, by hiding one category at a time; scene-graph census |
| `p6-props.js`, `p8-draws.js` | `node p6-props.js med`, `node p8-draws.js med props` | the game with GLTF props on: per pass, per prop model, per category of draw |
| `p7a-terrain.js` | `node p7a-terrain.js` | `updateTerrain` per frame over a real ascent, a run on foot, orbit, Moon arrival: builds, ms per chunk, frames over 4 / 8 ms |
| `p7b-hitches.js` | `node p7b-hitches.js med` | boot profile, cost of the sky-reflection refresh, programs compiled on first use per event |
| `p9-leak.js` | `node p9-leak.js` | heap, geometries, textures, programs, scene objects across 2500+ frames and repeated rebuild / explode / builder / map / level switches |
| `p10-misc.js` | `node p10-misc.js med` | menu pass table, lights and extensions, depth complexity, sea-floor and shadow-caster census, live-screen redraw cost, cold chunk build profiles |
| `p11-cpu.js` | `node p11-cpu.js <gfx> <site\|hangar\|fly2km\|orbit\|moon\|cabin\|cloudy> passes,abl [regex]` | cost of each pass and of each ablation as CPU time of the GPU process, A-B-A. **Use this one to check a shader change**: add an entry to `EXTRA` (or run before/after on two worktrees) |
| `p12-props.js` | `node p12-props.js med` | props on: transmissive materials, cost with transmission off, with props hidden, with props not casting |
| `p13-hidden.js` | `node p13-hidden.js med` | fragments per pixel by category (today, and if early-Z worked), with the horizon / deep-sea / skirt culls applied one by one |

Checks that need no timing (exact, quick, good for a pull request):

```js
// after H.start(p): one frame's totals, shadows forced on
await H.getInfo(p)                                        // {calls, triangles, programs, ...}
// transmission pass gone?
await p.evaluate(() => RND.renderLists.get(scene, 0).transmissive.length)   // must be 0 with props on
// lights that cost a loop each
await p.evaluate(() => { const l = []; scene.traverse(o => o.isLight && l.push(o.type + ':' + o.intensity)); return l; })
// picture unchanged: same pose, same time, before and after
await H.shot(p, 'a.png')   // then compare mean / max / dark, or diff the PNGs
```

Picture comparisons must fix the clock (`G.t`), the cloud cover (`CL.cov.value`), `TAA.gap = 1e9`, and call `H.settle` (exposure) before each shot; the cloud jitter (`cloudM.uniforms.frame`) makes cloud pixels differ by a little noise between any two frames.
