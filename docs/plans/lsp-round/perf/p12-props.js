// node p12-props.js <gfx> : the real game (GLTF props ON). Which materials trigger three's transmission pass (whole opaque scene drawn a second time into a 4x MSAA target), what it costs, what merging props would save.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const gfx = process.argv[2] || 'med';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
const stat = pid => { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); const r = s.slice(s.lastIndexOf(')') + 2).split(' '); return {ppid: +r[1], ms: (+r[11] + +r[12]) * 10}; };
function gpuPid() { for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cmd = ''; try { cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8'); } catch (e) { continue; } if (!cmd.includes('--type=gpu-process')) continue;
    let p = +d, ok = false; for (let i = 0; i < 6 && p > 1; i++) { try { p = stat(p).ppid; } catch (e) { break; } if (p === process.pid) { ok = true; break; } } if (ok) return +d; } return 0; }
function census() {
  const keyOf = o => { for (let p = o; p; p = p.parent) if (p.userData && p.userData.key) return p.userData.key; return null; };
  const tm = new Map(); let props = 0, propMeshes = 0, merged = 0; const perProp = {};
  scene.traverse(o => { if (o.isGroup && o.userData && o.userData.key && o.children.length) { props++; const mats = new Set(); let n = 0; o.traverse(m => { if (m.isMesh) { n++; mats.add(m.material.uuid); } }); propMeshes += n; merged += mats.size; const e = perProp[o.userData.key] || (perProp[o.userData.key] = {placed: 0, meshes: n, materials: mats.size}); e.placed++; }
    if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && m.transmission > 0) { const k = keyOf(o) || 'not a prop: ' + (o.name || o.type); const e = tm.get(m.uuid) || {prop: k, name: m.name, transmission: m.transmission, opacity: m.opacity, transparent: m.transparent, thickness: m.thickness, ior: m.ior, meshes: 0, type: m.type}; e.meshes++; tm.set(m.uuid, e); } });
  const L = RND.renderLists.get(scene, 0);
  return {transmissiveMaterials: [...tm.values()], lists: {opaque: L.opaque.length, transmissive: L.transmissive.length, transparent: L.transparent.length}, props, propMeshes, drawCallsIfMergedPerMaterial: merged, worstProps: Object.entries(perProp).sort((a, b) => b[1].meshes * b[1].placed - a[1].meshes * a[1].placed).slice(0, 12).map(([k, e]) => `${k}: ${e.placed} placed x ${e.meshes} meshes, ${e.materials} materials`)};
}
(async () => {
  const g = await H.open({root: ROOT, gfx, query: ''}); const p = g.page; const res = {gfx};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const save = () => fs.writeFileSync(path.join(OUT, `p12-${gfx}.json`), JSON.stringify(res, null, 1));
  try {
    const pid = gpuPid();
    const MAIN = 'RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = false; sunL2.shadow.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam);';
    const MAINSH = 'RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = true; RND.setRenderTarget(POST.main); RND.render(scene, cam);';
    const cost = async (code, reps = 2) => { await p.evaluate(() => __H.sync()); const c0 = stat(pid).ms, t0 = Date.now(); const info = await p.evaluate(({code, reps}) => { const f = (0, eval)('(function(){' + code + '})'); const I = RND.info, a0 = I.autoReset; I.autoReset = false; I.reset(); for (let i = 0; i < reps; i++) f(); __H.sync(); const r = {calls: I.render.calls / reps, tris: I.render.triangles / reps}; I.autoReset = a0; I.reset(); return r; }, {code, reps}); return {cpu: Math.round((stat(pid).ms - c0) / reps), wall: Math.round((Date.now() - t0) / reps), calls: Math.round(info.calls), tris: Math.round(info.tris)}; };
    const best = async (code, reps = 2) => { const a = await cost(code, reps), b = await cost(code, reps); return a.cpu < b.cpu ? a : b; };
    await H.start(p, {gfx});
    const loadProps = async () => { let last = -1; for (let i = 0; i < 40; i++) { await H.tick(p, 40, {render: false}); await p.waitForLoadState('networkidle', {timeout: 30000}).catch(() => {}); await p.waitForTimeout(400); const n = await p.evaluate(() => { let n = 0; scene.traverse(o => { if (o.isMesh) n++; }); return n; }); if (n === last) break; last = n; } return last; };
    const view = async (name, setup) => { if (setup) await p.evaluate(setup); await H.tick(p, 2, {render: false}); const meshes = await loadProps(); await H.buildTerrain(p); await H.settle(p); await H.tick(p, 2);
      const o = {meshes}; o.census = await p.evaluate(census); lap(name + ' census ' + JSON.stringify(o.census).slice(0, 1500));
      o.base = await best(MAIN); o.baseSh = await best(MAINSH); lap(name + ' base ' + JSON.stringify(o.base) + ' +shadow ' + JSON.stringify(o.baseSh));
      // 1) transmission off (plain see-through glass instead): no second opaque pass
      const n = await p.evaluate(() => { const l = []; scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.transmission > 0 && !l.includes(m)) l.push(m); }); window.__tm = l.map(m => [m, m.transmission, m.transparent, m.opacity]); for (const m of l) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, .35); m.needsUpdate = true; } return l.length; });
      await p.evaluate(() => { render(.016); __H.sync(); }); o.noTransmission = await best(MAIN); o.noTransmission.materials = n; lap(name + ' transmission off ' + JSON.stringify(o.noTransmission));
      // 2) and with every prop hidden (what the props themselves cost)
      await p.evaluate(() => { window.__pg = []; scene.traverse(o => { if (o.isGroup && o.userData && o.userData.key && o.visible) __pg.push(o); }); for (const o of __pg) o.visible = false; });
      await p.evaluate(() => { render(.016); __H.sync(); }); o.noProps = await best(MAIN); o.noPropsSh = await best(MAINSH); lap(name + ' props hidden ' + JSON.stringify(o.noProps) + ' +shadow ' + JSON.stringify(o.noPropsSh));
      await p.evaluate(() => { for (const o of __pg) o.visible = true; });
      // 3) props kept, but they cast no shadows
      await p.evaluate(() => { window.__pc = []; for (const g of __pg) g.traverse(o => { if (o.isMesh && o.castShadow) { __pc.push(o); o.castShadow = false; } }); });
      await p.evaluate(() => { render(.016); __H.sync(); }); o.propsNoCast = await best(MAINSH); o.propsNoCast.casters = await p.evaluate(() => __pc.length); lap(name + ' props cast no shadows (+shadow) ' + JSON.stringify(o.propsNoCast));
      await p.evaluate(() => { for (const o of __pc) o.castShadow = true; for (const [m, t, tr, op] of __tm) { m.transmission = t; m.transparent = tr; m.opacity = op; m.needsUpdate = true; } render(.016); __H.sync(); });
      o.baseAgain = await best(MAIN); lap(name + ' base again ' + JSON.stringify(o.baseAgain)); res[name] = o; save(); };
    await view('site (spawn view)');
    await view('pad, chase view', () => { YE.TESTS.pad(); C.view = 'out'; });
    await view('hangar inside', () => { onFoot(); YE.placeAt(0, .1, 20, 0, .05); });
    res.glb = await p.evaluate(() => { const r = performance.getEntriesByType('resource').filter(r => /\.(glb)/.test(r.name)); return {files: r.length, kb: Math.round(r.reduce((s, e) => s + (e.encodedBodySize || 0), 0) / 1024)}; });
    res.mem = H.memMB(); res.errors = g.errors;
  } finally { await g.close(); }
  save(); console.log(JSON.stringify(res, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
