// node p6-props.js <gfx> : the real game (GLTF props ON): draw calls / triangles per pass and per prop model at the spawn point
const fs = require('fs'), path = require('path');
const {H, ROOT, install, passTable, fmtTable} = require('./lib.js');
const gfx = process.argv[2] || 'med';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
function propCensus() {
  const by = {}; let tot = {groups: 0, meshes: 0, tris: 0, visMeshes: 0, visTris: 0, casters: 0, mats: new Set()};
  const visUp = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  scene.traverse(g => { if (!g.userData || !g.userData.key || !g.isGroup) return; const k = g.userData.key, e = by[k] || (by[k] = {n: 0, loaded: 0, meshes: 0, tris: 0, vis: 0, visTris: 0, casters: 0}); e.n++; tot.groups++; let any = false;
    g.traverse(o => { if (!o.isMesh) return; any = true; const ge = o.geometry, n = (ge.index ? ge.index.count : ge.attributes.position.count) / 3; e.meshes++; e.tris += n; tot.meshes++; tot.tris += n; tot.mats.add(o.material.uuid); if (visUp(o)) { e.visTris += n; tot.visMeshes++; tot.visTris += n; if (o.castShadow) { e.casters++; tot.casters++; } } });
    if (any) e.loaded++; if (visUp(g)) e.vis++; });
  const rows = Object.entries(by).map(([k, e]) => ({key: k, placed: e.n, loaded: e.loaded, visibleNow: e.vis, meshes: e.meshes, trisEach: e.loaded ? Math.round(e.tris / e.loaded) : 0, trisVisible: Math.round(e.visTris)})).sort((a, b) => b.trisVisible - a.trisVisible);
  return {rows, total: {groups: tot.groups, meshes: tot.meshes, tris: Math.round(tot.tris), visMeshes: tot.visMeshes, visTris: Math.round(tot.visTris), casters: tot.casters, materials: tot.mats.size}, rocks: (MDL.rocks && MDL.rocks.length) || 0, programs: RND.info.programs.length, textures: RND.info.memory.textures, geometries: RND.info.memory.geometries};
}
(async () => {
  const g = await H.open({root: ROOT, gfx, query: ''}); const p = g.page; const res = {gfx};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  try {
    const st = await H.start(p, {gfx}); lap('start ' + JSON.stringify(st.parts)); await install(p);
    // let the props arrive: tick logic frames (the 0.5 s range check triggers the loads), wait for the network, repeat until nothing new is loaded
    let last = -1; for (let i = 0; i < 40; i++) { await H.tick(p, 40, {render: false}); await p.waitForLoadState('networkidle', {timeout: 30000}).catch(() => {}); await p.waitForTimeout(500);
      const n = await p.evaluate(() => { let n = 0; scene.traverse(o => { if (o.isMesh) n++; }); return n; }); if (n === last) break; last = n; }
    lap('props loaded, meshes ' + last + ', requests ' + (await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.glb/.test(r.name)).length)));
    res.glb = await p.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.(glb|jpg|png|ogg|mp3|wav)/.test(r.name)).map(r => ({f: r.name.replace(/^.*\/space\//, ''), kb: Math.round((r.transferSize || r.encodedBodySize) / 1024)})));
    await H.tick(p, 2); await H.settle(p);
    res.site = await passTable(p, 2); lap('site ' + JSON.stringify(res.site.total)); console.log(fmtTable(res.site, 'site with props'));
    res.siteProps = await p.evaluate(propCensus); lap('prop totals ' + JSON.stringify(res.siteProps.total));
    res.jsIssue = await p.evaluate(() => { __H.sync(); const a = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); __H.tick(1); a.push(+(performance.now() - t0).toFixed(1)); __H.sync(); } return a; }); lap('js issue ' + JSON.stringify(res.jsIssue));
    await H.shot(p, path.join(OUT, `p6-${gfx}-site.jpg`), {frames: 0}).catch(() => {});
    // inside the hangar
    await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); for (let i = 0; i < 4; i++) { await H.tick(p, 40, {render: false}); await p.waitForLoadState('networkidle', {timeout: 30000}).catch(() => {}); await p.waitForTimeout(400); }
    await H.buildTerrain(p); await H.tick(p, 2); await H.settle(p);
    res.hangar = await passTable(p, 2); lap('hangar ' + JSON.stringify(res.hangar.total)); console.log(fmtTable(res.hangar, 'hangar with props'));
    res.hangarProps = await p.evaluate(propCensus);
    await H.shot(p, path.join(OUT, `p6-${gfx}-hangar.jpg`), {frames: 0}).catch(() => {});
    res.mem = H.memMB(); res.errors = g.errors;
  } finally { await g.close(); }
  fs.writeFileSync(path.join(OUT, `p6-${gfx}.json`), JSON.stringify(res, null, 1));
  console.log('PROP TOTAL (site)', JSON.stringify(res.siteProps.total)); for (const r of res.siteProps.rows.slice(0, 40)) console.log('  ' + JSON.stringify(r));
  console.log('errors', res.errors, 'mem', JSON.stringify(res.mem));
})().catch(e => { console.error(e); process.exit(1); });
