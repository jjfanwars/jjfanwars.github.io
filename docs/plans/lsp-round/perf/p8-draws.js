// node p8-draws.js <gfx> [props] : every draw of one frame, grouped by what it is (main pass vs shadow pass). Counts only.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const gfx = process.argv[2] || 'med', props = process.argv[3] === 'props';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function drawCensus() {
  const terrMats = [terrMat, ...SATS.map(b => b.mat)], by = new Map(), rb0 = RND.renderBufferDirect, mats = {main: new Set(), shadow: new Set()};
  const catOf = o => { if (terrMats.includes(o.material)) return 'terrain'; if (o.material === waterMat) return 'water';
    for (let p = o; p; p = p.parent) { if (p.userData && p.userData.key) return 'prop ' + p.userData.key; if (p === WLD.gIn) return 'hangar inside (built)'; if (p === WLD.gOut) return 'grounds'; if (p === WLD.gTown) return 'town'; if (p === WLD.gFl) return 'flora'; if (p === R.g) return 'rocket'; if (p === site.g) return 'site base'; if (typeof MDL !== 'undefined' && MDL.rocks && MDL.rocks.includes && MDL.rocks.includes(p)) return 'boulders (models.js)'; }
    return 'other:' + (o.type || '') + (o.material && o.material.type ? '/' + o.material.type : '') + (o.name ? '/' + o.name : ''); };
  RND.renderBufferDirect = function (camera, sc, geometry, material, object, group) {
    const pass = camera === cam ? 'main' : (camera.isOrthographicCamera && sc === scene ? 'shadow' : 'fs'); if (pass !== 'fs') { let n = (geometry.index ? geometry.index.count : geometry.attributes.position.count); const dr = geometry.drawRange; if (group) n = group.count; else if (dr && isFinite(dr.count)) n = Math.min(n, dr.count); n = n / 3 * (object.isInstancedMesh ? object.count : 1) * (geometry.isInstancedBufferGeometry ? (geometry.instanceCount === Infinity ? 1 : geometry.instanceCount) : 1);
      const k = catOf(object); let e = by.get(k); if (!e) by.set(k, e = {main: 0, mainTris: 0, shadow: 0, shadowTris: 0, transp: 0}); e[pass]++; e[pass + 'Tris'] += n; if (pass === 'main' && material.transparent) e.transp++; mats[pass].add(material.uuid); }
    return rb0.call(this, camera, sc, geometry, material, object, group); };
  const se0 = G.shadowEvery; G.shadowEvery = true; const I = RND.info, a0 = I.autoReset; I.autoReset = false; I.reset();
  try { render(.016); __H.sync(); } finally { RND.renderBufferDirect = rb0; G.shadowEvery = se0; I.autoReset = a0; }
  const rows = [...by.entries()].map(([k, e]) => ({cat: k, main: e.main, mainTris: Math.round(e.mainTris), shadow: e.shadow, shadowTris: Math.round(e.shadowTris), transparentDraws: e.transp})).sort((a, b) => (b.mainTris + b.shadowTris) - (a.mainTris + a.shadowTris));
  const tot = rows.reduce((s, r) => ({main: s.main + r.main, mainTris: s.mainTris + r.mainTris, shadow: s.shadow + r.shadow, shadowTris: s.shadowTris + r.shadowTris}), {main: 0, mainTris: 0, shadow: 0, shadowTris: 0});
  return {rows, tot, info: {calls: I.render.calls, tris: I.render.triangles}, materialsDrawn: {main: mats.main.size, shadow: mats.shadow.size}, programs: I.programs.length, hasTransmission: (() => { let n = 0; scene.traverse(o => { if (o.material && o.material.transmission > 0) n++; }); return n; })()};
}
(async () => {
  const g = await H.open({root: ROOT, gfx, query: props ? '' : 'noprops'}); const p = g.page; const res = {gfx, props};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const show = (name, c) => { console.log(`\n## ${name}: main ${c.tot.main} draws / ${c.tot.mainTris} tris, shadow ${c.tot.shadow} / ${c.tot.shadowTris}; info ${JSON.stringify(c.info)}; materials drawn ${JSON.stringify(c.materialsDrawn)}; programs ${c.programs}; transmission mats ${c.hasTransmission}`); for (const r of c.rows.slice(0, 60)) console.log('  ' + JSON.stringify(r)); };
  const loadProps = async () => { if (!props) return; let last = -1; for (let i = 0; i < 30; i++) { await H.tick(p, 40, {render: false}); await p.waitForLoadState('networkidle', {timeout: 30000}).catch(() => {}); await p.waitForTimeout(400); const n = await p.evaluate(() => { let n = 0; scene.traverse(o => { if (o.isMesh) n++; }); return n; }); if (n === last) break; last = n; } };
  try {
    await H.start(p, {gfx}); await loadProps(); await H.tick(p, 2);
    res.site = await p.evaluate(drawCensus); show('site', res.site);
    await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); await H.tick(p, 2, {render: false}); await loadProps(); await H.buildTerrain(p); await H.tick(p, 2);
    res.hangar = await p.evaluate(drawCensus); show('hangar', res.hangar);
    await p.evaluate(() => { YE.TESTS.mc(); }); await H.tick(p, 2, {render: false}); await loadProps(); await H.buildTerrain(p); await H.tick(p, 2);
    res.mc = await p.evaluate(drawCensus); show('mission control', res.mc);
    await p.evaluate(() => { YE.TESTS.pad(); }); await H.tick(p, 2, {render: false}); await loadProps(); await H.buildTerrain(p); await H.tick(p, 2);
    res.padSeat = await p.evaluate(drawCensus); show('pad, pilot seat (cabin view)', res.padSeat);
    await p.evaluate(() => { C.view = 'out'; }); await H.tick(p, 3);
    res.padOut = await p.evaluate(drawCensus); show('pad, chase view', res.padOut);
    res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p8-${gfx}${props ? '-props' : ''}.json`), JSON.stringify(res, null, 1)); console.log('errors', res.errors);
})().catch(e => { console.error(e); process.exit(1); });
