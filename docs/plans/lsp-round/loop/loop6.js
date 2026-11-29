// Loop playtest part 6: Come home for real (guard-aware warp), report, quick relaunch, bug repros.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {'ye-mis': {done: {hop: true, space: true, home: true, splash: true, orbit: true, lap: true}, cur: 'down', mini: false}}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    await p.evaluate(() => { const r0 = render; render = function () {}; keys.KeyW = true; let n = 0; try { while (n < 1200 && !WLD.near) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } });
    await key(p, 'KeyF', 4);
    await key(p, 'Space'); await run(p, "R.st==='fly'", 200); await key(p, 'Digit5');
    let r = await run(p, "(FLOG.orbit&&!NODE)||R.st!=='fly'", 20000, 2); log('ORBIT (x4 + guide)', r, await st(p)); await hints(p);
    // ---------- Come home
    await p.evaluate(() => setWarp(0)); await key(p, 'Digit3'); r = await run(p, 'false', 300);
    await key(p, 'KeyZ'); r = await run(p, "orbitEl(PLANET).pe<10000||R.fuel[R.bot]<=0", 4000); log('deorbit burn', r, await st(p));
    await key(p, 'KeyX'); await key(p, 'Space'); await key(p, 'Space'); await key(p, 'Space'); log('capsule+chute', await st(p), (await ui(p)).mis);
    r = await run(p, "R.p>0||R.st!=='fly'", 8000, 5); log('reach the air (. to x100, guard on)', r, await st(p)); log('hints', await hints(p));
    r = await run(p, "HEAT.k>.5||R.st!=='fly'||R.chute===2", 8000, 2); log('heat', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '24-reentry.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='fly'||R.chute===2", 20000, 2); log('chute (x4)', r, await st(p));
    r = await run(p, "R.st!=='fly'", 20000, 2); log('LANDED (x4)', r, await st(p)); log('hints', await hints(p));
    await H.tick(p, 4, {render: false}); await p.waitForTimeout(700);
    await H.shotPage(p, OUT + '/25-report-after-orbit.png', {frames: 1});
    log('landed ui', await ui(p)); log('FLOG', await p.evaluate(() => JSON.stringify(FLOG)));
    // ---------- quick relaunch: Backspace in the seat
    await key(p, 'Backspace', 6); log('backspace in the seat', await st(p), await ui(p)); log('hints', await hints(p));
    await hudShot(p, '26-after-backspace.png');
    // ---------- BUG 1: mash Space on the pad (4 presses 0.3 s apart)
    for (let i = 0; i < 4; i++) { await key(p, 'Space', 6); log(' mash', i, (await st(p)).st, (await st(p)).bot, (await ui(p)).hint); }
    r = await run(p, 'false', 100); log('BUG1 5 s later', await st(p), (await ui(p)).fl); log('hints', await hints(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); R.cam.pitch = R.cam.tp = .1; }); await hudShot(p, '28-bug-mash-space.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st==='dead'||R.st==='landed'", 1200); log('BUG1 up to 60 s later', r, await st(p)); log('hints', await hints(p));
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
