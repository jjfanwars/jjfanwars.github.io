// node p5-tris.js <gfx> : who owns the draw calls and triangles (main pass and shadow pass), by hiding one category at a time. Counts only (valid in software GL).
const fs = require('fs'), path = require('path');
const {H, ROOT, install, passTable} = require('./lib.js');
const gfx = process.argv[2] || 'med', want = (process.argv[3] || 'site,hangar,fly2km,orbit').split(',');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function census() { // static look at the scene graph: what exists, what is visible, what casts shadows
  const terrMats = [terrMat, ...SATS.map(b => b.mat)]; const out = {};
  const add = (k, o, vis) => { const e = out[k] || (out[k] = {meshes: 0, visible: 0, tris: 0, visTris: 0, casters: 0}); const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); e.meshes++; e.tris += n; if (vis) { e.visible++; e.visTris += n; if (o.castShadow) e.casters++; } };
  const walk = (o, vis, cat) => { vis = vis && o.visible; let c = cat;
    if (o === site.g) c = 'site base'; if (o === WLD.gIn) c = 'hangar inside'; if (o === WLD.gOut) c = 'grounds'; if (o === WLD.gTown) c = 'town'; if (o === WLD.gFl) c = 'flora'; if (o === R.g) c = 'rocket'; if (typeof MI !== 'undefined' && o === MI.mesh) c = 'far moon';
    if (o.isMesh || o.isPoints || o.isLine) { let k = c; if (terrMats.includes(o.material)) k = 'terrain ' + (BODIES.find(b => (b.mat || terrMat) === o.material) || PLANET).name + (o.material === terrMat ? '' : ''); else if (o.material === waterMat) k = 'water'; else if (PLANET.cloudMeshes && PLANET.cloudMeshes.includes(o)) k = 'shell clouds'; else if (o.isInstancedMesh) k = c + ' (instanced)';
      if (o.geometry && o.geometry.attributes.position) add(k, o, vis); }
    for (const ch of o.children) walk(ch, vis, c); };
  walk(scene, true, 'other');
  for (const k in out) { out[k].tris = Math.round(out[k].tris); out[k].visTris = Math.round(out[k].visTris); }
  // terrain chunk levels in use
  const lv = {}; const tw = n => { if (n.mesh && n.mesh.visible) lv[n.l] = (lv[n.l] || 0) + 1; if (n.kids) for (const k of n.kids) tw(k); }; for (const r of PLANET.roots) tw(r);
  let chunks = 0, built = 0; const cnt = n => { if (n.mesh) { built++; if (n.mesh.visible) chunks++; } if (n.kids) for (const k of n.kids) cnt(k); }; for (const b of BODIES) for (const r of b.roots) cnt(r);
  return {cats: out, homeLevels: lv, chunksVisible: chunks, chunksBuilt: built, materials: (() => { const s = new Set(); scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) s.add(m.uuid); }); return s.size; })(), programs: RND.info.programs.length, objects: (() => { let n = 0; scene.traverse(() => n++); return n; })()};
}
const CATS = [
  ['terrain Home', () => { const l = []; PLANET.group.traverse(o => { if (o.isMesh && o.material === terrMat && o.visible) l.push(o); }); return l; }, true],
  ['water', () => { const l = []; PLANET.group.traverse(o => { if (o.isMesh && o.material === waterMat && o.visible) l.push(o); }); return l; }],
  ['site base (buildings, pads)', () => site.g.children.filter(o => o.visible && ![WLD.gIn, WLD.gOut, WLD.gTown, WLD.gFl].includes(o))],
  ['hangar inside', () => [WLD.gIn].filter(o => o.visible)], ['grounds', () => [WLD.gOut].filter(o => o.visible)], ['town', () => [WLD.gTown].filter(o => o.visible)], ['flora', () => [WLD.gFl].filter(o => o.visible)],
  ['rocket', () => [R.g].filter(o => o.visible)], ['shell clouds', () => (PLANET.cloudMeshes || []).filter(o => o.visible)], ['other worlds', () => SATS.map(b => b.group).filter(o => o.visible)],
];
(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const res = {gfx, scenes: {}};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const pick = t => { const o = {main: {calls: 0, tris: 0}, shadow: {calls: 0, tris: 0}}; for (const q of t.passes) if (o[q.label]) { o[q.label].calls += q.calls; o[q.label].tris += q.tris; } return o; };
  try {
    await H.start(p, {gfx}); await install(p); await p.evaluate(() => { __P.sync = false; });
    const run = async name => { await H.tick(p, 2);
      const cen = await p.evaluate(census); const base = pick(await passTable(p, 1, {renderOnly: true})); const rows = [];
      for (const [cat, fn] of CATS) { const n = await p.evaluate(f => { const l = (0, eval)('(' + f + ')')(); window.__hid = l; for (const o of l) o.visible = false; return l.length; }, fn.toString());
        if (!n) { rows.push({cat, n: 0}); continue; } const m = pick(await passTable(p, 1, {renderOnly: true})); await p.evaluate(() => { for (const o of __hid) o.visible = true; });
        rows.push({cat, n, mainCalls: base.main.calls - m.main.calls, mainTris: base.main.tris - m.main.tris, shadowCalls: base.shadow.calls - m.shadow.calls, shadowTris: base.shadow.tris - m.shadow.tris}); }
      res.scenes[name] = {base, rows, census: cen}; lap(name + ' base ' + JSON.stringify(base)); for (const r of rows) lap('   ' + JSON.stringify(r)); lap('   census ' + JSON.stringify(cen));
      fs.writeFileSync(path.join(OUT, `p5-${gfx}.json`), JSON.stringify(res, null, 1)); };
    if (want.includes('site')) await run('site');
    if (want.includes('hangar')) { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await run('hangar'); }
    if (want.includes('fly2km')) { await H.launch(p); for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; } await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await p.evaluate(() => { G.paused = true; }); await run('fly2km'); await p.evaluate(() => { G.paused = false; }); }
    if (want.includes('orbit')) { await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await run('orbit'); }
    res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p5-${gfx}.json`), JSON.stringify(res, null, 1)); console.log('errors', res.errors);
})().catch(e => { console.error(e); process.exit(1); });
