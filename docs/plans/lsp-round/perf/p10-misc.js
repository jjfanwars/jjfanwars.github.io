// node p10-misc.js <gfx> [sections] : lights census, shader facts, menu pass table, overdraw (depth complexity, with and without early-Z), sea-floor chunks, flat shadow casters, live-screen redraw cost, cold chunk build profile
const fs = require('fs'), path = require('path');
const {H, ROOT, install, passTable, fmtTable, cpuProfile} = require('./lib.js');
const gfx = process.argv[2] || 'med', want = (process.argv[3] || 'menu,lights,over,sea,screens,build').split(',');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, {recursive: true});

function lightsCensus() {
  const L = []; scene.traverse(o => { if (!o.isLight) return; let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false; L.push({type: o.type, intensity: +o.intensity.toFixed(3), visibleChain: vis, castShadow: !!o.castShadow, name: o.name || '', parent: o.parent && (o.parent === scene ? 'scene' : o.parent.type)}); });
  const gl = RND.getContext(); const progs = RND.info.programs.map(p => { let fs = ''; try { fs = gl.getShaderSource(p.fragmentShader) || ''; } catch (e) {} const d = n => { const m = fs.match(new RegExp('#define ' + n + ' (\\d+)')); return m ? +m[1] : null; };
    return {name: p.name, key: (p.cacheKey || '').length, used: p.usedTimes, fsLen: fs.length, dir: d('NUM_DIR_LIGHTS'), pt: d('NUM_POINT_LIGHTS'), spot: d('NUM_SPOT_LIGHTS'), hemi: d('NUM_HEMI_LIGHTS'), dirSh: d('NUM_DIR_LIGHT_SHADOWS'), logdepth: /#define USE_LOGDEPTHBUF/.test(fs), fragDepth: /gl_FragDepth\s*=/.test(fs), soft: /SHADOWMAP_TYPE_PCF_SOFT/.test(fs), env: /#define USE_ENVMAP/.test(fs), moon: /#define IS_MOON/.test(fs), terr: /tDetail\(/.test(fs)}; });
  const by = {}; for (const p of progs) { const k = p.name + (p.terr ? (p.moon ? ' [terrain moon]' : ' [terrain]') : ''); const e = by[k] || (by[k] = {n: 0, used: 0, fsLen: 0, dir: p.dir, pt: p.pt, hemi: p.hemi, dirSh: p.dirSh, fragDepth: p.fragDepth, soft: p.soft}); e.n++; e.used += p.used; e.fsLen = Math.max(e.fsLen, p.fsLen); }
  let mats = new Set(), lit = 0; scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) { if (!mats.has(m)) { mats.add(m); if (m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial) lit++; } } });
  return {lights: L, programs: progs.length, byProgram: by, materials: mats.size, litMaterials: lit, ext: {clip: !!gl.getExtension('EXT_clip_control'), consDepth: !!gl.getExtension('EXT_conservative_depth'), timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), halfFloat: !!gl.getExtension('EXT_color_buffer_half_float'), float: !!gl.getExtension('EXT_color_buffer_float'), aniso: RND.capabilities.getMaxAnisotropy()},
    px: {w: RND.domElement.width, h: RND.domElement.height, pr: RND.getPixelRatio(), dpr: devicePixelRatio, rs: G.rs || 1}};
}

