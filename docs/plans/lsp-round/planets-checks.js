// Facts for the planets map: timings of heightAt/colorAt, map view look, Tab-to-Moon error, far-plane clipping of distant worlds.
const path = require('path'), fs = require('fs');
const H = require('./harness.js');
const ROOT = '/home/user/jjfanwars.github.io', OUT = path.join(__dirname, 'shots');
const log = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'checks.log'), s + '\n'); };
(async () => {
  const g = await H.open({root: ROOT, gfx: 'low', viewport: {width: 1280, height: 720}});
  const p = g.page;
  try {
    log('--- checks', new Date().toISOString());
    await H.start(p, {gfx: 'low'});
    // 1. cost of the height / colour functions per world (pure JS, valid in headless)
    const t = await p.evaluate(() => { const out = {}; let s = 5; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
      const dirs = []; for (let i = 0; i < 4000; i++) { const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z); dirs.push([q * Math.cos(a), z, q * Math.sin(a)]); }
      for (const b of BODIES) { let t0 = performance.now(), hs = 0, mn = 1e9, mx = -1e9; const hh = []; for (const d of dirs) { const h = heightAt(b, d[0], d[1], d[2]); hh.push(h); if (h < mn) mn = h; if (h > mx) mx = h; } const tH = (performance.now() - t0) / dirs.length * 1000;
        t0 = performance.now(); dirs.forEach((d, i) => colorAt(b, d[0], d[1], d[2], hh[i], .1)); const tC = (performance.now() - t0) / dirs.length * 1000;
        hh.sort((a, c) => a - c); const sea = b.water ? hh.filter(h => h < 0).length / hh.length : 0;
        out[b.name] = {usHeight: +tH.toFixed(1), usColor: +tC.toFixed(1), hMin: Math.round(mn), hMax: Math.round(mx), p05: Math.round(hh[200]), p50: Math.round(hh[2000]), p95: Math.round(hh[3800]), seaFrac: +sea.toFixed(2), craters: b.craters ? b.craters.length : 0, soiKm: b.soi ? Math.round(b.soi / 1000) : 0, periodH: b.period ? +(b.period / 3600).toFixed(1) : 0}; }
      return out; });
    log('height/colour cost (µs per call) and height stats', t);
    // 2. distances between worlds now, far plane
    const d = await p.evaluate(() => { const o = {FAR, t: G.t, pairs: []}; for (let i = 0; i < BODIES.length; i++) for (let j = i + 1; j < BODIES.length; j++) o.pairs.push([BODIES[i].name, BODIES[j].name, Math.round(BODIES[i].c.distanceTo(BODIES[j].c) / 1e6)]); return o; });
    log('distances (1000 km)', d);
    // 3. the map: jump to orbit, open the map, look at it; then Tab to the Moon (MOON has no desc)
    await H.jump(p, 'orbit');
    await p.evaluate(() => { mapToggle(true); });
    await H.tick(p, 3);
    log('map', await H.shotPage(p, path.join(OUT, 'map-01-ship.png'), {frames: 1}));
    const e0 = g.errors.length;
    await H.key(p, 'Tab'); await H.tick(p, 2); await H.key(p, 'Tab'); await H.tick(p, 2);
    log('after Tab x2: focus', await p.evaluate(() => [MAPV.focus, NAVT.b && NAVT.b.name]), 'new errors', g.errors.slice(e0), await p.evaluate(() => __H.errs.slice(-3)));
    await p.evaluate(() => { MAPV.dist = 900; }); await H.tick(p, 2);
    log('map moon', await H.shotPage(p, path.join(OUT, 'map-02-moon.png'), {frames: 1}));
    await H.key(p, 'Tab'); await H.tick(p, 2); await p.evaluate(() => { MAPV.dist = 600; }); await H.tick(p, 2);
    log('map rust', await H.shotPage(p, path.join(OUT, 'map-03-rust.png'), {frames: 1}));
    await p.evaluate(() => { MAPV.focus = 1; MAPV.dist = 130000; MAPV.pitch = 1.1; }); await H.tick(p, 2);
    log('map system', await H.shotPage(p, path.join(OUT, 'map-04-system.png'), {frames: 1}));
    await p.evaluate(() => { mapToggle(false); });
    log('errors', g.errors.slice(0, 6));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
