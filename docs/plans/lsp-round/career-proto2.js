// second prototype pass: Safe return credit, crash accounting, a walk-up desk outside the hangar, in-memory mode switch
const H = require(__dirname + '/harness.js'); const D = __dirname;
(async () => {
  const g = await H.open({root: '/home/user/jjfanwars.github.io', viewport: {width: 1280, height: 720}}); const p = g.page;
  try { await H.start(p, {sky: false}); await p.addScriptTag({path: D + '/career-inpage.js'});
    const f1 = await p.evaluate(() => { CARP.on = true; for (const k in MIS) delete MIS[k]; Object.assign(MIS, {done: {}, cur: 'hop', mini: false});
      onFoot(); shipApply([{k: 'flea', fins: 1}], 'Flea Hopper'); clearDebris(); resetRocket(); newFlight(); board(); toPilot(); setSas('up'); stage();
      const r0 = render; render = function () {}; let frames = 0, strip = false, prevAlt = 0;
      try { for (; frames < 9000; frames++) { __H.tick(1, 50); if (R.st === 'landed' || R.st === 'dead') break; if (R.st !== 'fly') continue; if (G.wi < 2) setWarp(2); const alt = altAbove();
          if (!strip && actS().thrust === 0 && alt < prevAlt) { while (R.bot < STAGES.length - 1) stage(); stage(); strip = true; } prevAlt = alt; } __H.tick(12, 50); } finally { render = r0; }
      return {st: R.st, done: Object.keys(MIS.done), cur: MIS.cur, funds: CARP.funds, sci: CARP.sci, log: CARP.log.slice(), saved: Object.keys(localStorage).sort()}; });
    console.log('FLIGHT', JSON.stringify(f1));
    const crash = await p.evaluate(() => { recoverVessel(); const f0 = CARP.funds; onFoot(); resetRocket(); newFlight(); board(); toPilot(); setSas('up'); stage(); const r0 = render; render = function () {};
      try { __H.tick(120, 50); const mid = CARP.funds, alt = Math.round(altAbove()); explode('test crash'); __H.tick(100, 50); return {f0, mid, alt, st: R.st, on: R.on, funds: CARP.funds, flight: CARP.flight, cont: !!flightSaved()}; } finally { render = r0; } });
    console.log('CRASH', JSON.stringify(crash));
    // a desk in mission control (outside world.js's 30 m hangar box): own near-check through the same hideHud hook, F through world.js's key handler
    const desk = await p.evaluate(() => { const v = new V3(), ACTS = [{x: -71.3, z: 75.5, r: 2.4, t: 'F · Contracts desk', fn: () => { window.__desk = (window.__desk || 0) + 1; }}];
      const h0 = FLIGHT.hideHud; FLIGHT.hideHud = function () { h0.call(this); if (WLD.near || !G.on || G.paused || R.on || P.body !== PLANET || !site.p) return; const s = bodyToSite(P.pos, v); if (s.y > 3) return;
        for (const a of ACTS) if (Math.hypot(s.x - a.x, s.z - a.z) < a.r) { WLD.near = a; const el = $('act'); el.classList.remove('hidden'); el.textContent = a.t; } };
      onFoot(); P.body = PLANET; placeAt(-71.6, .1, 76.2, 1.57, 0); G.noGrav = true; const r0 = render; render = function () {}; try { __H.tick(3, 50); } finally { render = r0; }
      const s = bodyToSite(P.pos, new V3()); return {prompt: $('act').classList.contains('hidden') ? null : $('act').textContent, site: [s.x.toFixed(1), s.y.toFixed(1), s.z.toFixed(1)]}; });
    await H.key(p, 'KeyF'); const pressed = await p.evaluate(() => window.__desk || 0);
    console.log('DESK', JSON.stringify(desk), 'F fired', pressed);
    await H.buildTerrain(p); await H.settle(p); console.log('shot', JSON.stringify(await H.shotPage(p, D + '/out/career/proto-3-desk.png')));
    // in-memory mode switch back to sandbox: state must come back from the ye-* keys
    const sw = await p.evaluate(() => { const car = {done: Object.keys(MIS.done), ship: SHIP.name}; CARP.on = false;
      for (const k in MIS) delete MIS[k]; Object.assign(MIS, {done: {}, cur: 'hop', mini: false}, JSON.parse(localStorage.getItem('ye-mis') || '{}'));
      const s = JSON.parse(localStorage.getItem('ye-ship') || 'null'); if (s && s.parts.every(partOk)) shipApply(s.parts, s.name, s.paint); resetRocket(); vesUnpack([]); vesLoad(); menuRefresh();
      return {car, sand: {done: Object.keys(MIS.done), ship: SHIP.name, stages: STAGES.length, cont: !$('cont').classList.contains('hidden')}}; });
    console.log('SWITCH', JSON.stringify(sw)); console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
