// node p7b-hitches.js <gfx> : one-off costs. (1) the sky-reflection (PMREM) refresh every 3 s, (2) programs compiled on first use per event, (3) boot CPU profile
const fs = require('fs'), path = require('path');
const {H, ROOT, install, passTable, cpuProfile} = require('./lib.js');
const gfx = process.argv[2] || 'med';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const cdp = await p.context().newCDPSession(p); const res = {gfx};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  try {
    // ---- (3) boot profile: reload with the profiler on
    res.bootMs = g.bootMs;
    const boot = await cpuProfile(p, cdp, async () => { const t0 = performance.now(); return t0; }, null, {top: 5});
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 500}); await cdp.send('Profiler.start');
    const tb = Date.now(); await p.reload({waitUntil: 'load', timeout: 180000}); await p.waitForFunction(() => typeof YE !== 'undefined' && YE.G && YE.FLIGHT && document.getElementById('load').classList.contains('hidden'), null, {timeout: 180000, polling: 200});
    const {profile} = await cdp.send('Profiler.stop'); res.reloadMs = Date.now() - tb;
    { const dt = profile.timeDeltas, sm = profile.samples, self = new Map(), byId = new Map(); for (const n of profile.nodes) byId.set(n.id, n); let tot = 0; for (let i = 0; i < sm.length; i++) { self.set(sm[i], (self.get(sm[i]) || 0) + dt[i] / 1000); tot += dt[i] / 1000; }
      const keyOf = n => { const cf = n.callFrame, url = (cf.url || '').replace(/^.*\//, '').replace(/\?.*$/, ''); return (cf.functionName || '(anon)') + ' ' + url + ':' + (cf.lineNumber + 1); };
      const incl = new Map(), stack = new Set(); const walk = n => { let t = self.get(n.id) || 0; const k = keyOf(n), top = !stack.has(k); if (top) stack.add(k); for (const c of n.children || []) t += walk(byId.get(c)); if (top) { stack.delete(k); incl.set(k, (incl.get(k) || 0) + t); } return t; }; walk(profile.nodes[0]);
      const agg = new Map(); for (const [id, ms] of self) { const k = keyOf(byId.get(id)); agg.set(k, (agg.get(k) || 0) + ms); }
      res.boot = {totalMs: Math.round(tot), incl: [...incl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => ({fn: k, ms: Math.round(v)})), self: [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => ({fn: k, ms: Math.round(v)}))}; }
    lap('boot profile done, reload ' + res.reloadMs + ' ms'); fs.writeFileSync(path.join(OUT, `p7b-${gfx}.json`), JSON.stringify(res, null, 1));
    res.resources = await p.evaluate(() => { const r = performance.getEntriesByType('resource'); const by = {}; let tot = 0; for (const e of r) { const ext = (e.name.match(/\.([a-z0-9]+)(\?|$)/) || [])[1] || '?'; const kb = (e.encodedBodySize || e.transferSize || 0) / 1024; by[ext] = by[ext] || {n: 0, kb: 0}; by[ext].n++; by[ext].kb = Math.round(by[ext].kb + kb); tot += kb; } return {count: r.length, totalKB: Math.round(tot), byExt: by, biggest: r.map(e => ({f: e.name.replace(/^.*:\d+\//, ''), kb: Math.round((e.encodedBodySize || 0) / 1024)})).sort((a, b) => b.kb - a.kb).slice(0, 12)}; });
    // ---- start; first frames
    const st = await H.start(p, {gfx}); res.start = st.parts; lap('start ' + JSON.stringify(st.parts)); await install(p);
    // ---- (1) PMREM refresh: a normal frame vs a frame where updateEnv fires
    const frameCost = async force => p.evaluate(force => { __H.sync(); if (force) envT = 0; else envT = 99; const I = RND.info, a0 = I.autoReset; I.autoReset = false; I.reset(); const t0 = performance.now(); __H.tick(1); const js = performance.now() - t0; __H.sync(); const all = performance.now() - t0; const r = {jsMs: +js.toFixed(1), frameMs: +all.toFixed(1), calls: I.render.calls}; I.autoReset = a0; I.reset(); return r; }, force);
    const norm = [], env = [], after = []; for (let i = 0; i < 3; i++) { norm.push(await frameCost(false)); env.push(await frameCost(true)); after.push(await frameCost(false)); }
    res.pmrem = {normal: norm, withEnvUpdate: env, frameAfter: after}; lap('pmrem ' + JSON.stringify(res.pmrem));
    const prof = async force => { const r = await cpuProfile(p, cdp, force => { __H.sync(); envT = force ? 0 : 99; __H.tick(1); const r0 = render; return 1; }, force, {top: 14, topIncl: 30, snip: true}); return {totalMs: r.totalMs, incl: r.incl.slice(0, 26), top: r.top.slice(0, 14)}; };
    res.pmremProfile = {env: await prof(true), after: await prof(false), normal: await prof(false)}; await p.evaluate(() => __H.sync());
    lap('pmrem profile: env frame JS ' + res.pmremProfile.env.totalMs + ' / frame after ' + res.pmremProfile.after.totalMs + ' / normal ' + res.pmremProfile.normal.totalMs);
    fs.writeFileSync(path.join(OUT, `p7b-${gfx}.json`), JSON.stringify(res, null, 1));
    // ---- (2) programs compiled lazily: render one frame after each event, count new programs and the extra frame time
    const ev = []; const step = async (name, fn) => { if (fn) await p.evaluate(fn); await H.tick(p, 2, {render: false}); await H.buildTerrain(p, 6000);
      const r = await p.evaluate(() => { const n0 = RND.info.programs.length, tx0 = RND.info.memory.textures, g0 = RND.info.memory.geometries; __H.sync(); let t0 = performance.now(); __H.tick(1); __H.sync(); const first = performance.now() - t0; t0 = performance.now(); __H.tick(1); __H.sync(); const second = performance.now() - t0;
        return {newPrograms: RND.info.programs.length - n0, programs: RND.info.programs.length, newTextures: RND.info.memory.textures - tx0, newGeometries: RND.info.memory.geometries - g0, firstFrameMs: Math.round(first), nextFrameMs: Math.round(second)}; });
      r.name = name; r.hitchMs = r.firstFrameMs - r.nextFrameMs; ev.push(r); lap(JSON.stringify(r)); res.events = ev; fs.writeFileSync(path.join(OUT, `p7b-${gfx}.json`), JSON.stringify(res, null, 1)); };
    await step('on foot at the site (already warm)');
    await step('look at the hangar inside', () => { YE.placeAt(0, .1, 20, 0, .05); });
    await step('mission control', () => { YE.TESTS.mc(); });
    await step('board: cabin, pilot seat', () => { YE.TESTS.pad(); });
    await step('chase view on the pad', () => { C.view = 'out'; });
    await step('engine lit (plume, smoke, flame light)', () => { YE.stage(); for (let i = 0; i < 40; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); FLIGHT.visuals(.05); } });
    await step('staging (debris)', () => { YE.stage(); for (let i = 0; i < 10; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); FLIGHT.visuals(.05); } });
    await step('80 km orbit', () => { YE.TESTS.orbit(); C.view = 'out'; });
    await step('map view', () => { YE.mapToggle(); }); await p.evaluate(() => YE.mapToggle());
    await step('re-entry plasma', () => { YE.TESTS.reentry(); C.view = 'out'; for (let i = 0; i < 200; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); FLIGHT.visuals(.05); } });
    await step('parachute', () => { YE.TESTS.chute(); for (let i = 0; i < 100; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); FLIGHT.visuals(.05); } });
    await step('explosion', () => { YE.explode(); for (let i = 0; i < 4; i++) { FLIGHT.visuals(.05); } });
    await step('Moon orbit', () => { YE.TESTS.moonOrbit(); });
    await step('Moon walk (boulders)', () => { YE.TESTS.moonWalk(); });
    await step('Rust orbit (dust haze)', () => { YE.TESTS.rustOrbit(); });
    await step('Ember walk (lava)', () => { YE.TESTS.emberWalk(); });
    await step('station inside', () => { YE.TESTS.stationIn(); });
    await step('builder open (own renderer)', () => { onFoot(); YE.bldOpen(); }); await p.evaluate(() => YE.bldClose());
    res.errors = g.errors; res.mem = H.memMB();
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p7b-${gfx}.json`), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({bootMs: res.bootMs, reloadMs: res.reloadMs, start: res.start, pmrem: res.pmrem, events: res.events, resources: res.resources}, null, 1));
  console.log('BOOT incl'); for (const t of res.boot.incl.slice(0, 45)) console.log('  ' + String(t.ms).padStart(6) + '  ' + t.fn); console.log('BOOT self'); for (const t of res.boot.self.slice(0, 25)) console.log('  ' + String(t.ms).padStart(6) + '  ' + t.fn);
  console.log('PMREM env frame incl'); for (const t of res.pmremProfile.env.incl) console.log('  ' + String(t.ms).padStart(7) + '  ' + t.fn); console.log('frame AFTER env incl'); for (const t of res.pmremProfile.after.incl) console.log('  ' + String(t.ms).padStart(7) + '  ' + t.fn);
  console.log('errors', res.errors);
})().catch(e => { console.error(e); process.exit(1); });
