// Smoke test for harness.js:  node smoke.js [repoRoot] [outDir]
// syntax check -> boot -> start on Low -> shot of the space centre on foot -> draw calls -> jump to the 80 km orbit test -> step physics 5 s
// -> second shot (chase view) -> draw calls -> page shot with the HUD -> console errors. Exit code 1 when anything fails. ~35 s here.
const path = require('path');
const H = require('./harness.js');
const ROOT = path.resolve(process.argv[2] || '/home/user/jjfanwars.github.io');
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'out'));
const T = {}; const lap = async (k, f) => { const t0 = Date.now(); const r = await f(); T[k] = Date.now() - t0; return r; };

(async () => {
  const bad = H.syntaxCheck(ROOT).filter(r => !r.ok);
  console.log('syntax check space/*.js:', bad.length ? 'FAILED ' + JSON.stringify(bad) : 'ok');
  const s = await H.serve(ROOT);
  let g, fail = bad.length ? 1 : 0;
  try {
    g = await lap('open', () => H.open({url: s.url}));
    console.log('booted in', g.bootMs, 'ms ·', g.url, '·', JSON.stringify(H.memMB()));
    const bootErrors = g.errors.slice();
    const st = await lap('start', () => H.start(g.page));
    console.log('start:', JSON.stringify(st));

    const a = await lap('shot1', () => H.shot(g.page, path.join(OUT, 'smoke-1-site.png')));
    console.log('shot 1 (space centre, on foot):', JSON.stringify(a));
    const info1 = await lap('info1', () => H.getInfo(g.page));
    console.log('on foot, Low:', JSON.stringify(info1));

    const j = await lap('jump', () => H.jump(g.page, 'orbit'));
    console.log('jump orbit:', JSON.stringify(j));
    const s0 = await H.state(g.page);
    const s1 = await lap('step5s', () => H.stepFlight(g.page, 5, 0.05));
    console.log('before:', JSON.stringify(s0)); console.log('after 5 s:', JSON.stringify(s1));
    await g.page.evaluate(() => { C.view = 'out'; }); // chase view of the ship over the planet
    await H.tick(g.page, 2, {render: false}); await H.settle(g.page);
    const b = await lap('shot2', () => H.shot(g.page, path.join(OUT, 'smoke-2-orbit.png')));
    console.log('shot 2 (80 km orbit, chase view):', JSON.stringify(b));
    const info2 = await lap('info2', () => H.getInfo(g.page));
    console.log('in orbit, Low:', JSON.stringify(info2));
    const c = await lap('shotPage', () => H.shotPage(g.page, path.join(OUT, 'smoke-3-orbit-hud.png')));
    console.log('shot 3 (page with HUD):', JSON.stringify(c));
    T.benchRender = Math.round(await H.bench(g.page, 2));

    const moved = s1.t - s0.t;
    if (a.mean < 2 || a.dark > .9) { fail++; console.log('FAIL: shot 1 looks blank'); }
    if (b.max < 60 || b.mean < 2) { fail++; console.log('FAIL: shot 2 looks blank'); }
    if (Math.abs(moved - 5) > .01 || s1.st !== 'fly') { fail++; console.log('FAIL: physics did not advance 5 s in flight'); }
    if (!(s1.pe > 60000 && s1.ap < 100000)) { fail++; console.log('FAIL: not in an ~80 km orbit'); }
    if (!(info1.calls > 10 && info1.triangles > 1000 && info2.calls > 10)) { fail++; console.log('FAIL: RND.info empty'); }
    if (g.killed) { fail++; console.log('FAIL: memory watchdog fired'); }
    if (g.errors.length) { fail++; console.log('FAIL: console errors'); }
    console.log('timings ms:', JSON.stringify(T), '· peak Chromium RSS', g.peakMB, 'MB · least free RAM', g.minFreeSeenMB, 'MB');
    console.log('console errors during boot (' + bootErrors.length + '):'); bootErrors.forEach(e => console.log('  ' + e));
    console.log('console errors in total (' + g.errors.length + '):'); g.errors.forEach(e => console.log('  ' + e));
    console.log('warnings (' + g.warnings.length + ', distinct):'); [...new Set(g.warnings.map(w => w.replace(/0x[0-9a-f]+/, '0x…')))].slice(0, 20).forEach(e => console.log('  ' + e.slice(0, 300)));
    console.log('404s:', JSON.stringify(s.missing));
  } catch (e) { fail++; console.log('FAIL (exception):', e && e.stack || e); if (g) console.log('errors:', g.errors); }
  finally { if (g) await g.close(); await s.close(); }
  console.log(fail ? 'SMOKE FAILED' : 'SMOKE OK');
  process.exit(fail ? 1 : 0);
})();
