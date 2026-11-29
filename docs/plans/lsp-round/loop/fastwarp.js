// Can the guide ascent and the parachute descent run at higher physics warp? (warpCap lifted in the page; substeps stay 20 ms)
const {H, ROOT, log, install, run, st, hints} = require('./lib.js');
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 800, height: 450}, clearStorage: true, storage: {}});
  const p = g.page;
  try {
    await H.start(p, {sky: false}); await install(p);
    for (const [wi, ship] of [[2, 'Lucas I'], [2, 'Atlas Pro'], [3, 'Atlas Pro'], [3, 'Sparrow (solids)']]) {
      const res = await p.evaluate(({wi, ship}) => {
        const wc0 = warpCap; warpCap = function () { const c = wc0(); if (R.on && R.st === 'fly' && c.mx === 2) return {mx: Math.max(2, wi), why: c.why}; return c; };
        const wg0 = warpGuard; 
        onFoot(); shipApply(cloneParts(SHIP_PRESETS[ship]), ship); resetRocket(); newFlight(); FLOG.test = false; board(); toPilot(); setSas('guide'); stage();
        const r0 = render; render = function () {}; let n = 0, ms = 0, worst = 0; const t0 = G.t;
        try { while (n < 30000) { if (!R.warpTo && G.wi < wi) { const c = warpCap(); let w = Math.min(wi, c.mx); G.wi = w; G.warp = WARPS[w]; } const a = performance.now(); __H.tick(1, 50); const d = performance.now() - a; ms += d; if (d > worst) worst = d; n++; if ((FLOG.orbit && !NODE) || R.st !== 'fly' || (G.t - t0 > 1500)) break; } }
        finally { render = r0; warpCap = wc0; }
        const o = R.st === 'fly' ? orbitEl(PLANET) : null;
        return {ship, warp: WARPS[wi], frames: n, wallS: +(n * .05).toFixed(1), gameS: +(G.t - t0).toFixed(0), st: R.st, ap: o ? Math.round(o.ap / 100) / 10 : null, pe: o ? Math.round(o.pe / 100) / 10 : null, fuel: R.fuel.map(Math.round), bot: R.bot, msPerFrame: +(ms / n).toFixed(2), worstMs: +worst.toFixed(1), topG: +(FLOG.topG || 0).toFixed(1), topQ: Math.round((FLOG.topQ || 0) / 100) / 10};
      }, {wi, ship});
      log('ASCENT', res); await hints(p);
    }
    // parachute descent at x4 / x10 / x50: from the chute test jump (capsule falling with the chute armed)
    for (const wi of [2, 3, 4]) {
      const res = await p.evaluate(wi => {
        const wc0 = warpCap; warpCap = function () { const c = wc0(); if (R.on && R.st === 'fly' && c.mx === 2) return {mx: Math.max(2, wi), why: c.why}; return c; };
        shipApply(cloneParts(SHIP_PRESETS['Lucas I']), 'Lucas I'); YE.TESTS.chute(); document.getElementById('test').classList.add('hidden');
        const r0 = render; render = function () {}; let n = 0; const t0 = G.t, a0 = altAbove();
        try { while (n < 30000) { if (G.wi < wi) { G.wi = wi; G.warp = WARPS[wi]; } __H.tick(1, 50); n++; if (R.st !== 'fly') break; } } finally { render = r0; warpCap = wc0; }
        return {warp: WARPS[wi], from: Math.round(a0), frames: n, wallS: +(n * .05).toFixed(1), gameS: +(G.t - t0).toFixed(0), st: R.st, landV: +(R.landV || 0).toFixed(1), why: REP.why};
      }, wi);
      log('CHUTE', res); await p.evaluate(() => { if (R.st === 'dead') { R.deadT = 0; } }); await H.tick(p, 3, {render: false}); await hints(p);
    }
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
