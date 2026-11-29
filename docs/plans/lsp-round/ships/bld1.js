// Builder poke: open the builder from the main menu (no world start), read stats for every preset, test paint/undo/wrappers, screenshots.
const path = require('path');
const H = require('../harness.js');
const ROOT = '/home/user/jjfanwars.github.io';
const OUT = path.join(__dirname, 'out');
(async () => {
  const g = await H.open({root: ROOT, viewport: {width: 1280, height: 720}});
  const p = g.page;
  try {
    // 1. part ratio table
    const parts = await p.evaluate(() => Object.values(PARTS).map(q => ({k: q.k, cat: q.cat, r: q.r, h: +(q.h || 0).toFixed(2), dry: q.dry, fuel: q.fuel || 0, thrust: q.thrust || 0, ispS: q.ispS || 0, ispV: q.ispV || 0, gim: q.gim, twr: q.thrust ? +(q.thrust / ((q.dry + (q.cat === 'srb' ? q.fuel : 0)) * 9.81)).toFixed(1) : 0, fuelPerM3: q.fuel && !q.ball ? Math.round(q.fuel / (Math.PI * q.r * q.r * q.h)) : 0})));
    console.log('PARTS', JSON.stringify(parts));
    // 2. preset stats
    const presets = await p.evaluate(() => Object.keys(SHIP_PRESETS).map(k => { const st = shipLayout(SHIP_PRESETS[k]), s = shipStats(st); return {k, stages: st.length, mass: Math.round(s.mass), h: +s.h.toFixed(1), dv: Math.round(s.tot), dvS: Math.round(s.totS), twr0: s.rows[0] ? +s.rows[0].twr.toFixed(2) : 0, rows: s.rows.map(r => [r.S.name, Math.round(r.dv), +r.twr.toFixed(2), Math.round(r.burn)]), warn: st.flatMap(S => S.warn)}; }));
    for (const x of presets) console.log('PRESET', JSON.stringify(x));
    // 3. shipApply wrapper: does paint get through?
    const wrap = await p.evaluate(() => { const before = JSON.stringify(SHIP.paint); shipApply(SHIP.parts, 'T', {base: '#c9302c', pat: 'check', text: 'ZZZ', cap: '#2f6fd6'}); const after = JSON.stringify(SHIP.paint); return {before, after, src: String(shipApply).slice(0, 120), capCol: '#' + RM.cap.color.getHexString()}; });
    console.log('SHIPAPPLY', JSON.stringify(wrap));
    // 4. open the builder from the menu
    await p.evaluate(() => { document.getElementById('menuBld').click(); });
    await H.tick(p, 3);
    console.log('BLD open', JSON.stringify(await p.evaluate(() => ({on: BLD.on, parts: BLD.parts, paint: BLD.paint, sel: BLD.sel, ss: BLD.ss, Gon: G.on, paused: G.paused, cat: document.querySelectorAll('#bldParts .bp').length, kids: BLD.g.children.length}))));
    await H.shotPage(p, path.join(OUT, 'bld-1-open.png'), {frames: 2});
    // 5. paint change + undo
    const paint = await p.evaluate(() => { const h0 = BLD.hist.length; document.querySelector('#bldPaint [data-pc="#c9302c"][data-pk="base"]').click(); document.querySelector('#bldPaint [data-pp="check"]').click(); const h1 = BLD.hist.length; bldUndo(); return {h0, h1, paintAfterUndo: BLD.paint, tankMats: Object.keys(TANKM).length}; });
    console.log('PAINT', JSON.stringify(paint));
    await H.shotPage(p, path.join(OUT, 'bld-2-paint.png'), {frames: 2});
    // 6. hold and nodes
    const hold = await p.evaluate(() => { bldHold({kind: 'part', d: {k: 'tM'}}); const n = BLD.nodes.map(n => [n.c, n.idx, +n.y.toFixed(2)]); bldApply({t: 'ins', c: 'm', idx: 0}); const len1 = BLD.parts.length; bldPlace(false); return {nodes: n, len1, parts: BLD.parts.map(d => d.k), hist: BLD.hist.length}; });
    console.log('HOLD', JSON.stringify(hold));
    // nose on capsule + side boosters + radial via quick paths
    const ed = await p.evaluate(() => { bldSelect(-1); bldAdd('cone'); const a = BLD.parts[0]; bldSelect(5); bldSide('hammer'); const sd = JSON.parse(JSON.stringify(BLD.parts[5].side)); bldSelect(5, -1); bldRadial('rcs'); bldRadial('bigfins'); const st = BLD.st; return {top: a, sd, p5: BLD.parts[5], stages: st.map(S => ({name: S.name, side: !!S.side, n: S.side && S.side.n, dry: Math.round(S.dry), fuel: S.fuel, thrust: S.thrust, y0: +S.y0.toFixed(2), y1: +S.y1.toFixed(2), r: +S.r.toFixed(2), fins: S.fins, legs: S.legs, rcs: S.rcs || 0, warn: S.warn})), sel: $('bldSel').textContent, acts: [...document.querySelectorAll('#bldAct button')].map(b => b.textContent)}; });
    console.log('EDIT', JSON.stringify(ed));
    await H.shotPage(p, path.join(OUT, 'bld-3-edited.png'), {frames: 2});
    // 7. warnings: engine blocked, no engine
    const warn = await p.evaluate(() => { bldSet([{k: 'tM'}, {k: 'swift'}, {k: 'tM'}, {k: 'mule'}], 'Blocked'); const w1 = [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()); bldSet([{k: 'tM', legs: 1}, {k: 'tM'}, {k: 'ant'}], 'Legs high'); const w2 = [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()); bldSet([{k: 'xL'}, {k: 'ant'}], 'Heavy'); const w3 = [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()); return {w1, w2, w3}; });
    console.log('WARN', JSON.stringify(warn));
    // 8. part-count cap and big rocket
    const cap = await p.evaluate(() => { bldSet([], 'Big'); for (let i = 0; i < 45; i++) bldAdd('tS'); return {n: BLD.parts.length, hint: (document.getElementById('hint') || {}).textContent}; });
    console.log('CAP', JSON.stringify(cap));
    console.log('errors', JSON.stringify(g.errors), 'warnings', g.warnings.length);
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
