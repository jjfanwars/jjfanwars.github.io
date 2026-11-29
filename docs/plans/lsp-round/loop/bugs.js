// Bug repros + Moon transfer flow.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    // ---------- BUG A: a rocket that cannot lift (TWR < 1), then Space again
    await p.evaluate(() => { bldOpen(); });
    await H.tick(p, 2, {render: false});
    await p.evaluate(() => { shipApply([{k: 'tM'}, {k: 'swift'}, {k: 'dec'}, {k: 'tXL'}, {k: 'swift'}], 'Too Heavy'); BLD.parts = cloneParts(SHIP.parts); if (typeof bldPanels === 'function') bldPanels(); });
    await H.tick(p, 2, {render: false});
    log('A builder numbers', await p.evaluate(() => ({num: document.getElementById('bldNum').innerText.replace(/\s+/g, ' ').slice(0, 600), stats: (() => { try { const s = shipStats(BLD.parts); return {twr: s.twr, dv: s.dv, warn: s.warn}; } catch (e) { return String(e); } })()})));
    await H.shotPage(p, OUT + '/29-builder-too-heavy.png', {frames: 2});
    await p.evaluate(() => document.getElementById('bldGo').click()); await H.tick(p, 4, {render: false});
    log('A launched from builder', await st(p), await ui(p)); log('hints', await hints(p));
    await key(p, 'Space'); let r = await run(p, 'false', 100); log('A 5 s after Space', await st(p), (await ui(p)).fl, (await ui(p)).hint); log('hints', await hints(p));
    await key(p, 'Space', 6); await key(p, 'Space', 6); r = await run(p, 'false', 60);
    log('A after Space x2 on the pad', await st(p), await p.evaluate(() => ({alt: altAbove(), radar: radarAlt(), botY: botY(), comY: R.comY, F: R.F}))); log('hints', await hints(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); R.cam.pitch = R.cam.tp = .05; }); await hudShot(p, '30-bug-hover-on-pad.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='pad'", 1200); log('A 60 s later', r, await st(p)); log('hints', await hints(p));

    // ---------- BUG B: replace / delete a node during an auto-burn (test-menu orbit)
    await p.evaluate(() => { shipApply(cloneParts(SHIP_PRESETS['Lucas I']), 'Lucas I'); YE.TESTS.orbit(); document.getElementById('test').classList.add('hidden'); });
    await H.tick(p, 4, {render: false});
    await p.evaluate(() => { YE.nodeAdd(G.t + 40, new V3(300, 0, 0)); }); await key(p, 'KeyM', 3);
    await p.evaluate(() => document.getElementById('nAuto').click()); await H.tick(p, 2, {render: false});
    r = await run(p, 'NODE&&NODE.burning&&R.F>0', 3000); log('B burning', r, await st(p), await p.evaluate(() => ({auto: NODE && NODE.auto, rem: NODE ? navRem().length() : null})));
    await p.evaluate(() => document.getElementById('nDel').click()); r = await run(p, 'false', 200);
    log('B 10 s after Delete during the burn', await st(p), await p.evaluate(() => ({F: R.F, nodes: NODES.length, sas: R.sas}))); log('hints', await hints(p));
    await key(p, 'KeyX');
    // ---------- Moon transfer flow from orbit: Transfer, Auto-burn, warp
    await p.evaluate(() => { YE.TESTS.orbit(); document.getElementById('test').classList.add('hidden'); MAPV.on || mapToggle(true); }); await H.tick(p, 4, {render: false});
    await p.evaluate(() => document.getElementById('qTr').click()); await H.tick(p, 3, {render: false});
    log('M transfer', (await ui(p)).hint, (await ui(p)).nodeP);
    await p.evaluate(() => document.getElementById('nAuto').click()); await H.tick(p, 2, {render: false});
    r = await run(p, "!NODE||R.st!=='fly'", 6000, 2); log('M burn done', r, await st(p)); log('hints', await hints(p));
    log('M map info', (await ui(p)).mapInfo);
    await H.shotPage(p, OUT + '/31-map-moon-encounter.png', {frames: 2});
    await p.evaluate(() => document.getElementById('qWS').click()); await H.tick(p, 2, {render: false});
    r = await run(p, "domBody(R.pos)===MOON||R.st!=='fly'", 6000); log('M in the Moon pull (Warp: Next pull)', r, await st(p)); log('hints', await hints(p));
    await p.evaluate(() => document.getElementById('qPe').click()); await H.tick(p, 3, {render: false}); log('M capture plan', (await ui(p)).hint, (await ui(p)).nodeP);
    await p.evaluate(() => document.getElementById('nAuto').click()); r = await run(p, "!NODE||R.st!=='fly'", 6000, 2); log('M capture done', r, await st(p)); log('hints', await hints(p));
    log('M map info', (await ui(p)).mapInfo); await H.shotPage(p, OUT + '/32-map-moon-orbit.png', {frames: 2});
    await key(p, 'KeyM', 3); await p.evaluate(() => { setWarp(0); C.view = 'out'; camDefault(); R.cam.pitch = R.cam.tp = .4; }); await hudShot(p, '33-moon-orbit-chase.png');
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