// depth complexity: how many fragments are rasterised per pixel (all of them run the full shader, because the log depth buffer writes gl_FragDepth and that switches early-Z off),
// and how many would still be shaded if early-Z worked (same draw order, depth test on)
function overdraw() {
  const terrMats = new Set([terrMat, ...SATS.map(b => b.mat)]);
  // the real draw order of the main pass
  RND.setRenderTarget(POST.main); RND.render(scene, cam); const lists = RND.renderLists.get(scene, 0); const cp = l => (l || []).map(it => ({object: it.object, material: it.material})); const op = cp(lists.opaque), tr = cp(lists.transparent), tm = cp(lists.transmissive);
  const w = POST.main.width, h = POST.main.height, rt = new THREE.WebGLRenderTarget(w, h, {type: THREE.FloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)});
  const mk = (r, g, b, a, test, transparent) => new THREE.MeshBasicMaterial({color: new THREE.Color(r, g, b), opacity: a, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: test, depthWrite: test, transparent, toneMapped: false, side: THREE.FrontSide});
  const catOf = o => { if (terrMats.has(o.material)) return 0; if (o.material === waterMat) return 1; for (let p = o; p; p = p.parent) { if (p === WLD.gFl) return 2; } return 3; };
  const run = test => { const M = [mk(1, 0, 0, 0, test, false), mk(0, 1, 0, 0, test, true), mk(0, 0, 1, 0, test, false), mk(0, 0, 0, 1, test, false)]; const saved = [];
    const items = [...op, ...tm, ...tr]; let i = 0; for (const it of items) { const o = it.object; if (!o.isMesh || saved.find(s => s[0] === o)) continue; const c = catOf(o); const m = M[c].clone(); m.side = it.material.side; if (it.material.transparent && c !== 1) { m.transparent = true; m.depthWrite = test && it.material.depthWrite; } saved.push([o, o.material, o.renderOrder]); o.material = m; o.renderOrder = i++; }
    const bg = scene.background, env = scene.environment; scene.background = null; const cc = RND.getClearColor(new THREE.Color()), ca = RND.getClearAlpha(); RND.setClearColor(0x000000, 0);
    const sm = RND.shadowMap.enabled; RND.shadowMap.needsUpdate = false; RND.setRenderTarget(rt); RND.clear(); RND.render(scene, cam);
    const buf = new Float32Array(w * h * 4); RND.readRenderTargetPixels(rt, 0, 0, w, h, buf); RND.setClearColor(cc, ca); scene.background = bg;
    for (const [o, m, ro] of saved) { o.material.dispose(); o.material = m; o.renderOrder = ro; }
    const s = [0, 0, 0, 0]; let cov = [0, 0, 0, 0], maxL = 0; for (let p = 0; p < w * h; p++) { const v = [buf[p * 4], buf[p * 4 + 1], buf[p * 4 + 2], buf[p * 4 + 3] - buf[p * 4] - buf[p * 4 + 2]]; let t = 0; for (let c = 0; c < 4; c++) { s[c] += v[c]; if (v[c] > .5) cov[c]++; t += v[c]; } if (t > maxL) maxL = t; } // alpha counts every opaque fragment (opaque materials write a = 1), so other = a - terrain - flora
    const n = w * h; return {perPixel: {terrain: +(s[0] / n).toFixed(3), water: +(s[1] / n).toFixed(3), flora: +(s[2] / n).toFixed(3), other: +(s[3] / n).toFixed(3), all: +((s[0] + s[1] + s[2] + s[3]) / n).toFixed(3)}, covered: {terrain: +(cov[0] / n).toFixed(3), water: +(cov[1] / n).toFixed(3), flora: +(cov[2] / n).toFixed(3), other: +(cov[3] / n).toFixed(3)}, maxLayers: Math.round(maxL), meshes: saved.length}; };
  let noZ, withZ; try { noZ = run(false); withZ = run(true); } finally { rt.depthTexture.dispose(); rt.dispose(); RND.setRenderTarget(null); }
  const sv = {}; for (const k of ['terrain', 'water', 'flora', 'other', 'all']) sv[k] = noZ.perPixel[k] > 0 ? +(1 - withZ.perPixel[k] / noZ.perPixel[k]).toFixed(3) : 0;
  return {w, h, rasterised: noZ, afterEarlyZ: withZ, fractionSavedByEarlyZ: sv, lists: {opaque: op.length, transparent: tr.length, transmissive: tm.length}};
}

