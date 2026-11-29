// Loop playtest part 4: Orbit with the guide, map, Around the world, Come home, report, then the next goal.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {'ye-mis': {done: {hop: true, space: true, home: true, splash: true}, cur: 'orbit', mini: false}}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    // hangar stand
    await p.evaluate(() => { const r0 = render; render = function () {}; keys.KeyW = true; let n = 0; try { while (n < 1200 && !WLD.near) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } });
    await key(p, 'KeyF', 4); log('on pad', await st(p), (await ui(p)).mis);
    // ---------- as the card says: Space, then 5
    await key(p, 'Space'); await run(p, "R.st==='fly'", 200); await key(p, 'Digit5');
    log('guide on', (await ui(p)).hint, await st(p)); await hints(p);
    let r = await run(p, 'altAbove()>9000', 4000, 2); log('9 km (x4)', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; R.cam.mode = 'chase'; camDefault(); R.cam.pitch = R.cam.tp = .15; });
    await hudShot(p, '18-ascent-guide-chase.png'); log('ascent ui', await ui(p));
    await p.evaluate(() => { C.view = 'in'; }); await hudShot(p, '19-ascent-cabin.png', {terrain: false});
    r = await run(p, "FLOG.orbit||R.st!=='fly'", 30000, 2); log('ORBIT (x4 where allowed, guide)', r, await st(p)); log('orbit hints', await hints(p));
    await H.tick(p, 10, {render: false}); log('orbit ui', await ui(p));
    // wall time if the player never touches warp: T at orbit is in st.T
    await p.evaluate(() => { setWarp(0); C.view = 'out'; camDefault(); R.cam.pitch = R.cam.tp = .5; });
    await hudShot(p, '20-in-orbit-chase.png');
    // ---------- map
    await key(p, 'KeyM', 3); log('map ui', await ui(p)); await H.shotPage(p, OUT + '/21-map-orbit.png', {frames: 2});
    // quick plan: transfer to the Moon (button), look at the node panel
    await p.evaluate(() => document.getElementById('qTr').click()); await H.tick(p, 3, {render: false});
    log('transfer ui', await ui(p)); log('hints', await hints(p));
    await H.shotPage(p, OUT + '/22-map-transfer-node.png', {frames: 2});
    await p.evaluate(() => { if (NODE) nodeKill(); }); await key(p, 'KeyM', 3);
    // ---------- Around the world: . key until one lap
    log('card', (await ui(p)).mis);
    r = await run(p, 'MIS.done.lap', 40000, 5); log('LAP (x100)', r, await st(p)); log('hints', await hints(p)); log('card', (await ui(p)).mis);
    // ---------- Come home: 3, Z until Pe < 10 km, Space x2, Space; wait
    await p.evaluate(() => setWarp(0)); await key(p, 'Digit3'); r = await run(p, 'true', 300); // 15 s to turn
    await key(p, 'KeyZ'); r = await run(p, "orbitEl(PLANET).pe<10000||R.fuel[R.bot]<=0", 4000); log('deorbit burn', r, await st(p));
    await key(p, 'KeyX'); await key(p, 'Space'); log('space1', (await ui(p)).hint); await key(p, 'Space'); await key(p, 'Space'); log('capsule+chute', await st(p), (await ui(p)).hint);
    await hints(p);
    // pause card in flight
    await p.waitForTimeout(450); await key(p, 'Escape', 1); log('pause in flight', await p.evaluate(() => document.getElementById('pFlow').innerText.replace(/\n+/g, ' | ')));
    await H.shotPage(p, OUT + '/23-pause-in-flight.png', {frames: 0}); await p.evaluate(() => setPause(false, false));
    r = await run(p, "R.p>0||R.st!=='fly'", 60000, 8); log('reach the air (max warp)', r, await st(p)); log('hints', await hints(p));
    r = await run(p, "HEAT.k>.5||R.st!=='fly'||R.chute===2", 20000, 2);
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '24-reentry.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='fly'||R.chute===2", 60000, 2); log('chute (x4)', r, await st(p));
    r = await run(p, "R.st!=='fly'", 60000, 2); log('LANDED (x4)', r, await st(p)); log('hints', await hints(p));
    await H.tick(p, 4, {render: false}); await p.waitForTimeout(500);
    await H.shotPage(p, OUT + '/25-report-after-orbit.png', {frames: 1});
    log('landed ui', await ui(p)); log('FLOG', await p.evaluate(() => JSON.stringify(FLOG)));
    // ---------- quick relaunch: Backspace in the seat
    await key(p, 'Backspace', 4); log('backspace in the seat', await st(p), await ui(p)); log('hints', await hints(p));
    await hudShot(p, '26-after-backspace.png');
    // menu: quit to menu, what does it show now
    await p.evaluate(() => toMenu()); await H.tick(p, 2, {render: false});
    log('menu after', await p.evaluate(() => document.querySelector('#menu .card').innerText.replace(/\n+/g, ' | ')));
    await H.shotPage(p, OUT + '/27-menu-returning.png', {frames: 1});
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
