// node p1-passes.js <gfx> [scenes,comma] : per-pass draw calls / triangles / swiftshader ms for each scene
const fs = require('fs'), path = require('path');
const {H, ROOT, install, passTable, fmtTable} = require('./lib.js');
const gfx = process.argv[2] || 'low', want = (process.argv[3] || 'site,hangar,fly2km,orbit,moon').split(',');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const res = {gfx, scenes: {}}; const md = [];
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  try {
    const st = await H.start(p, {gfx}); lap('start ' + JSON.stringify(st.parts));
    await install(p);
    const run = async (name, frames = 3) => {
      await H.tick(p, 1); // one warm frame (compiles anything new)
      // compare gl.finish-based sum against whole-frame wall
      const t = await passTable(p, frames); res.scenes[name] = t; md.push(fmtTable(t, name)); lap(name + ' total ' + JSON.stringify(t.total));
      const info = await H.getInfo(p); res.scenes[name].info = info;
      // JS-only cost of the frame: time until the commands are issued (no sync), averaged
      const js = await p.evaluate(() => { __H.sync(); const a = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); __H.tick(1); a.push(performance.now() - t0); __H.sync(); } return a; });
      res.scenes[name].jsIssueMs = js.map(v => +v.toFixed(1)); lap(name + ' js issue ms ' + JSON.stringify(res.scenes[name].jsIssueMs));
      await H.shot(p, path.join(OUT, `p1-${gfx}-${name}.jpg`), {frames: 0}).catch(() => {});
    };
    if (want.includes('site')) await run('site');
    if (want.includes('hangar')) { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await run('hangar'); }
    if (want.includes('fly2km')) {
      await H.launch(p);
      for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; }
      await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p);
      lap('fly state ' + JSON.stringify(await H.state(p)));
      await p.evaluate(() => { G.paused = true; }); // freeze the world so every frame is the same scene
      await run('fly2km'); await p.evaluate(() => { G.paused = false; });
    }
    if (want.includes('orbit')) { await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await run('orbit'); }
    if (want.includes('moon')) { await H.jump(p, 'moonWalk'); await run('moon'); }
    if (want.includes('moonOrbit')) { await H.jump(p, 'moonOrbit'); await run('moonOrbit'); }
    res.errors = g.errors; res.mem = H.memMB();
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p1-${gfx}.json`), JSON.stringify(res, null, 1)); fs.writeFileSync(path.join(OUT, `p1-${gfx}.md`), md.join('\n\n'));
  console.log(md.join('\n\n')); console.log('errors', res.errors);
})().catch(e => { console.error(e); process.exit(1); });