// Home chunks: how many are sea floor under deep water, how many shadow casters are flat
function seaCensus() {
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const sp = new THREE.Sphere();
  const out = {visible: 0, inFrustum: 0, withWater: 0, deep10: 0, deep30: 0, deep10InFrustum: 0, deep30InFrustum: 0, trisTerrainInFrustum: 0, trisDeep10InFrustum: 0, casters: 0, castersInFrustum: 0, flatCasters: {r02: 0, r05: 0, r10: 0}, casterLevels: {}, levels: {}, underwaterCasters: 0, skirtTrisShare: +(512 / 2560).toFixed(2)};
  const walk = n => { if (n.mesh && n.mesh.visible) { const m = n.mesh, g = m.geometry, hs = g.attributes.hs.array; let lo = 1e9, hi = -1e9; for (let i = 0; i < 33 * 33; i++) { const v = hs[i * 2]; if (v < lo) lo = v; if (v > hi) hi = v; }
      sp.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); const inF = fr.intersectsSphere(sp); out.visible++; out.levels[n.l] = (out.levels[n.l] || 0) + 1; if (inF) { out.inFrustum++; out.trisTerrainInFrustum += 2560; }
      if (m.children.length) out.withWater++; if (hi < -10) { out.deep10++; if (inF) { out.deep10InFrustum++; out.trisDeep10InFrustum += 2560; } } if (hi < -30) { out.deep30++; if (inF) out.deep30InFrustum++; }
      if (m.castShadow) { out.casters++; out.casterLevels[n.l] = (out.casterLevels[n.l] || 0) + 1; if (inF) out.castersInFrustum++; const rel = (hi - lo) / (n.size / 1.15); if (rel < .02) out.flatCasters.r02++; if (rel < .05) out.flatCasters.r05++; if (rel < .10) out.flatCasters.r10++; if (hi < -1.5) out.underwaterCasters++; } }
    if (n.kids) for (const k of n.kids) walk(k); };
  for (const r of PLANET.roots) walk(r); return out;
}

function screensCost() {
  const out = {sizes: {}, drawMs: {}, uploads: 0}; for (const k in SCR) out.sizes[k] = SCR[k].w + 'x' + SCR[k].h + ' mats ' + Object.keys(SCR[k].mats).length;
  for (const k in SCR) { if (!DRAW[k]) continue; const a = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); SCR[k].drawn = false; DRAW[k](SCR[k]); a.push(performance.now() - t0); } a.sort((x, y) => x - y); out.drawMs[k] = +a[2].toFixed(2); }
  out.nearMC = !R.on && P.body === PLANET && P.pos.distanceTo(MC_P) < 120; out.distToMC = +P.pos.distanceTo(MC_P).toFixed(0);
  // a logic frame with and without the redraw firing
  const r0 = render; render = function () {}; const fr = force => { const a = []; for (let i = 0; i < 7; i++) { scrT = force ? 0 : 99; const t0 = performance.now(); __H.tick(1); a.push(performance.now() - t0); } a.sort((x, y) => x - y); return +a[3].toFixed(2); };
  try { out.logicFrameMs = {quiet: fr(false), redraw: fr(true)}; } finally { render = r0; scrT = 0; }
  return out;
}

