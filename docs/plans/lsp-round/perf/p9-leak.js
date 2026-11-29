// node p9-leak.js : long-session growth. 2000+ frames of a real flight (render every 50th), then repeated rocket rebuilds / explosions / builder / map / graphics switches.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function snap(label) {
  if (typeof gc === 'function') { gc(); gc(); }
  let objs = 0, meshes = 0; scene.traverse(o => { objs++; if (o.isMesh) meshes++; });
  let nodes = 0, built = 0; const w = n => { nodes++; if (n.mesh) built++; if (n.kids) for (const k of n.kids) w(k); }; for (const b of BODIES) for (const r of b.roots) w(r);
  const M = RND.info.memory;
  return {label, frames: __H.frames, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), geometries: M.geometries, textures: M.textures, programs: RND.info.programs.length, sceneObjects: objs, meshes, quadNodes: nodes, chunksBuilt: built, domNodes: document.getElementsByTagName('*').length,
    debris: R.debris.length, particles: PT.n, hist: typeof HIST !== 'undefined' ? HIST.length : null, stations: VES.list.length, tankMats: typeof TANKM !== 'undefined' ? Object.keys(TANKM).length : null};
}
(async () => {
  const g = await H.open({root: ROOT, gfx: 'med', args: ['--js-flags=--expose-gc', '--enable-precise-memory-info']}); const p = g.page; const res = [];
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const S = async label => { const s = await p.evaluate(snap, label); s.mem = H.memMB(); res.push(s); lap(JSON.stringify(s)); fs.writeFileSync(path.join(OUT, 'p9.json'), JSON.stringify(res, null, 1)); return s; };
  const frames = async (n, dtMs = 50) => { for (let i = 0; i < n; i += 50) { await H.tick(p, Math.min(50, n - i) - 1, {dtMs, render: false}); await H.tick(p, 1, {dtMs}); } };
  try {
    await H.start(p, {gfx: 'med'}); await H.tick(p, 3); await S('start, on foot');
    await frames(250, 16.7); await S('250 frames standing');
    await H.launch(p); await p.evaluate(() => { C.view = 'out'; });
    for (let k = 0; k < 8; k++) { await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); }); await frames(250); const st = await H.state(p); await S(`flight +${(k + 1) * 250} frames (alt ${st.alt}, pe ${st.pe}, st ${st.st})`); }
    await p.evaluate(() => { YE.setWarp(4); }); await frames(500); await S('orbit +500 frames at x' + (await p.evaluate(() => G.warp)));
    await p.evaluate(() => { YE.setWarp(0); });
    // ---- repeated events
    await p.evaluate(() => { onFoot(); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.tick(p, 2); const a = await S('back on foot (new rocket)');
    for (let i = 0; i < 12; i++) { await p.evaluate(() => { resetRocket(); }); await H.tick(p, 3, {render: false}); if (i % 4 === 3) await H.tick(p, 1); } await S('after 12 x resetRocket');
    for (let i = 0; i < 6; i++) { await p.evaluate(() => { onFoot(); resetRocket(); FLOG.test = true; board(); toPilot(); stage(); }); await H.tick(p, 20, {render: false}); await p.evaluate(() => { YE.explode(); }); await H.tick(p, 30, {render: false}); await H.tick(p, 1); await H.tick(p, 300, {render: false}); await H.tick(p, 1); } await S('after 6 x launch + explode + respawn');
    for (let i = 0; i < 6; i++) { const name = await p.evaluate(i => { const ks = Object.keys(SHIP_PRESETS); const k = ks[i % ks.length]; const d = SHIP_PRESETS[k]; shipApply(cloneParts(d.parts || d), k); resetRocket(); return k; }, i); await H.tick(p, 3, {render: false}); await H.tick(p, 1); } await S('after 6 x shipApply (different presets)');
    for (let i = 0; i < 5; i++) { await p.evaluate(() => { YE.bldOpen(); }); await H.tick(p, 3); await p.evaluate(() => { YE.bldClose(); }); await H.tick(p, 2, {render: false}); } await H.tick(p, 1); await S('after 5 x builder open/close');
    await p.evaluate(() => { YE.TESTS.orbit(); C.view = 'out'; }); await H.tick(p, 3, {render: false}); for (let i = 0; i < 10; i++) { await p.evaluate(() => YE.mapToggle()); await H.tick(p, 2); await p.evaluate(() => YE.mapToggle()); await H.tick(p, 1, {render: false}); } await H.tick(p, 1); await S('after 10 x map open/close (in orbit)');
    for (let i = 0; i < 4; i++) { await p.evaluate(i => { setGfx(['low', 'med', 'high', 'med'][i]); TAA.gap = 1e9; }, i); await H.tick(p, 2); } await S('after 4 x graphics switch (low, med, high, med)');
    for (let i = 0; i < 8; i++) { await p.evaluate(() => { envT = 0; }); await H.tick(p, 1); } await S('after 8 x sky-reflection refresh');
    await p.evaluate(() => { YE.TESTS.moonWalk(); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.tick(p, 2); await S('Moon walk');
    await p.evaluate(() => { YE.TESTS.centre ? YE.TESTS.centre() : onFoot(); P.body = PLANET; spawnPlayer(); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.tick(p, 3); await S('back at the site (compare with "back on foot")');
    res.push({errors: g.errors});
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, 'p9.json'), JSON.stringify(res, null, 1)); console.log('done; errors', JSON.stringify(res[res.length - 1]));
})().catch(e => { console.error(e); process.exit(1); });
