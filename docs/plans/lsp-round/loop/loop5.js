// Loop playtest part 5: orbit (guide) -> lap -> come home -> report -> quick relaunch; then bug repros.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {'ye-mis': {done: {hop: true, space: true, home: true, splash: true}, cur: 'orbit', mini: false}}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    await p.evaluate(() => { const r0 = render; render = function () {}; keys.KeyW = true; let n = 0; try { while (n < 1200 && !WLD.near) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } });
    await key(p, 'KeyF', 4);
    await key(p, 'Space'); await run(p, "R.st==='fly'", 200); await key(p, 'Digit5');
    // no warp at all: how long does the guide take in real time?
    let r = await run(p, "(FLOG.orbit&&!NODE)||R.st!=='fly'", 20000); log('ORBIT at x1 + the guide\'s own warp to the burn', r, await st(p)); log('hints', await hints(p));
    log('card', (await ui(p)).mis);
    // ---------- Around the world
    r = await run(p, 'MIS.done.lap||R.st!==\'fly\'', 3000, 5); log('LAP (. to x100)', r, await st(p)); log('hints', await hints(p)); log('card', (await ui(p)).mis);
    // ---------- Come home: 3, wait to turn, Z until Pe < 10 km, X, Space x2, Space
    await p.evaluate(() => setWarp(0)); await key(p, 'Digit3'); r = await run(p, 'false', 300);
    await key(p, 'KeyZ'); r = await run(p, "orbitEl(PLANET).pe<10000||R.fuel[R.bot]<=0", 4000); log('deorbit burn', r, await st(p));
    await key(p, 'KeyX'); await key(p, 'Space'); log('space1', (await ui(p)).hint); await key(p, 'Space'); await key(p, 'Space'); log('capsule+chute', await st(p), (await ui(p)).hint, (await ui(p)).mis);
    await hints(p);
    await p.waitForTimeout(450); await key(p, 'Escape', 1); log('pause in flight', await p.evaluate(() => document.getElementById('pFlow').innerText.replace(/\n+/g, ' | ')));
    await H.shotPage(p, OUT + '/23-pause-in-flight.png', {frames: 0}); await p.evaluate(() => setPause(false, false));
    r = await run(p, "R.p>0||R.st!=='fly'", 8000, 8); log('reach the air (max warp allowed)', r, await st(p)); log('hints', await hints(p));
    r = await run(p, "HEAT.k>.5||R.st!=='fly'||R.chute===2", 8000, 2); log('heat', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '24-reentry.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='fly'||R.chute===2", 20000, 2); log('chute (x4)', r, await st(p));
    r = await run(p, "R.st!=='fly'", 20000, 2); log('LANDED (x4)', r, await st(p)); log('hints', await hints(p));
    await H.tick(p, 4, {render: false}); await p.waitForTimeout(600);
    await H.shotPage(p, OUT + '/25-report-after-orbit.png', {frames: 1});
    log('landed ui', await ui(p)); log('FLOG', await p.evaluate(() => JSON.stringify(FLOG)));
    // ---------- quick relaunch: Backspace in the seat
    await key(p, 'Backspace', 6); log('backspace in the seat', await st(p), await ui(p)); log('hints', await hints(p));
    await hudShot(p, '26-after-backspace.png');
    log('save after backspace', await p.evaluate(() => { const d = flightSaved(); return d ? {where: d.where, st: d.st} : null; }));

    // ---------- BUG 1: mash Space on the pad (3 presses 0.3 s apart)
    await key(p, 'Space', 6); await key(p, 'Space', 6); await key(p, 'Space', 6); await key(p, 'Space', 6);
    r = await run(p, 'false', 200); log('BUG1 mash Space x4 @0.3 s', await st(p), (await ui(p)).hint, (await ui(p)).fl); log('hints', await hints(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '28-bug-mash-space.png');
    r = await run(p, "R.st==='dead'||R.st==='landed'", 2400); log('BUG1 after up to 2 min', r, await st(p)); log('hints', await hints(p));
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
