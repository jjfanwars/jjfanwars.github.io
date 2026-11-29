// node p13-hidden.js <gfx> : where do the hidden terrain fragments come from, and how many go away with three picture-neutral culls:
//   H = horizon cull with the chunk's own highest point instead of a flat 9 km allowance, D = no sea floor under deep water, S = no skirts (upper bound for one-sided skirts)
// Counts (fragments per pixel, chunks, draw calls, triangles) are exact; the cpu column is the software-rasteriser proxy.
const fs = require('fs'), path = require('path');
const {H, ROOT} = require('./lib.js');
const gfx = process.argv[2] || 'med';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});
const stat = pid => { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); const r = s.slice(s.lastIndexOf(')') + 2).split(' '); return {ppid: +r[1], ms: (+r[11] + +r[12]) * 10}; };
function gpuPid() { for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; let cmd = ''; try { cmd = fs.readFileSync(`/proc/${d}/cmdline`, 'utf8'); } catch (e) { continue; } if (!cmd.includes('--type=gpu-process')) continue;
    let p = +d, ok = false; for (let i = 0; i < 6 && p > 1; i++) { try { p = stat(p).ppid; } catch (e) { break; } if (p === process.pid) { ok = true; break; } } if (ok) return +d; } return 0; }
function setup() {
  const X = window.__X = {undo: []};
  X.revert = () => { while (X.undo.length) X.undo.pop()(); };
  X.nodes = () => { const l = []; const walk = n => { if (n.mesh && n.mesh.visible) l.push(n); if (n.kids) for (const k of n.kids) walk(k); }; for (const r of PLANET.roots) walk(r); return l; };
  X.hi = n => { if (n._hi === undefined) { const hs = n.mesh.geometry.attributes.hs.array; let hi = -1e9, lo = 1e9; for (let i = 0; i < 1089; i++) { const v = hs[i * 2]; if (v > hi) hi = v; if (v < lo) lo = v; } n._hi = hi; n._lo = lo; } return n._hi; };
  const hidden = new THREE.MeshBasicMaterial(); hidden.visible = false;
  X.apply = v => { const cp = new THREE.Vector3().copy(G.O).sub(PLANET.c).applyQuaternion(PLANET.q.clone().invert()), cl = cp.length(), R = PLANET.R, hc = Math.sqrt(Math.max(0, cl * cl - R * R)); let nH = 0, nD = 0, nS = 0;
    for (const n of X.nodes()) { const hi = X.hi(n), m = n.mesh;
      if (v.includes('H')) { const he = Math.max(0, hi) * 1.1 + 40, hor = hc + Math.sqrt((R + he) ** 2 - R * R); if (cp.distanceTo(n.c) - n.size > hor && n.l > 0) { m.visible = false; X.undo.push(() => { m.visible = true; }); nH++; continue; } }
      if (v.includes('D') && hi < -10) { const m0 = m.material; m.material = hidden; X.undo.push(() => { m.material = m0; }); nD++; continue; }
      if (v.includes('S')) { m.geometry.setDrawRange(0, 6144); X.undo.push(() => { m.geometry.setDrawRange(0, Infinity); }); nS++; } }
    return {horizonCulled: nH, deepFloorHidden: nD, skirtless: nS}; };
  // fragments per pixel: terrain (r), water (g), flora (b), the rest (a); depth test off = everything rasterised (what is shaded today), depth test on in today's draw order = what early-Z would leave
  X.count = () => { const terrMats = new Set([terrMat, ...SATS.map(b => b.mat)]);
    RND.shadowMap.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam); const lists = RND.renderLists.get(scene, 0), cp = l => (l || []).map(it => ({object: it.object, material: it.material})); const items = [...cp(lists.opaque), ...cp(lists.transmissive), ...cp(lists.transparent)];
    const w = POST.main.width, h = POST.main.height, rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.FloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)});
    const mk = (r, g, b, a, test, transparent) => new THREE.MeshBasicMaterial({color: new THREE.Color(r, g, b), opacity: a, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: test, depthWrite: test, transparent, toneMapped: false});
    const catOf = o => { if (terrMats.has(o.material)) return 0; if (o.material === waterMat) return 1; for (let p = o; p; p = p.parent) if (p === WLD.gFl) return 2; return 3; };
    const run = test => { const M = [mk(1, 0, 0, 0, test, false), mk(0, 1, 0, 0, test, true), mk(0, 0, 1, 0, test, false), mk(0, 0, 0, 1, test, false)], saved = [], seen = new Set(); let i = 0;
      for (const it of items) { const o = it.object; if (!o.isMesh || seen.has(o)) continue; seen.add(o); const c = catOf(o), m = M[c].clone(); m.side = it.material.side; if (it.material.transparent && c !== 1) { m.transparent = true; m.depthWrite = test && it.material.depthWrite; } saved.push([o, o.material, o.renderOrder]); o.material = m; o.renderOrder = i++; }
      const bg = scene.background; scene.background = null; const cc = RND.getClearColor(new THREE.Color()), ca = RND.getClearAlpha(); RND.setClearColor(0x000000, 0); RND.shadowMap.needsUpdate = false; RND.setRenderTarget(rt); RND.clear(); RND.render(scene, cam);
      const buf = new Float32Array(w * h * 4); RND.readRenderTargetPixels(rt, 0, 0, w, h, buf); RND.setClearColor(cc, ca); scene.background = bg; for (const [o, m, ro] of saved) { o.material.dispose(); o.material = m; o.renderOrder = ro; }
      const s = [0, 0, 0, 0], cov = [0, 0, 0, 0]; for (let p = 0; p < w * h; p++) for (let c = 0; c < 4; c++) { const v = buf[p * 4 + c]; s[c] += v; if (v > .5) cov[c]++; } const n = w * h; return {frag: s.map(v => +(v / n).toFixed(3)), cov: cov.map(v => +(v / n).toFixed(3))}; };
    let a, b; try { a = run(false); b = run(true); } finally { rt.depthTexture.dispose(); rt.dispose(); RND.setRenderTarget(null); }
    return {shadedToday: {terrain: a.frag[0], water: a.frag[1], flora: a.frag[2], other: a.frag[3]}, pixelsCovered: {terrain: a.cov[0], water: a.cov[1], flora: a.cov[2], other: a.cov[3]}, ifEarlyZ: {terrain: b.frag[0], water: b.frag[1], flora: b.frag[2], other: b.frag[3]}}; };
  X.info = () => { const I = RND.info, a0 = I.autoReset; I.autoReset = false; I.reset(); RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam); const r = {calls: I.render.calls, tris: I.render.triangles}; I.autoReset = a0; I.reset(); return r; };
}
(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const res = {gfx, scenes: {}};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const save = () => fs.writeFileSync(path.join(OUT, `p13-${gfx}.json`), JSON.stringify(res, null, 1));
  try {
    const pid = gpuPid(); const MAIN = 'RND.shadowMap.autoUpdate = false; RND.shadowMap.needsUpdate = false; sunL2.shadow.needsUpdate = false; RND.setRenderTarget(POST.main); RND.render(scene, cam);';
    const cost = async () => { const one = async () => { await p.evaluate(() => __H.sync()); const c0 = stat(pid).ms, t0 = Date.now(); await p.evaluate(code => { const f = (0, eval)('(function(){' + code + '})'); f(); f(); __H.sync(); }, MAIN); return {cpu: (stat(pid).ms - c0) / 2, wall: (Date.now() - t0) / 2}; }; const a = await one(), b = await one(); return {cpu: Math.round(Math.min(a.cpu, b.cpu)), wall: Math.round(Math.min(a.wall, b.wall))}; };
    await H.start(p, {gfx}); await p.evaluate(setup);
    const scenes = {
      'site (spawn view)': async () => {},
      'site, looking east to the pads': async () => { await p.evaluate(() => { YE.placeAt(60, .1, 40, Math.PI / 2, 0); }); },
      'site, looking west to the mountains': async () => { await p.evaluate(() => { YE.placeAt(-200, .1, 40, -Math.PI / 2, 0); }); },
      'inside the hangar': async () => { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); },
      'flight, 2 km up': async () => { await H.launch(p); for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; } await p.evaluate(() => { C.view = 'out'; G.paused = true; }); },
    };
    for (const name of Object.keys(scenes)) { await scenes[name](); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await H.tick(p, 1);
      const rows = {}; let prev = null;
      for (const v of ['', 'H', 'D', 'S', 'HD', 'HDS']) { const n = await p.evaluate(v => __X.apply(v), v); await p.evaluate(() => { render(.016); __H.sync(); });
        const c = await p.evaluate(() => __X.count()), info = await p.evaluate(() => __X.info()), cst = await cost(); await p.evaluate(() => __X.revert());
        rows[v || 'today'] = {applied: n, ...c, mainCalls: info.calls, mainTris: info.tris, mainCpu: cst.cpu, mainWall: cst.wall}; lap(`${name} [${v || 'today'}] ${JSON.stringify(rows[v || 'today'])}`); }
      const again = await cost(); rows.todayAgain = again; res.scenes[name] = rows; save(); }
    res.errors = g.errors;
  } finally { await g.close(); }
  save(); console.log('errors', JSON.stringify(res.errors));
})().catch(e => { console.error(e); process.exit(1); });
