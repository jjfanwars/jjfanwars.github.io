// Builder poke 3: preset warnings in the builder, legs + long engines, rebuild cost, texture cache growth, real mouse hold-and-snap, scrolled catalogue shot.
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
    const pw = await p.evaluate(() => { const W = () => [...document.querySelectorAll('#bldNum .bwarn div')].map(d => d.textContent.trim()); const o = {}; for (const k in SHIP_PRESETS) { bldSet(SHIP_PRESETS[k], k); const w = W(); if (w.length) o[k] = w; }
      bldSet([{k: 'tL', fins: 1, legs: 1}, {k: 'mule'}], 'Hopper+legs'); o['Hopper+legs'] = W(); const S = BLD.st[0]; o.legGeom = {y0: S.y0, legFoot: S.legFoot, hinge: S.parts[0].hinge};
      bldSet([{k: 'tM', legs: 1}, {k: 'hopper'}], 'ok legs'); o['hopper legs'] = W(); return o; });
    console.log('PRESET WARN', JSON.stringify(pw));
    const perf = await p.evaluate(() => { bldSet(SHIP_PRESETS['Mega Lifter'], 'Mega Lifter'); const t0 = performance.now(); for (let i = 0; i < 10; i++) bldRebuild(); const t1 = performance.now(); let meshes = 0, tris = 0; BLD.g.traverse(o => { if (o.isMesh) { meshes++; const gg = o.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; } });
      const tm0 = Object.keys(TANKM).length; for (const s of ['A', 'AB', 'ABC', 'ABCD', 'ABCDE']) { BLD.paint.text = s; bldRebuild(); } const tm1 = Object.keys(TANKM).length; let px = 0; for (const k in TANKM) { const im = TANKM[k].map.image; px += im.width * im.height; }
      return {rebuildMs: +((t1 - t0) / 10).toFixed(1), meshes, tris: Math.round(tris), tm0, tm1, texMB: +(px * 4 / 1e6).toFixed(1), geoms: BLD.rnd.info.memory.geometries, textures: BLD.rnd.info.memory.textures}; });
    console.log('PERF', JSON.stringify(perf));
    await H.tick(p, 2);
    console.log('PERF after render', JSON.stringify(await p.evaluate(() => ({geoms: BLD.rnd.info.memory.geometries, textures: BLD.rnd.info.memory.textures, calls: BLD.rnd.info.render.calls, tris: BLD.rnd.info.render.triangles}))));
    // real mouse: press Tank M in the catalogue, release, move over the canvas, click the node under the capsule
    await p.evaluate(() => { bldSet(SHIP_PRESETS['Hopper'], 'Hopper'); BLD.dist = BLD.tdist; BLD.cy = BLD.tcy; });
    await H.tick(p, 3);
    const btn = await p.evaluate(() => { const b = document.querySelector('#bldParts [data-add="tM"]').getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2}; });
    await p.mouse.move(btn.x, btn.y); await p.mouse.down(); await p.mouse.up();
    await H.tick(p, 2);
    const held = await p.evaluate(() => ({held: BLD.held && BLD.held.kind, nodes: BLD.nodes.length, press: BLD.press, sel: $('bldSel').textContent}));
    console.log('HELD', JSON.stringify(held));
    const node = await p.evaluate(() => { const n = BLD.nodes[0], v = new THREE.Vector3(n.x, n.y - BLD.anchor, n.z).project(BLD.cam), b = $('bldC').getBoundingClientRect(); return {x: b.left + (v.x * .5 + .5) * b.width, y: b.top + (-v.y * .5 + .5) * b.height}; });
    await p.mouse.move(node.x + 40, node.y + 5, {steps: 4}); await H.tick(p, 2);
    await p.mouse.move(node.x, node.y, {steps: 3}); await H.tick(p, 2);
    const hov = await p.evaluate(() => ({cand: BLD.cand, parts: BLD.parts.map(d => d.k)}));
    await H.shotPage(p, path.join(OUT, 'bld-5-holding.png'), {frames: 1});
    await p.mouse.down(); await p.mouse.up(); await H.tick(p, 2);
    console.log('PLACE', JSON.stringify(hov), JSON.stringify(await p.evaluate(() => ({held: !!BLD.held, parts: BLD.parts.map(d => d.k), sel: BLD.sel}))));
    // drag a placed part off into the catalogue (remove)
    const mid = await p.evaluate(() => { const it = BLD.st.flatMap(S => S.parts).find(q => q.i === 0), v = new THREE.Vector3(0, (it.y0 + it.y1) / 2 - BLD.y0, 0).project(BLD.cam), b = $('bldC').getBoundingClientRect(); return {x: b.left + (v.x * .5 + .5) * b.width, y: b.top + (-v.y * .5 + .5) * b.height}; });
    await p.mouse.move(mid.x, mid.y); await p.mouse.down(); await p.mouse.move(mid.x - 30, mid.y + 10, {steps: 4}); await H.tick(p, 1);
    const grabbed = await p.evaluate(() => ({held: BLD.held && BLD.held.kind, origin: !!BLD.origin}));
    await p.mouse.move(120, 300, {steps: 6}); await H.tick(p, 1); await p.mouse.up(); await H.tick(p, 2);
    console.log('GRAB+BIN', JSON.stringify(grabbed), JSON.stringify(await p.evaluate(() => ({held: !!BLD.held, parts: BLD.parts.map(d => d.k)}))));
    // side-of-tank click with a tank held = side boosters (the confusing one)
    await p.mouse.move(btn.x, btn.y); await p.mouse.down(); await p.mouse.up(); await H.tick(p, 1);
    const tank = await p.evaluate(() => { const it = BLD.st.flatMap(S => S.parts).find(q => q.p && q.p.cat === 'tank'), v = new THREE.Vector3(it.r * .6, (it.y0 + it.y1) / 2 - BLD.y0, 0).project(BLD.cam), b = $('bldC').getBoundingClientRect(); return {x: b.left + (v.x * .5 + .5) * b.width, y: b.top + (-v.y * .5 + .5) * b.height}; });
    await p.mouse.move(tank.x, tank.y, {steps: 4}); await H.tick(p, 2);
    console.log('SIDE HOVER', JSON.stringify(await p.evaluate(() => ({cand: BLD.cand, side: BLD.parts.map(d => d.side ? d.side.parts.map(q => q.k).join('+') + ' x' + d.side.n : '-')}))));
    await H.shotPage(p, path.join(OUT, 'bld-6-side-hover.png'), {frames: 1});
    await p.keyboard.press('Escape'); await H.tick(p, 1);
    // scrolled catalogue
    await p.evaluate(() => { const el = $('bldParts'); el.scrollTop = el.scrollHeight; });
    console.log('CAT', JSON.stringify(await p.evaluate(() => ({scrollH: $('bldParts').scrollHeight, clientH: $('bldParts').clientHeight, sideScrollH: $('bldSide').scrollHeight}))));
    await H.shotPage(p, path.join(OUT, 'bld-7-catalogue-bottom.png'), {frames: 1});
    await p.setViewportSize({width: 1024, height: 600}); await H.tick(p, 2);
    await p.evaluate(() => { $('bldParts').scrollTop = 0; });
    await H.shotPage(p, path.join(OUT, 'bld-8-1024.png'), {frames: 1});
    console.log('errors', JSON.stringify(g.errors));
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
