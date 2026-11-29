// node p2-jsprofile.js <gfx> [scenes] : CDP CPU profile of whole frames (JS main thread) per scene
const fs = require('fs'), path = require('path');
const {H, ROOT, cpuProfile} = require('./lib.js');
const gfx = process.argv[2] || 'med', want = (process.argv[3] || 'menu,site,hangar,fly2km,flyLogic,orbit,orbitLogic,moon,map,builder,paused').split(',');
const NF = +(process.argv[4] || 8);
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const cdp = await p.context().newCDPSession(p); const res = {gfx, scenes: {}};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  // frames with a GPU sync after each one (the wait shows up as self time of the sync function and is subtracted)
  const frames = ({n, stub}) => { const r0 = render; if (stub) render = function () {}; let syncMs = 0, js = 0; try { __H.sync(); for (let i = 0; i < n; i++) { const t0 = performance.now(); __H.tick(1); const t1 = performance.now(); js += t1 - t0; if (!stub) __H.sync(); syncMs += performance.now() - t1; } } finally { render = r0; } return {n, jsMs: js / n, syncMs: syncMs / n}; };
  const run = async (name, n = NF, stub = false) => {
    if (!stub) await H.tick(p, 1);
    const r = await cpuProfile(p, cdp, frames, {n, stub}, {top: 40, topIncl: 70, snip: true});
    const perFrame = v => +(v / n).toFixed(2);
    const out = {frames: n, jsMsPerFrame: +r.ret.jsMs.toFixed(2), gpuWaitMsPerFrame: +r.ret.syncMs.toFixed(1), special: r.special.map(s => ({fn: s.fn, ms: perFrame(s.ms)})),
      top: r.top.map(t => ({fn: t.fn, ms: perFrame(t.selfMs)})), incl: r.incl.map(t => ({fn: t.fn, ms: perFrame(t.ms)}))};
    res.scenes[name] = out; lap(`${name}: JS ${out.jsMsPerFrame} ms/frame (gpu wait ${out.gpuWaitMsPerFrame})`);
    fs.writeFileSync(path.join(OUT, `p2-${gfx}.json`), JSON.stringify(res, null, 1));
  };
  try {
    if (want.includes('menu')) { await p.evaluate(() => { TAA.gap = 1e9; }); await H.tick(p, 2); await run('menu', Math.min(NF, 5)); }
    const st = await H.start(p, {gfx}); lap('start ' + JSON.stringify(st.parts));
    if (want.includes('site')) await run('site');
    if (want.includes('siteLogic')) await run('siteLogic', 200, true);
    if (want.includes('paused')) { await p.evaluate(() => YE.setPause(true)); await run('paused', Math.min(NF, 5)); await p.evaluate(() => YE.setPause(false)); }
    if (want.includes('hangar')) { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await run('hangar'); }
    if (want.includes('fly2km') || want.includes('flyLogic')) {
      await H.launch(p);
      for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; }
      await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
      if (want.includes('fly2km')) await run('fly2km');
      if (want.includes('flyLogic')) await run('flyLogic', 300, true); // 5 s of ascent, logic only (terrain builds, physics, HUD)
      lap('fly state ' + JSON.stringify(await H.state(p)));
    }
    if (want.includes('orbit') || want.includes('orbitLogic') || want.includes('map')) {
      await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
      if (want.includes('orbit')) await run('orbit');
      if (want.includes('orbitLogic')) await run('orbitLogic', 300, true);
      if (want.includes('map')) { await p.evaluate(() => YE.mapToggle()); await H.tick(p, 2); await run('map'); await p.evaluate(() => YE.mapToggle()); }
    }
    if (want.includes('moon')) { await H.jump(p, 'moonWalk'); await run('moon'); }
    if (want.includes('builder')) { await p.evaluate(() => { onFoot(); YE.bldOpen(); }); await H.tick(p, 3); await run('builder', NF); await p.evaluate(() => YE.bldClose()); }
    res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p2-${gfx}.json`), JSON.stringify(res, null, 1));
  for (const [k, v] of Object.entries(res.scenes)) { console.log(`\n## ${k}: JS ${v.jsMsPerFrame} ms/frame over ${v.frames} frames (GPU wait ${v.gpuWaitMsPerFrame} ms) special ${JSON.stringify(v.special)}`);
    console.log('  inclusive:'); for (const t of v.incl.slice(0, 40)) console.log('   ' + String(t.ms).padStart(7) + '  ' + t.fn);
    console.log('  self:'); for (const t of v.top.slice(0, 28)) console.log('   ' + String(t.ms).padStart(7) + '  ' + t.fn); }
  console.log('errors', res.errors);
})().catch(e => { console.error(e); process.exit(1); });
