// career-probe.js: read-only numbers for the career design (parts, presets, candidate starter rockets flown through the real physics).
// node career-probe.js <repoRoot> [phase]
const path = require('path'), fs = require('fs');
const D = __dirname;
const H = require(D + '/harness.js');
const ROOT = path.resolve(process.argv[2] || '/home/user/jjfanwars.github.io');
const PHASE = process.argv[3] || 'all';
const OUT = D + '/out/career'; fs.mkdirSync(OUT, {recursive: true});

(async () => {
  const g = await H.open({root: ROOT});
  const p = g.page;
  try {
    await H.start(p, {sky: false});
    // price formula under test (career.js would carry the same defaults)
    await p.evaluate(() => {
      window.PRICE = d => { const p = PARTS[d.k] || d; let c;
        if (p.cat === 'tank') c = p.fuel * .04 + 30; else if (p.cat === 'engine') c = p.thrust / 1000 * 1.2 + Math.max(0, p.ispV - 280) * 6 * (p.nuke ? .5 : 1) + 100;
        else if (p.cat === 'srb') c = p.fuel * .03 + p.thrust / 1000 * .3 + 40; else if (p.cat === 'cargo') c = 900; else c = (p.dry || 0) + 40; return Math.round(c / 10) * 10; };
      window.RADP = {fins: 80, bigfins: 150, legs: 200, rcs: 150}; window.CAPP = 800;
      window.COST = parts => { let c = CAPP; for (const d of parts) { c += PRICE(d); for (const k in RADP) if (d[k]) c += RADP[k]; if (d.cargo) c += Math.round(MODULES[d.cargo].m * .3 / 10) * 10;
          if (d.side) { let s = 0; for (const q of d.side.parts) { s += PRICE(q); for (const k in RADP) if (q[k]) s += RADP[k]; } c += s * (d.side.n || 2); } } return c; };
      window.STAT = parts => { const st = shipLayout(parts), s = shipStats(st); return {mass: Math.round(s.mass), dv: Math.round(s.tot), dvS: Math.round(s.totS), twr: +(s.rows[0] ? s.rows[0].twr : 0).toFixed(2), h: +s.h.toFixed(1), stages: st.length - 1, cost: COST(parts), warn: st.flatMap(S => S.warn)}; };
      window.STEP = dt => { G.dt = dt; G.t += dt * G.warp; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(dt); };
      window.BEGIN = (parts, name, sas) => { onFoot(); setWarp(0); shipApply(cloneParts(parts), name); clearDebris(); resetRocket(); newFlight(); FLOG.test = false; board(); toPilot(); setSas(sas); R.thr = 1; stage(); };
      // straight up, drop dry stages, at the top strip to the capsule and arm the chute
      window.FLYV = (parts, name) => { BEGIN(parts, name, 'up'); let maxAlt = 0, maxV = 0, t = 0, apexT = 0, out = 'timeout', prevAlt = 0, stripped = false, burnT = 0; const dt = .05;
        while (t < 4000) { STEP(dt); t += dt; if (R.st === 'dead') { out = 'crash: ' + (REP.why || R.why || ''); break; } if (R.st === 'landed') { out = 'landed ' + (R.landV || 0).toFixed(1) + ' m/s'; break; }
          if (R.st !== 'fly') { if (t > 20) { out = 'never left the pad'; break; } continue; }
          const alt = R.pos.length() - PLANET.R; if (alt > maxAlt) { maxAlt = alt; apexT = t; } maxV = Math.max(maxV, relVel(new V3()).length()); if (R.F > 0) burnT = t;
          if (!stripped && actS().thrust === 0 && R.bot < STAGES.length - 1 && alt < prevAlt) { while (R.bot < STAGES.length - 1) stage(); stage(); stripped = true; }
          else if (!stripped && actS().thrust === 0 && R.bot < STAGES.length - 2) stage();
          prevAlt = alt; }
        return {name, out, maxAlt: Math.round(maxAlt), maxV: Math.round(maxV), burn: Math.round(burnT), t: Math.round(t), pad: R.st === 'landed' ? Math.round(R.lp.distanceTo(site.p)) : null}; };
      // ascent guide (5): stages by itself, cuts at Ap 80 km, circularises
      window.FLYG = (parts, name) => { BEGIN(parts, name, 'guide'); let t = 0, out = 'timeout', o = null, maxAlt = 0; const dt = .05, T0 = G.t; let n = 0;
        while (t < 4000 && n++ < 400000) { STEP(dt); t = G.t - T0; if (R.st === 'dead') { out = 'crash: ' + (REP.why || ''); break; } if (R.st === 'landed') { out = 'landed'; break; } if (R.st !== 'fly') { if (t > 20) { out = 'never left the pad'; break; } continue; }
          const alt = R.pos.length() - PLANET.R; maxAlt = Math.max(maxAlt, alt); o = orbitOf(PLANET); if (o.pe > PLANET.atmo + 2000 && !NODE) { out = 'orbit'; break; }
          if (actS().thrust === 0 && alt < 15000 && t > 30 && vertSpeed() < -20) { out = 'fell back'; break; } }
        return {name, out, t: Math.round(t), ap: o ? Math.round(o.ap) : null, pe: o ? Math.round(o.pe) : null, maxAlt: Math.round(maxAlt), bot: R.bot, fuel: R.fuel.map(f => Math.round(f)), dvLeft: Math.round(stageDv())}; };
    });

    const base = await p.evaluate(() => ({
      nParts: Object.keys(PARTS).length, cats: Object.values(PARTS).reduce((a, q) => (a[q.cat] = (a[q.cat] || 0) + 1, a), {}), radial: Object.keys(RADIAL), modules: Object.keys(MODULES),
      prices: Object.fromEntries(Object.keys(PARTS).map(k => [k, PRICE({k})])), dry: Object.fromEntries(Object.keys(PARTS).map(k => [k, PARTS[k].dry])),
      mis: MISD.map(m => [m.id, m.name, m.bonus ? 'bonus' : '', m.steps.length]), nMis: MISD.length, misCur: MIS.cur,
      presets: Object.fromEntries(Object.keys(SHIP_PRESETS).map(k => [k, STAT(SHIP_PRESETS[k])])),
      ye: Object.keys(YE).length, acts: WLD.acts.length, actsXZ: WLD.acts.map(a => [+a.x.toFixed(1), +a.z.toFixed(1), a.r]), pads: site.pads.map(v => v.toArray()), warps: WARPS,
      storage: Object.keys(localStorage), G0, soi: SATS.map(b => [b.name, Math.round(b.soi / 1000)]),
    }));
    fs.writeFileSync(OUT + '/base.json', JSON.stringify(base, null, 1));

    const C = {
      'A flea': [{k: 'flea', fins: 1}],
      'A2 hammer': [{k: 'hammer', fins: 1}],
      'B sL+cricket': [{k: 'sL', fins: 1}, {k: 'cricket'}],
      'B2 sXL+cricket': [{k: 'sXL', fins: 1}, {k: 'cricket'}],
      'B3 sL+ant': [{k: 'sL', fins: 1}, {k: 'ant'}],
      'C flea/dec/hammer': [{k: 'flea'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'C2 sL+cricket/dec/hammer': [{k: 'sL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'C3 sXL+cricket/dec/hammer': [{k: 'sXL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'D tS+hopper': [{k: 'tS', fins: 1}, {k: 'hopper'}],
      'D2 tS+tS+hopper': [{k: 'tS'}, {k: 'tS', fins: 1}, {k: 'hopper'}],
      'D3 tM+hopper': [{k: 'tM', fins: 1}, {k: 'hopper'}],
      'D4 tM+tS+hopper': [{k: 'tM'}, {k: 'tS', fins: 1}, {k: 'hopper'}],
      'E sXL+cricket/dec/tM+hopper': [{k: 'sXL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'tM', fins: 1}, {k: 'hopper'}],
      'E2 tS+cricket/dec/tM+hopper +2flea': [{k: 'tS'}, {k: 'cricket'}, {k: 'dec'}, {k: 'tM', fins: 1, side: {n: 2, parts: [{k: 'cone'}, {k: 'flea'}]}}, {k: 'hopper'}],
      'C4 sXL+sL+cricket/dec/hammer': [{k: 'sXL'}, {k: 'sL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'C5 sXL+cricket/dec/hammer+flea': [{k: 'sXL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'hammer'}, {k: 'dec'}, {k: 'flea', fins: 1}],
      'D5 tM+tM+hopper': [{k: 'tM'}, {k: 'tM', fins: 1}, {k: 'hopper'}],
      'E3 tS+cricket/dec/tM+tS+hopper': [{k: 'tS'}, {k: 'cricket'}, {k: 'dec'}, {k: 'tM'}, {k: 'tS', fins: 1}, {k: 'hopper'}],
      'F2 tM+swift/dec/tL+tM+mule': [{k: 'tM', legs: 1}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'tM', fins: 1}, {k: 'mule'}],
      'F tM+swift/dec/tL+mule': [{k: 'tM'}, {k: 'swift'}, {k: 'dec'}, {k: 'tL', fins: 1}, {k: 'mule'}],
      'G Hopper preset': [{k: 'tL', fins: 1}, {k: 'mule'}],
      'H Lucas I': [{k: 'tM'}, {k: 'tM', legs: 1}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'tL', fins: 1}, {k: 'mule'}],
    };
    const names = Object.keys(C);
    console.log('STATS');
    for (const n of names) console.log(n.padEnd(38), JSON.stringify(await p.evaluate(parts => STAT(parts), C[n])));
    if (PHASE === 'all' || PHASE === 'vert') {
      console.log('VERTICAL');
      for (const n of names.filter(n => /^(C4|C5|D5|E3)/.test(n))) { const t0 = Date.now(); const r = await p.evaluate(([parts, n]) => FLYV(parts, n), [C[n], n]); console.log(JSON.stringify(r), (Date.now() - t0) + 'ms'); }
    }
    if (PHASE === 'all' || PHASE === 'guide') {
      console.log('GUIDE');
      for (const n of names.filter(n => !/^(A|B|D t|D2)/.test(n))) { const t0 = Date.now(); const r = await p.evaluate(([parts, n]) => FLYG(parts, n), [C[n], n]); console.log(JSON.stringify(r), (Date.now() - t0) + 'ms'); }
    }
    console.log('errors', JSON.stringify(g.errors.slice(0, 5)));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
