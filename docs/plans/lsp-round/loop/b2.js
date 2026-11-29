// B2: the player lights the upper stage at burnout and lets it burn straight up. B3: Safe return with the . key.
const {H, ROOT, log, install, run, st, hints, ui} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 800, height: 450}, clearStorage: true, storage: {'ye-mis': {done: {hop: true, space: true}, cur: 'home', mini: false}}});
  const p = g.page;
  try {
    await H.start(p, {sky: false}); await install(p);
    const go = async () => { await p.evaluate(() => { onFoot(); resetRocket(); newFlight(); board(); toPilot(); }); await H.tick(p, 2, {render: false}); await key(p, 'Space'); await run(p, "R.st==='fly'", 200); };
    // ---- B3: warp-savvy Safe return
    await go(); let r = await run(p, "R.fuel[0]<=0", 8000, 2), w = r.wallS; await key(p, 'Space'); await key(p, 'Space'); await key(p, 'Space'); await key(p, 'Space');
    r = await run(p, "R.st!=='fly'", 20000, 5); w += r.wallS; log('B3 safe return with . (x4 in the air, x100 above)', {wallS: w}, await st(p)); log('hints', await hints(p));
    await p.evaluate(() => { R.deadT = 0; }); await H.tick(p, 3, {render: false});
    // ---- B2: upper stage burns straight up
    await go(); r = await run(p, "R.fuel[0]<=0", 8000, 2); await key(p, 'Space'); log('B2 upper stage lit', await st(p));
    r = await run(p, "R.fuel[1]<=0||R.st!=='fly'", 20000, 2); log('B2 upper stage empty', r, await st(p)); log('hints', await hints(p)); log('card', (await ui(p)).mis, (await ui(p)).fl);
    await key(p, 'Space'); await key(p, 'Space'); log('B2 capsule + chute', await st(p));
    r = await run(p, "R.st!=='fly'||vertSpeed()<0", 40000, 6); log('B2 apoapsis', r, await st(p));
    r = await run(p, "R.st!=='fly'", 40000, 6); log('B2 end', r, await st(p)); log('hints', await hints(p));
    log('B2 FLOG', await p.evaluate(() => ({topAlt: FLOG.topAlt, topG: FLOG.topG, topV: FLOG.topV, why: REP.why, mis: FLOG.misNow})));
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
