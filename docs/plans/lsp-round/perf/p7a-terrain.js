// node p7a-terrain.js : terrain work on the main thread during a real ascent (60 fps frames, x1), a walk, and Moon arrival. Logic-only frames (no GPU).
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function instr() {
  const T = window.__T = {builds: [], frames: [], cur: null, frees: 0, treeMs: 0};
  const b0 = Node.prototype.build; Node.prototype.build = function () { const t0 = performance.now(); b0.call(this); const ms = performance.now() - t0; T.builds.push([this.b.name, this.l, ms]); if (T.cur) { T.cur.n++; T.cur.buildMs += ms; } };
  const f0 = Node.prototype.free; Node.prototype.free = function () { if (this.mesh) T.frees++; return f0.call(this); };
  const u0 = updateTerrain; updateTerrain = function (budget) { T.cur = {n: 0, buildMs: 0}; const t0 = performance.now(); const q = u0(budget); const ms = performance.now() - t0; T.frames.push([ms, T.cur.n, q, T.cur.buildMs]); T.cur = null; return q; };
}
function summary(label, alt) {
  const T = __T, fr = T.frames, n = fr.length; if (!n) return null; const ms = fr.map(f => f[0]).sort((a, b) => a - b), tot = ms.reduce((s, v) => s + v, 0), builds = fr.reduce((s, f) => s + f[1], 0), bms = fr.reduce((s, f) => s + f[3], 0);
  const by = {}; for (const [b, l, m] of T.builds) { const e = by[b] || (by[b] = {n: 0, ms: 0, max: 0}); e.n++; e.ms += m; e.max = Math.max(e.max, m); }
  const out = {label, frames: n, updateTerrainMsAvg: +(tot / n).toFixed(2), p50: +ms[n >> 1].toFixed(2), p95: +ms[Math.floor(n * .95)].toFixed(2), max: +ms[n - 1].toFixed(2), framesOver4ms: +(ms.filter(v => v > 4).length / n * 100).toFixed(1) + '%', framesOver8ms: +(ms.filter(v => v > 8).length / n * 100).toFixed(1) + '%', framesWithBuild: +(fr.filter(f => f[1] > 0).length / n * 100).toFixed(1) + '%',
    builds, buildMsTotal: Math.round(bms), walkOnlyMsAvg: +((tot - bms) / n).toFixed(3), queueAvg: +(fr.reduce((s, f) => s + f[2], 0) / n).toFixed(1), queueMax: Math.max(...fr.map(f => f[2])), frees: T.frees,
    perBody: Object.fromEntries(Object.entries(by).map(([k, e]) => [k, {chunks: e.n, msAvg: +(e.ms / e.n).toFixed(2), msMax: +e.max.toFixed(1)}])), alt};
  T.builds = []; T.frames = []; T.frees = 0; return out;
}
(async () => {
  const g = await H.open({root: ROOT, gfx: 'med'}); const p = g.page; const res = [];
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const seg = async (label, frames, dtMs = 1000 / 60) => { await H.tick(p, frames, {dtMs, render: false}); const st = await H.state(p); const s = await p.evaluate(({label, alt}) => summary(label, alt), {label, alt: st.alt}); if (s) { res.push(s); lap(JSON.stringify(s)); } fs.writeFileSync(path.join(OUT, 'p7a.json'), JSON.stringify(res, null, 1)); return st; };
  try {
    await H.start(p, {gfx: 'med'}); await p.evaluate(instr);
    await seg('standing at the site, 5 s', 300);
    // walk: run north-east for 20 s (Shift+W), 60 fps
    await p.evaluate(() => { keys.KeyW = true; keys.ShiftLeft = true; }); await seg('running on foot 20 s', 1200); await p.evaluate(() => { keys.KeyW = false; keys.ShiftLeft = false; });
    await H.launch(p); await p.evaluate(() => { C.view = 'out'; });
    for (let i = 0; i < 16; i++) { const st = await seg(`ascent t=${i * 20}-${i * 20 + 20}s (x1, 60 fps)`, 1200); if (st.st !== 'fly') break; if (st.pe > 60000) break; }
    await H.jump(p, 'orbit', {terrainMs: 20000}); await p.evaluate(() => { C.view = 'out'; __T.builds = []; __T.frames = []; }); await seg('80 km orbit, 20 s (x1)', 1200);
    await p.evaluate(() => { YE.setWarp(3); }); const w = await p.evaluate(() => G.warp); await seg('80 km orbit, 20 s of frames at x' + w, 1200); await p.evaluate(() => YE.setWarp(0));
    // Moon: arrive in low orbit (cold terrain), then the landing jump
    await p.evaluate(() => { YE.TESTS.moonOrbit(); __T.builds = []; __T.frames = []; }); await seg('Moon orbit 30 km, first 20 s after arriving (cold)', 1200); await seg('Moon orbit 30 km, next 20 s', 1200);
    await p.evaluate(() => { YE.TESTS.moonLand(); __T.builds = []; __T.frames = []; }); await seg('Moon descent from 9 km, first 20 s', 1200); await seg('Moon descent, next 20 s', 1200);
    await p.evaluate(() => { YE.TESTS.moonWalk(); __T.builds = []; __T.frames = []; }); await seg('Moon walk teleport, first 10 s', 600); await seg('Moon walk, next 10 s', 600);
    res.push({errors: g.errors});
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, 'p7a.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