(async () => {
  const g = await H.open({root: ROOT, gfx}); const p = g.page; const cdp = await p.context().newCDPSession(p); const res = {gfx};
  const T0 = Date.now(), lap = s => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${s}`);
  const save = () => fs.writeFileSync(path.join(OUT, `p10-${gfx}.json`), JSON.stringify(res, null, 1));
  const sec = async (name, fn) => { try { await fn(); } catch (e) { res[name + 'Error'] = String(e).slice(0, 400); lap('ERROR ' + name + ': ' + String(e).slice(0, 300)); } save(); };
  try {
    if (want.includes('menu')) await sec('menu', async () => { await p.evaluate(() => { TAA.gap = 1e9; }); await install(p); await H.tick(p, 8); // sky bake faces + first frames
      res.menu = await passTable(p, 2); res.menuState = await p.evaluate(() => ({on: G.on, paused: G.paused, alt: +(G.O.distanceTo(PLANET.c) - PLANET.R).toFixed(0), rOn: R.on, clOn: atmoM.uniforms.clOn.value, w: RND.domElement.width, h: RND.domElement.height, chunks: (() => { let n = 0; for (const b of BODIES) b.group.traverse(o => { if (o.isMesh && o.visible) n++; }); return n; })()}));
      lap('menu ' + JSON.stringify(res.menu.total) + ' ' + JSON.stringify(res.menuState)); console.log(fmtTable(res.menu, 'main menu (world behind the card)')); await H.shotPage(p, path.join(OUT, `p10-${gfx}-menu.jpg`), {frames: 0}).catch(() => {}); });
    await H.start(p, {gfx}); await install(p); await H.tick(p, 2);
    if (want.includes('lights')) await sec('lights', async () => { res.lights = await p.evaluate(lightsCensus); lap('lights ' + JSON.stringify(res.lights.lights) + ' ext ' + JSON.stringify(res.lights.ext) + ' px ' + JSON.stringify(res.lights.px)); lap('programs ' + JSON.stringify(res.lights.byProgram)); });
    const scenes = {
      site: async () => {},
      siteEast: async () => { await p.evaluate(() => { YE.placeAt(60, .1, 40, Math.PI / 2, 0); }); },
      hangar: async () => { await p.evaluate(() => { YE.placeAt(0, .1, 20, 0, .05); }); },
      fly2km: async () => { await H.launch(p); for (let i = 0; i < 80; i++) { await H.sim(p, 2); const s = await H.state(p); if (s.alt > 2000 || s.st !== 'fly' && i > 10) break; } await p.evaluate(() => { C.view = 'out'; G.paused = true; }); },
      orbit: async () => { await p.evaluate(() => { G.paused = false; }); await H.jump(p, 'orbit'); await p.evaluate(() => { C.view = 'out'; }); },
    };
    res.over = {}; res.sea = {};
    for (const name of Object.keys(scenes)) { if (!want.includes('over') && !want.includes('sea')) break;
      await sec('scene-' + name, async () => { await scenes[name](); await H.tick(p, 2, {render: false}); await H.buildTerrain(p); await H.settle(p); await H.tick(p, 1);
        if (want.includes('over')) { res.over[name] = await p.evaluate(overdraw); lap('overdraw ' + name + ' ' + JSON.stringify(res.over[name])); }
        if (want.includes('sea')) { res.sea[name] = await p.evaluate(seaCensus); lap('sea ' + name + ' ' + JSON.stringify(res.sea[name])); }
        if (name === 'site' && want.includes('screens')) { res.screens = await p.evaluate(screensCost); lap('screens ' + JSON.stringify(res.screens)); } }); }
    if (want.includes('build')) await sec('build', async () => { // cold chunk builds, profiled: Home (fresh spot) and the Moon
      await p.evaluate(() => { G.paused = false; });
      const prof = async (label, setup) => { await p.evaluate(setup); await H.tick(p, 1, {render: false}); const r = await cpuProfile(p, cdp, () => { const t0 = performance.now(), b0 = TERR.built; let n = 0; while (performance.now() - t0 < 2500) { const q = updateTerrain(200); n++; if (!q) break; } return {ms: performance.now() - t0, built: TERR.built - b0}; }, null, {top: 16, topIncl: 30});
        res['build' + label] = {builtChunks: r.ret.built, ms: +r.ret.ms.toFixed(0), msPerChunk: +(r.ret.ms / Math.max(1, r.ret.built)).toFixed(2), incl: r.incl.slice(0, 24), self: r.top.slice(0, 14)}; lap('build ' + label + ' ' + r.ret.built + ' chunks, ' + (r.ret.ms / Math.max(1, r.ret.built)).toFixed(2) + ' ms each'); };
      await prof('Home', () => { YE.TESTS.peakWalk ? YE.TESTS.peakWalk() : YE.placeAt(3000, .1, 3000, 0, 0); });
      await prof('Moon', () => { YE.TESTS.moonWalk(); }); });
    res.errors = g.errors;
  } finally { await g.close(); }
  save(); console.log(JSON.stringify(res, null, 1).slice(0, 60000));
})().catch(e => { console.error(e); process.exit(1); });
