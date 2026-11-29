// Builder poke 2: editing paths, warnings, part cap, then the real flow: paint -> Launch -> does the flying rocket get the paint?
const path = require('path');
const H = require('../harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = path.join(__dirname, 'out');
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}});
  const p = g.page;
  try {
    await p.evaluate(() => { document.getElementById('menuBld').click(); });
    await H.tick(p, 2);
    const ed = await p.evaluate(() => { bldSelect(-1); bldAdd('cone'); const a = JSON.parse(JSON.stringify(BLD.parts[0])); const names = BLD.parts.map(d => d.k); bldSelect(5); bldSide('hammer'); const sd = JSON.parse(JSON.stringify(BLD.parts[5].side)); bldSelect(5, -1); bldRadial('rcs'); bldRadial('bigfins'); const st = BLD.st; return {top: a, names, sd, p5: BLD.parts[5], stages: st.map(S => ({name: S.name, side: !!S.side, n: S.side && S.side.n, dry: Math.round(S.dry), fuel: S.fuel, thrust: S.thrust, y0: +S.y0.toFixed(2), y1: +S.y1.toFixed(2), r: +S.r.toFixed(2), fins: S.fins, legs: S.legs, rcs: S.rcs || 0, warn: S.warn})), sel: $('bldSel').textContent, acts: [...document.querySelectorAll('#bldAct button')].map(b => b.textContent)}; });
    console.log('EDIT', JSON.stringify(ed));
    await H.shotPage(p, path.join(OUT, 'bld-3-edited.png'), {frames: 2});
    const warn = await p.evaluate(() => { const W = () => [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()); bldSet([{k: 'tM'}, {k: 'swift'}, {k: 'tM'}, {k: 'mule'}], 'Blocked'); const w1 = W(); bldSet([{k: 'tM', legs: 1}, {k: 'tM'}, {k: 'ant'}], 'Legs high'); const w2 = W(); bldSet([{k: 'xL'}, {k: 'ant'}], 'Heavy'); const w3 = W(); bldSet([{k: 'tM'}, {k: 'dec'}, {k: 'dec'}, {k: 'tM'}, {k: 'mule'}], '2dec'); const w4 = W(), st4 = BLD.st.map(S => [S.name, S.parts.length, +S.y0.toFixed(2), +S.y1.toFixed(2), S.fuel, S.thrust]); bldSet([{k: 'dock'}, {k: 'tM'}, {k: 'hopper'}], 'dock'); const w5 = W(); return {w1, w2, w3, w4, st4, w5}; });
    console.log('WARN', JSON.stringify(warn));
    const cap = await p.evaluate(() => { bldSet([], 'Big'); for (let i = 0; i < 45; i++) bldAdd('tS'); const n = BLD.parts.length; bldSelect(0); bldSide('liquid'); bldSelect(1); bldSide('liquid'); const total = BLD.parts.reduce((a, d) => a + 1 + (d.side ? d.side.parts.length * d.side.n : 0), 0); return {n, total, meshes: (() => { let c = 0; BLD.g.traverse(o => { if (o.isMesh) c++; }); return c; })()}; });
    console.log('CAP', JSON.stringify(cap));
    // real flow: Lucas I, red chequers, Launch from the menu builder
    await p.evaluate(() => { bldSet(SHIP_PRESETS['Lucas I'], 'Red One'); BLD.paint.base = '#c9302c'; BLD.paint.pat = 'check'; BLD.paint.cap = '#2f6fd6'; BLD.paint.text = 'RED'; bldPaintUI(); bldRebuild(); });
    await H.shotPage(p, path.join(OUT, 'bld-4-red.png'), {frames: 2});
    const t0 = Date.now();
    await p.evaluate(() => { if (typeof TAA !== 'undefined') TAA.gap = 1e9; SET.pick = 1; bldLaunch(); });
    await H.tick(p, 8, {render: false}); await H.buildTerrain(p, 8000);
    const fl = await p.evaluate(() => ({Gon: G.on, st: R.st, Ron: R.on, seat: C.seat, shipName: SHIP.name, shipPaint: SHIP.paint, saved: JSON.parse(localStorage.getItem('ye-ship') || 'null'), capCol: '#' + RM.cap.color.getHexString()}));
    console.log('LAUNCHED in', Date.now() - t0, 'ms', JSON.stringify(fl));
    await p.evaluate(() => { C.view = 'out'; R.cam.pitch = R.cam.tp = .1; });
    await H.tick(p, 2, {render: false}); await H.tick(p, 1); await H.settle(p);
    console.log('shot', JSON.stringify(await H.shot(p, path.join(OUT, 'pad-after-red-launch.png'))));
    console.log('errors', JSON.stringify(g.errors), 'warnings', g.warnings.length);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
