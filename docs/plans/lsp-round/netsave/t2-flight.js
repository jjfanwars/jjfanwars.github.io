// T2: flight save shape, and flightLoad with broken / future / reordered saves. node t2-flight.js
const D = '/tmp/claude-0/-home-user-jjfanwars-github-io/ffe53e6e-4e07-5d19-b54f-9ed2a8d6e2fa/scratchpad/lsp';
const H = require(D + '/harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const log = (...a) => console.log(...a.map(x => typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  const g = await H.open({root: ROOT});
  const p = g.page;
  try {
    await H.start(p, {sky: false});
    await H.launch(p);
    for (let i = 0; i < 12; i++) { await p.evaluate(() => { if (G.wi < 2 && !R.warpTo) YE.setWarp(2); }); await H.sim(p, 5); }
    const st = await H.state(p); log('flying', {st: st.st, alt: Math.round(st.alt), stage: st.stage, t: Math.round(st.t)});
    const save = await p.evaluate(() => { flightSave(); const s = localStorage.getItem('ye-flight'); const d = JSON.parse(s); return {bytes: s.length, keys: Object.keys(d), flogKeys: Object.keys(d.flog || {}), launchKeys: d.launch ? Object.keys(d.launch) : null, launchBytes: JSON.stringify(d.launch || null).length, shipBytes: JSON.stringify(d.ship).length, d}; });
    log('ye-flight', {bytes: save.bytes, keys: save.keys, flogKeys: save.flogKeys, launchKeys: save.launchKeys, launchBytes: save.launchBytes, shipBytes: save.shipBytes});
    log('sample', JSON.stringify(Object.assign({}, save.d, {flog: '…', launch: '…', ship: '…'})).slice(0, 700));
    const base = save.d;
    const run = async (name, mut, pre) => {
      const r = await p.evaluate(({base, mut, pre}) => { const d = JSON.parse(JSON.stringify(base)); (new Function('d', mut))(d); if (pre) (new Function(pre))(); let err = null; __H.errs.length = 0;
        try { flightLoad(d); } catch (e) { err = String(e && e.stack || e).slice(0, 300); }
        let stepErr = null; try { for (let i = 0; i < 20; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); } FLIGHT.visuals(.05); } catch (e) { stepErr = String(e && e.stack || e).slice(0, 300); }
        const b = domBody(R.pos); return {err, stepErr, ship: SHIP.name, stages: STAGES.length, fuelLen: R.fuel.length, bot: R.bot, st: R.st, body: R.body.name, dom: b.name, alt: Math.round(R.pos.distanceTo(b.c) - b.R), mass: rocketMass(), posOk: isFinite(R.pos.x), qOk: isFinite(R.q.x), fuel: R.fuel.map(f => Math.round(f)), on: R.on, seat: C.seat, hErrs: __H.errs.slice(0, 3)}; }, {base, mut, pre});
      log('CASE ' + name, r); };
    await run('clean reload', '');
    await run('unknown part in d.ship, current ship = Hopper (1 stage + capsule)', "d.ship.parts[1] = {k: 'warpdrive'};", "shipApply(cloneParts(SHIP_PRESETS['Hopper']), 'Hopper'); resetRocket();");
    await run('unknown part in d.ship, current ship = Mega Lifter (more stages)', "d.ship.parts[1] = {k: 'warpdrive'};", "shipApply(cloneParts(SHIP_PRESETS['Mega Lifter']), 'Mega Lifter'); resetRocket();");
    await run('no d.ship (pre-builder save)', 'delete d.ship;', "shipApply(cloneParts(SHIP_PRESETS['Hopper']), 'Hopper'); resetRocket();");
    await run('extra per-part fields survive', "d.ship.parts[0].len = 2; d.ship.parts[0].tex = 'x';");
    log('  parts after', await p.evaluate(() => JSON.stringify(SHIP.parts[0])));
    await run('bot beyond stages', 'd.bot = 9;');
    await run('fuel array too short', 'd.fuel = [100];');
    await run('no flog, no w, no lq', 'delete d.flog; delete d.w; delete d.lq;');
    await run('body index 9', 'd.body = 9;');
    await run('legacy body m', "d.body = 'm';");
    // landed on the Moon, then the same save read with the Moon's index shifted (a body inserted before it)
    const lp = await p.evaluate(() => { shipApply(cloneParts(SHIP_PRESETS['Lucas I']), 'Lucas I'); resetRocket(); dropStage(); const h = heightAt(MOON, 1, 0, 0); return [MOON.R + h + (R.comY - lowY(R.bot)), 0, 0]; });
    const landed = `d.st = 'landed'; d.bot = 1; d.fuel[0] = 0; d.lit = false; d.thr = 0; d.lp = ${JSON.stringify(lp)}; d.lq = [0, 0, -0.7071, 0.7071]; d.seat = 0;`;
    await run('landed on the Moon (body 1)', landed + 'd.body = 1;');
    log('  radar', await p.evaluate(() => Math.round(radarAlt() * 10) / 10));
    await run('same save, index shifted to 2 (Rust)', landed + 'd.body = 2;');
    log('  radar', await p.evaluate(() => Math.round(radarAlt())), 'state after 5 s more', await p.evaluate(() => { for (let i = 0; i < 100; i++) { G.t += .05; for (const b of BODIES) bodyState(b, G.t); FLIGHT.step(.05); } return {st: R.st, alt: Math.round(R.pos.distanceTo(R.body.c) - R.body.R)}; }));
    await run('launch snapshot with an unknown module then revertLaunch', "d.launch = {t: 5, ves: [{id: 'x', name: 'X', b: 0, t0: 0, r: [700000,0,0], v: [0,0,2245], q: [0,0,0,1], mods: [{k: 'reactor', p: [0,0,0], q: [0,0,0,1], used: []}]}], ship: {parts: [{k: 'warpdrive'}], name: 'F', paint: {}}};");
    log('  revert', await p.evaluate(() => { let e = null; try { YE.revertLaunch(false); } catch (x) { e = String(x); } return {e, t: G.t, ves: VES.list.length, ship: SHIP.name, st: R.st, world: localStorage.getItem('ye-world')}; }));
    await run('dock to a missing station', "d.dock = {id: 'nope', mi: 0, j: 1};");
    log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
