// Moon transfer by buttons only + warp-bar single-frame test + hangar pop-in check.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
const click = async (p, id) => { await H.tick(p, 2); await p.evaluate(id => document.getElementById(id).click(), id); await H.tick(p, 2); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    await p.evaluate(() => { YE.TESTS.orbit(); document.getElementById('test').classList.add('hidden'); }); await H.tick(p, 4, {render: false});
    await key(p, 'KeyM', 2); await click(p, 'qTr'); log('transfer', (await ui(p)).hint, (await ui(p)).nodeP);
    await click(p, 'nAuto'); await key(p, 'KeyM', 2);
    let r = await run(p, "!NODE||R.st!=='fly'", 6000, 2); log('burn done', r, await st(p)); log('hints', await hints(p));
    await key(p, 'KeyM', 2); await H.tick(p, 3); log('map info', (await ui(p)).mapInfo); await H.shotPage(p, OUT + '/31-map-moon-encounter.png', {frames: 1});
    await click(p, 'qWS'); await key(p, 'KeyM', 2);
    r = await run(p, "domBody(R.pos)===MOON||R.st!=='fly'", 6000); log('in the Moon pull (Warp: Next pull)', r, await st(p)); log('hints', await hints(p));
    await key(p, 'KeyM', 2); await H.tick(p, 3); await click(p, 'qPe'); log('capture plan', (await ui(p)).hint, (await ui(p)).nodeP, (await ui(p)).mapInfo);
    await click(p, 'nAuto'); await key(p, 'KeyM', 2);
    r = await run(p, "!NODE||R.st!=='fly'", 8000, 2); log('capture done', r, await st(p), await p.evaluate(() => { const o = orbitEl(MOON); return {ap: o.ap, pe: o.pe}; })); log('hints', await hints(p));
    await key(p, 'KeyM', 2); await H.tick(p, 3); log('map info', (await ui(p)).mapInfo); await H.shotPage(p, OUT + '/32-map-moon-orbit.png', {frames: 1}); await key(p, 'KeyM', 2);
    await p.evaluate(() => { setWarp(0); C.view = 'out'; camDefault(); R.cam.pitch = R.cam.tp = .4; }); await hudShot(p, '33-moon-orbit-chase.png');
    log('moon orbit ui', await ui(p));

    // ---------- BUG C: one frame at x100,000 just before the air (click on the last warp step)
    await p.evaluate(() => { YE.TESTS.orbit(); document.getElementById('test').classList.add('hidden'); C.view = 'in'; }); await H.tick(p, 4, {render: false});
    await p.evaluate(() => { const gv = groundVel(PLANET, R.pos, G.t, new V3()); R.vel.multiplyScalar(.972); stage(); stage(); stage(); stage(); }); await H.tick(p, 30, {render: false});
    log('C deorbit state', await st(p), await p.evaluate(() => ({air: PRED.air ? PRED.air.t - G.t : null, imp: PRED.imp ? PRED.imp.t - G.t : null})));
    r = await run(p, "(PRED.air&&PRED.air.t-G.t<45)||R.p>0", 8000, 5); log('C 45 s before the air', r, await st(p), await p.evaluate(() => ({air: PRED.air ? PRED.air.t - G.t : null, cap: warpCap()})));
    await p.evaluate(() => { document.querySelector('#warpW i[data-i="8"]').click(); }); const w0 = await p.evaluate(() => G.warp);
    await p.evaluate(() => { const r0 = render; render = function () {}; try { __H.tick(1, 16.7); } finally { render = r0; } });
    log('C warp after click', w0, 'after 1 frame', await st(p)); log('hints', await hints(p));
    r = await run(p, "R.st!=='fly'", 3000, 2); log('C then', r, await st(p)); log('hints', await hints(p));

    // ---------- hangar pop-in after coming back from far away
    await p.evaluate(() => { onFoot(); resetRocket(); newFlight(); P.body = PLANET; spawnPlayer(); }); await H.tick(p, 1, {render: false});
    log('hangar inside visible 1 frame after respawn', await p.evaluate(() => WLD.gIn.visible)); await H.tick(p, 20, {render: false}); log('after 20 frames', await p.evaluate(() => WLD.gIn.visible));
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
