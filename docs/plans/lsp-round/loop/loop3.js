// Loop playtest part 3: Safe return by following the card, then what the game offers after landing.
const {H, ROOT, OUT, ui, log, install, run, st, hints, hudShot, sitPilot} = require('./lib.js');
const key = async (p, c, n = 2) => { await H.key(p, c); await H.tick(p, n, {render: false}); };
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}, clearStorage: true, storage: {'ye-mis': {done: {hop: true, space: true}, cur: 'home', mini: false}}});
  const p = g.page;
  try {
    await H.start(p); await install(p);
    log('menu line for a returning player', await p.evaluate(() => document.getElementById('misSum').textContent));
    // ---------- hangar stand: walk forward from the spawn point until a prompt shows, F
    const walk = await p.evaluate(() => { const r0 = render; render = function () {}; keys.KeyW = true; let n = 0; try { while (n < 1200 && !WLD.near) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } const s = bodyToSite(P.pos, new V3()); return {frames: n, s: n * .05, x: s.x, z: s.z, act: document.getElementById('act').innerText}; });
    log('walk into the hangar (walking speed)', walk);
    await hudShot(p, '11-hangar-stand-prompt.png');
    await key(p, 'KeyF', 4); log('after F at stand', await st(p), await ui(p)); log('hints', await hints(p));
    await hudShot(p, '07b-pilot-seat-from-hangar.png');
    // ---------- B1: Space; at burnout Space; then Space x2 (drop the full upper stage); Space (chute)
    await key(p, 'Space'); let r = await run(p, "R.st==='fly'", 200);
    r = await run(p, "R.fuel[0]<=0||R.st!=='fly'", 8000); log('B1 burnout', r, await st(p));
    await key(p, 'Space'); log('B1 staged', await st(p), (await ui(p)).hint, (await ui(p)).fl);
    await key(p, 'Space'); log('B1 space (full upper stage)', (await ui(p)).hint);
    await key(p, 'Space'); log('B1 space x2', await st(p));
    await key(p, 'Space'); log('B1 chute', await st(p), (await ui(p)).hint, (await ui(p)).mis);
    log('B1 hints', await hints(p));
    r = await run(p, "R.st!=='fly'||vertSpeed()<0", 40000); log('B1 apoapsis (x1)', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '08b-capsule-apoapsis-chase.png'); await p.evaluate(() => { C.view = 'in'; });
    log('B1 warp cap at apoapsis', await p.evaluate(() => JSON.stringify(warpCap())));
    r = await run(p, "R.st!=='fly'||R.chute===2", 60000); log('B1 chute opens (x1)', r, await st(p));
    await p.evaluate(() => { C.view = 'out'; camDefault(); }); await hudShot(p, '12-chute-descent.png'); await p.evaluate(() => { C.view = 'in'; });
    r = await run(p, "R.st!=='fly'", 60000); log('B1 landed (x1)', r, await st(p)); log('B1 hints', await hints(p));
    await H.tick(p, 8, {render: false});
    log('B1 ui landed', await ui(p)); log('B1 FLOG', await p.evaluate(() => JSON.stringify(FLOG)));
    await hudShot(p, '13-landed-report.png');
    log('B1 report html', await p.evaluate(() => document.getElementById('rep').innerHTML.slice(0, 1600)));
    log('B1 where', await p.evaluate(() => { const d = R.lp.clone().normalize(); return {dPad: Math.round(R.lp.distanceTo(site.p)), h: heightAt(PLANET, d.x, d.y, d.z), saved: !!flightSaved()}; }));
    // ---------- what next? F get up, walk to the hatch, F
    await key(p, 'KeyF', 3); log('got up', (await ui(p)).act, (await ui(p)).hud);
    const hatch = await p.evaluate(() => { const r0 = render; render = function () {}; let n = 0; C.yaw = Math.PI; keys.KeyW = true; try { while (n < 100 && !(cabinNear() && cabinNear().k === 'hatch')) { __H.tick(1, 50); n++; } } finally { render = r0; keys.KeyW = false; } return {n, near: cabinNear()}; });
    log('hatch', hatch);
    await key(p, 'KeyF', 6);
    log('outside', await ui(p), await p.evaluate(() => { const s = bodyToSite(P.pos, new V3()); return {on: R.on, x: Math.round(s.x), z: Math.round(s.z), dPad: Math.round(R.lp.distanceTo(site.p)), saved: !!flightSaved()}; }));
    log('hints', await hints(p));
    await p.evaluate(() => { P.pitch = .25; }); await hudShot(p, '14-outside-after-landing.png');
    await key(p, 'Backspace'); log('backspace on foot', (await st(p)).st, (await ui(p)).hint);
    await key(p, 'KeyB', 3); log('B on foot far away -> builder open?', await p.evaluate(() => !document.getElementById('bld').classList.contains('hidden')));
    await H.shotPage(p, OUT + '/17-builder.png', {frames: 2});
    log('builder text', await p.evaluate(() => ({top: document.querySelector('#bld .btop').innerText.replace(/\s+/g, ' '), cats: [...document.querySelectorAll('#bldParts .bt, #bldParts h3, #bldParts .cat')].map(e => e.innerText).slice(0, 20), nparts: document.querySelectorAll('#bldParts button').length, stack: document.getElementById('bldStack').innerText.replace(/\s+/g, ' ').slice(0, 400), num: document.getElementById('bldNum').innerText.replace(/\s+/g, ' ').slice(0, 900)})));
    await p.evaluate(() => YE.bldClose()); await H.tick(p, 2, {render: false});
    // ---------- Esc: pause card
    await p.waitForTimeout(450); await key(p, 'Escape', 1);
    log('pause flow', await p.evaluate(() => document.getElementById('pFlow').innerText.replace(/\n+/g, ' | ')));
    await H.shotPage(p, OUT + '/15-pause-after-landing.png', {frames: 0});
    await p.evaluate(() => { const b = [...document.querySelectorAll('#pFlow button')].find(b => /Recover/.test(b.innerText)); if (b) b.click(); else throw new Error('no recover button'); });
    await H.tick(p, 4, {render: false});
    log('recovered', await st(p), await ui(p)); log('hints', await hints(p));
    await hudShot(p, '16-after-recover.png');
    console.log('errors', g.errors);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
