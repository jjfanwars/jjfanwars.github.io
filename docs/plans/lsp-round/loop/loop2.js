// Loop playtest part 2: the first flights of a new player.
//  A: press Space and do nothing else.   B: follow the mission card (Safe return).
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot, sitPilot} = require('./lib.js');
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    // ---------- board at the pad like a player (teleport next to the pad, F, W, F)
    await p.evaluate(() => { YE.placeAt(245, 1, 46, -Math.PI / 2, .5); });
    await H.tick(p, 2, {render: false});
    log('at pad canBoard', await p.evaluate(() => canBoard()), (await ui(p)).rTag);
    await hudShot(p, '05b-at-pad-lookup.png');
    await H.key(p, 'KeyF'); await H.tick(p, 2, {render: false});
    log('sit', await sitPilot(p)); await H.tick(p, 6, {render: false});
    log('SEATED ui', await ui(p)); log('hints', await hints(p));
    await hudShot(p, '07-pilot-seat-pad.png');
    // ---------- A: Space and nothing else
    await H.key(p, 'Space'); await H.tick(p, 4, {render: false});
    log('A0', await st(p), await ui(p));
    const ev = [];
    for (const [name, cond, max] of [['liftoff', "R.st==='fly'", 400], ['2km', 'FLOG.maxAlt>2000||R.st!==\'fly\'', 4000], ['22km', "FLOG.space||R.st!=='fly'", 6000], ['burnout', "R.fuel[0]<=0||R.st!=='fly'", 6000]]) { const r = await run(p, cond, max); ev.push([name, r, await st(p)]); }
    log('A events', ev); log('A hints', await hints(p)); log('A ui at burnout', await ui(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); });
    await hudShot(p, '08-naive-burnout-chase.png');
    await p.evaluate(() => { C.view = 'in'; });
    // nothing pressed: coast to apoapsis, fall, crash
    let r = await run(p, "R.st!=='fly'||vertSpeed()<0", 40000); log('A apoapsis', r, await st(p));
    r = await run(p, "R.st!=='fly'", 60000); log('A end', r, await st(p)); log('A hints', await hints(p)); log('A ui end', await ui(p));
    await H.tick(p, 3, {render: false}); await H.shotPage(p, OUT + '/09-crash-report.png', {frames: 1});
    log('A ui crash', await ui(p));
    r = await run(p, "R.st==='pad'", 400); log('A respawn', r, await st(p), await ui(p), await p.evaluate(() => { const s = bodyToSite(P.pos, new V3()); return {on: R.on, x: s.x, z: s.z, boom: localStorage.getItem('ye-boom'), flog: JSON.stringify(FLOG)}; }));
    log('A hints', await hints(p));
    await hudShot(p, '10-after-crash-respawn.png');

    // ---------- B: follow the card: hangar stand F (48 m walk), Space, at burnout Space, Space x2 (drop the full upper stage), Space (chute)
    const walk = await p.evaluate(() => { const r0 = render; render = function () {}; keys.KeyW = true; let n = 0; try { while (n < 1200 && !WLD.near) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } const s = bodyToSite(P.pos, new V3()); return {frames: n, s: n * .05, x: s.x, z: s.z, act: document.getElementById('act').innerText}; });
    log('B walk into the hangar (walking speed)', walk);
    await hudShot(p, '11-hangar-stand-prompt.png');
    await H.key(p, 'KeyF'); await H.tick(p, 4, {render: false});
    log('B after F at stand', await st(p), await ui(p)); log('hints', await hints(p));
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false});
    r = await run(p, "R.fuel[0]<=0||R.st!=='fly'", 8000); log('B burnout', r, await st(p));
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false}); log('B staged', await st(p), (await ui(p)).hint, (await ui(p)).mis);
    // the card (Safe return is not current yet: the card follows MIS.cur). What is current now?
    log('B card now', (await ui(p)).mis);
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false}); log('B space again (full upper stage)', await st(p), (await ui(p)).hint);
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false}); log('B space x2', await st(p), (await ui(p)).hint);
    await H.key(p, 'Space'); await H.tick(p, 2, {render: false}); log('B chute', await st(p), (await ui(p)).hint);
    log('B hints', await hints(p));
    r = await run(p, "R.st!=='fly'||vertSpeed()<0", 40000); log('B apoapsis (x1)', r, await st(p));
    r = await run(p, "R.st!=='fly'||R.chute===2", 60000); log('B chute opens (x1)', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '12-chute-descent.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='fly'", 60000); log('B landed (x1)', r, await st(p)); log('B hints', await hints(p));
    await H.tick(p, 8, {render: false});
    log('B ui landed', await ui(p)); log('B FLOG', await p.evaluate(() => JSON.stringify(FLOG)));
    await hudShot(p, '13-landed-report.png');
    log('B report html', await p.evaluate(() => document.getElementById('rep').innerHTML.slice(0, 1500)));
    // what next? F get up, walk to the hatch, F
    await H.key(p, 'KeyF'); await H.tick(p, 3, {render: false}); log('B got up', await ui(p), await p.evaluate(() => ({seat: C.seat, pos: [C.pos.x, C.pos.z], hatchA: CAB.hatchA})));
    const hatch = await p.evaluate(() => { const r0 = render; render = function () {}; let n = 0; C.yaw = Math.PI; keys.KeyW = true; try { while (n < 100 && !(cabinNear() && cabinNear().k === 'hatch')) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } return {n, near: cabinNear()}; });
    log('B hatch', hatch, (await ui(p)).act);
    await H.key(p, 'KeyF'); await H.tick(p, 4, {render: false});
    log('B outside', await ui(p), await p.evaluate(() => { const s = bodyToSite(P.pos, new V3()); return {on: R.on, x: Math.round(s.x), z: Math.round(s.z), dPad: Math.round(R.lp.distanceTo(site.p)), saved: !!flightSaved()}; }));
    log('B hints', await hints(p));
    await hudShot(p, '14-outside-after-landing.png');
    // Backspace on foot?
    await H.key(p, 'Backspace'); await H.tick(p, 2, {render: false}); log('B backspace on foot', await st(p), (await ui(p)).hint);
    // Esc: pause card
    await p.waitForTimeout(450); await H.key(p, 'Escape'); await H.tick(p, 1, {render: false});
    log('B pause flow', await p.evaluate(() => document.getElementById('pFlow').innerText));
    await H.shotPage(p, OUT + '/15-pause-after-landing.png', {frames: 0});
    await p.evaluate(() => { const b = [...document.querySelectorAll('#pFlow button')].find(b => /Recover/.test(b.innerText)); if (b) b.click(); else throw new Error('no recover button'); });
    await H.tick(p, 4, {render: false});
    log('B recovered', await st(p), await ui(p)); log('B hints', await hints(p));
    await hudShot(p, '16-after-recover.png');
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
