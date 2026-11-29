// career-proto.js: inject the throwaway prototype (career-inpage.js) into the unmodified game and fly a real first career flight.
// node career-proto.js <repoRoot>
const path = require('path'), fs = require('fs');
const D = __dirname;
const H = require(D + '/harness.js');
const ROOT = path.resolve(process.argv[2] || '/home/user/jjfanwars.github.io');
const OUT = D + '/out/career'; fs.mkdirSync(OUT, {recursive: true});

(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}});
  const p = g.page;
  try {
    await H.start(p, {sky: false});
    await p.addScriptTag({path: D + '/career-inpage.js'});
    // ---- 0. sandbox writes first, so we can see they stay put
    const s0 = await p.evaluate(() => { misSave(); bldSaveCur(); return Object.keys(localStorage).sort().map(k => k + ':' + localStorage.getItem(k).length); });
    console.log('sandbox keys before career', s0.join(' '));
    // ---- 1. career on: fresh mission state in memory, starter ship, real flight on a Flea
    const f1 = await p.evaluate(() => {
      CARP.on = true; for (const k in MIS) delete MIS[k]; Object.assign(MIS, {done: {}, cur: 'hop', mini: false});
      const parts = [{k: 'flea', fins: 1}]; onFoot(); shipApply(parts, 'Flea Hopper'); bldSaveCur(); clearDebris(); resetRocket(); newFlight(); board(); toPilot(); setSas('up'); stage();
      const r0 = render; render = function () {}; let frames = 0, strip = false, prevAlt = 0, maxAlt = 0;
      try { for (; frames < 9000; frames++) { __H.tick(1, 50); if (R.st === 'landed' || R.st === 'dead' || (R.st === 'pad' && frames > 100)) break;
          if (R.st !== 'fly') continue; if (G.wi < 2) setWarp(2); const alt = altAbove(); maxAlt = Math.max(maxAlt, alt);
          if (!strip && actS().thrust === 0 && alt < prevAlt) { while (R.bot < STAGES.length - 1) stage(); stage(); strip = true; } prevAlt = alt; } } finally { render = r0; }
      return {frames, st: R.st, maxAlt: Math.round(maxAlt), landV: R.landV, pad: Math.round(R.lp.distanceTo(site.p)), done: Object.keys(MIS.done), funds: CARP.funds, sci: CARP.sci, log: CARP.log.slice(), launchHasCar: !!(LAUNCH && LAUNCH.car), flog: Object.keys(FLOG).filter(k => FLOG[k] === true), tGame: Math.round(G.t)};
    });
    console.log('FLIGHT 1 (Flea, straight up)', JSON.stringify(f1, null, 1));
    await H.tick(p, 2, {render: false});
    const shot1 = await H.shotPage(p, OUT + '/proto-1-landed.png', {frames: 1});
    console.log('shot', JSON.stringify(shot1));
    const rec = await p.evaluate(() => { const before = CARP.funds, att = ATTACHED(); recoverVessel(); return {before, attachedValue: att, after: CARP.funds, st: R.st, on: R.on, log: CARP.log.slice(-1)}; });
    console.log('RECOVER', JSON.stringify(rec));
    // ---- 2. revert: launch again, fly 6 s, revert to launch
    const rv = await p.evaluate(() => { const f0 = CARP.funds, s0 = CARP.sci; onFoot(); resetRocket(); newFlight(); board(); toPilot(); setSas('up'); stage();
      const r0 = render; render = function () {}; try { __H.tick(160, 50); } finally { render = r0; } const mid = {funds: CARP.funds, st: R.st, alt: Math.round(altAbove()), launch: !!LAUNCH};
      revertLaunch(false); return {f0, s0, mid, after: {funds: CARP.funds, sci: CARP.sci, st: R.st}, log: CARP.log.slice(-2)}; });
    console.log('REVERT', JSON.stringify(rv));
    // ---- 3. broke: the pad gate
    const gate = await p.evaluate(() => { const keep = CARP.funds; CARP.funds = 100; onFoot(); resetRocket(); newFlight(); board(); toPilot(); stage(); const r = {lit: R.lit, st: R.st, log: CARP.log.slice(-1)}; CARP.funds = keep; return r; });
    console.log('GATE', JSON.stringify(gate));
    // ---- 4. crash accounting: explode on the pad after liftoff
    // ---- 5. storage separation
    const keys = await p.evaluate(() => { misSave(); const raw = Storage.prototype.getItem; CARP.on = false; const all = Object.keys(localStorage).sort().map(k => k + ':' + localStorage.getItem(k).length); const sand = JSON.parse(localStorage.getItem('ye-mis')), car = JSON.parse(localStorage.getItem('yc-mis') || 'null'), ship = JSON.parse(localStorage.getItem('ye-ship')), cship = JSON.parse(localStorage.getItem('yc-ship') || 'null'); CARP.on = true;
      return {all, sandboxDone: Object.keys(sand.done), careerDone: car && Object.keys(car.done), sandboxShip: ship.name, careerShip: cship && cship.name}; });
    console.log('STORAGE', JSON.stringify(keys));
    // ---- 6. builder: prices in the catalogue through the partStat wrapper
    const bld = await p.evaluate(() => { bldOpen(); const rows = [...$('bldParts').querySelectorAll('[data-add]')].slice(0, 3).map(b => b.textContent), n = $('bldParts').querySelectorAll('[data-add]').length, rad = $('bldParts').querySelectorAll('[data-rad]').length, side = $('bldParts').querySelectorAll('[data-side]').length, cargo = $('bldParts').querySelectorAll('[data-cargo]').length; return {rows, n, rad, side, cargo}; });
    console.log('BUILDER', JSON.stringify(bld));
    await p.evaluate(() => new Promise(r => setTimeout(r, 300)));
    await p.screenshot({path: OUT + '/proto-2-builder.png'});
    await p.evaluate(() => bldClose());
    // ---- 7. more tier-2 candidates on the ascent guide
    const C = {
      'T2a tS+cricket/dec/tM+hopper': [{k: 'tS'}, {k: 'cricket'}, {k: 'dec'}, {k: 'tM', fins: 1}, {k: 'hopper'}],
      'T2b tM+hopper/dec/hammer': [{k: 'tM'}, {k: 'hopper'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'T2c tS+hopper/dec/hammer': [{k: 'tS'}, {k: 'hopper'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'T2d sXL+cricket/dec/tS+hopper': [{k: 'sXL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'tS', fins: 1}, {k: 'hopper'}],
      'T1b sXL+cricket/dec/hammer (again)': [{k: 'sXL'}, {k: 'cricket'}, {k: 'dec'}, {k: 'hammer', fins: 1}],
      'T3 tM+swift/dec/tL+mule': [{k: 'tM'}, {k: 'swift'}, {k: 'dec'}, {k: 'tL', fins: 1}, {k: 'mule'}],
      'T3L tM+tM(legs)+swift/dec/tL+tL+mule = Lucas I': [{k: 'tM'}, {k: 'tM', legs: 1}, {k: 'swift'}, {k: 'dec'}, {k: 'tL'}, {k: 'tL', fins: 1}, {k: 'mule'}],
    };
    await p.evaluate(() => { CARP.on = false; });
    for (const n in C) { const r = await p.evaluate(([parts, n]) => Object.assign(STAT(parts), FLYG(parts, n)), [C[n], n]); console.log('GUIDE', JSON.stringify(r)); }
    console.log('errors', JSON.stringify(g.errors.slice(0, 6)));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
